// Il sistema audio. Tutto ciò che viene dal browser arriva da AudioEnvironment, così si prova in node.
import type { Feedback, Id, InteractionTarget, SoundDefinition } from '../contracts';
import type { SoundCue, WorldSound } from '../contracts/audio';
import { meets } from '../contracts/conditions';
import { AUDIO_CHANNELS, type AudioChannel } from '../contracts/audio';
import type { GameContext, GameSystem } from '../contracts/runtime';
import type { AreaDefinition } from '../contracts/world';
import { createWorldSounds, TAP_SOURCE } from './world';
import { bedLevel, bedsFor, type Bed } from './ambience';
import { AMBIENCE_LOOPS } from './ambience-loops';
import { HEADPHONES_DISCOVERY, HEADPHONES_RATE, renderHeadphones } from './headphones';
import { LOOPS } from './loops';
import { channelVolume, cueVariants, musicFor, OWN_MUSIC, pickVariant } from './logic';

export interface AudioEnvironment {
  window: Pick<Window, 'addEventListener' | 'removeEventListener'>;
  document: Pick<Document, 'addEventListener' | 'removeEventListener' | 'visibilityState'>;
  /** null se il browser non ha Web Audio. */
  createContext(): AudioContext | null;
  load(url: string): Promise<ArrayBuffer>;
  /** true se la persona ha già cliccato o premuto un tasto prima che il sistema nascesse. */
  activated(): boolean;
  /** Millisecondi. */
  now(): number;
  random(): number;
}

/** Secondi di sfumatura, quando il brano non ha una battuta a cui agganciarsi. */
export const FADE_SECONDS = 1.2;
/** Volume che resta a musica e ambiente mentre qualcuno parla: circa -8 e -6 dB. */
export const DUCK = { music: 0.4, ambience: 0.5 } as const;
/** Un effetto ancora da preparare si suona solo se è pronto entro questo tempo, in millisecondi. */
const LATE_MS = 250;
const GESTURES = ['pointerdown', 'keydown', 'click'] as const;

interface Voice {
  id: Id;
  source: AudioBufferSourceNode;
  gain: GainNode;
  /** Volume a regime. */
  level: number;
}

interface Track extends Voice {
  /** Istante in cui parte e punto del file da cui parte. */
  startAt: number;
  offset: number;
  loop: { start: number; length: number; bar?: number } | undefined;
  /** Il brano che sta per lasciare il posto, finché il passaggio non è cominciato. */
  previous: Track | null;
}

export function createAudioSystem(
  game: GameContext,
  env: AudioEnvironment,
): GameSystem & { dispose(): void } {
  const { sounds } = game.content;
  let context: AudioContext | null = null;
  const channels = new Map<AudioChannel, GainNode>();
  /** Solo gli effetti, piccoli, restano in memoria; la musica si decodifica a ogni cambio. */
  const effects = new Map<Id, Promise<AudioBuffer>>();
  const lastVariant = new Map<string, Id>();
  let area: AreaDefinition | null = null;
  let experience: InteractionTarget['kind'] | null = null;
  let wanted: Id | null = null;
  let music: Track | null = null;
  let room: { areaId: Id; roomId: Id } | null = null;
  let talking = false;
  /** Il gioco aperto suona un brano suo. */
  let ownMusic = false;
  /** Il brano delle cuffie, finché suona: il resto si fa da parte. */
  let headphones: AudioBufferSourceNode | null = null;
  /** Fondi in riproduzione, e i loro suoni già decodificati. */
  const beds = new Map<Id, Voice & { bed: Bed }>();
  const ambient = new Map<Id, Promise<AudioBuffer>>();
  /** Fra le voci e il volume scelto dall'utente: qui si abbassa quando si parla. */
  const ducks = new Map<AudioChannel, GainNode>();
  let disposed = false;
  /** Cambia con l'area: un suono arrivato tardi non si sente nel posto dopo. */
  let place = 0;
  const world = createWorldSounds({
    position: () => game.locate({ kind: 'player' }),
    right() {
      const axis = game.camera?.matrixWorld.elements;
      return axis ? [axis[0]!, axis[2]!] : null;
    },
    walls: () => area?.colliders ?? [],
  });

  const hidden = () => env.document.visibilityState === 'hidden';
  const warn = (id: Id) => (error: unknown) => console.warn(`Audio «${id}» non disponibile`, error);

  const load = async (target: AudioContext, sound: SoundDefinition): Promise<AudioBuffer> => {
    const bytes = await env.load(sound.url);
    // Forma a funzioni: la sola che i Safari più vecchi capiscono.
    return new Promise((resolve, reject) => {
      target.decodeAudioData(bytes, resolve, reject)?.catch(reject);
    });
  };

  const cached = (
    cache: Map<Id, Promise<AudioBuffer>>,
    target: AudioContext,
    sound: SoundDefinition,
  ): Promise<AudioBuffer> => {
    let buffer = cache.get(sound.id);
    if (!buffer) {
      buffer = load(target, sound);
      cache.set(sound.id, buffer);
      buffer.catch(() => cache.delete(sound.id));
    }
    return buffer;
  };

  const loopSource = (
    target: AudioContext,
    buffer: AudioBuffer,
    loop: { start: number; length: number } | undefined,
  ) => {
    const source = target.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    if (loop) {
      source.loopStart = loop.start;
      source.loopEnd = loop.start + loop.length;
    }
    return source;
  };

  const release = ({ source, gain }: Voice, at: number, seconds: number) => {
    const param = gain.gain;
    param.cancelScheduledValues(at);
    param.setValueAtTime(param.value, at);
    param.linearRampToValueAtTime(0, at + seconds);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
    };
    source.stop(at + seconds);
  };

  /** Un passaggio non ancora cominciato si annulla: il brano di prima continua come se niente fosse. */
  const revert = (target: AudioContext) => {
    const now = target.currentTime;
    if (!music?.previous || music.startAt <= now) return;
    const { source, gain, previous } = music;
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
    };
    source.stop();
    previous.gain.gain.cancelScheduledValues(now);
    previous.gain.gain.setValueAtTime(previous.level, now);
    // Conta solo l'ultima chiamata a stop(): così quella già prenotata non arriva.
    previous.source.stop(now + 1e7);
    music = previous;
  };

  const startMusic = (target: AudioContext, sound: SoundDefinition, buffer: AudioBuffer) => {
    revert(target);
    if (music?.id === sound.id) return;
    const old = music;
    const loop = LOOPS[sound.id];
    const now = target.currentTime;
    let at = now;
    let offset = loop?.start ?? 0;
    let fade = FADE_SECONDS;
    // Il passaggio avviene a tempo: sulla prossima battuta del brano che sta suonando.
    if (old?.loop?.bar) {
      const { bar, start, length } = old.loop;
      const origin = old.startAt - (old.offset - start);
      at = origin + Math.ceil((now + 0.05 - origin) / bar) * bar;
      fade = bar;
      // Due versioni dello stesso tema riprendono dallo stesso punto.
      if (loop && Math.abs(loop.length - length) < 0.05) offset = loop.start + ((at - origin) % loop.length);
    }
    if (old) release(old, at, fade);
    const level = sound.gain ?? 1;
    const gain = target.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + fade);
    gain.connect(ducks.get('music')!);
    const source = loopSource(target, buffer, loop);
    source.connect(gain);
    source.start(at, offset);
    music = { id: sound.id, source, gain, level, startAt: at, offset, loop, previous: old };
  };

  const playWanted = () => {
    const target = context;
    const id = wanted;
    if (!target) return;
    if (music && music.id !== id) revert(target);
    if (id === (music?.id ?? null)) return;
    const sound = id === null ? undefined : sounds.get(id);
    if (!sound) {
      if (music) release(music, target.currentTime, FADE_SECONDS);
      music = null;
      return;
    }
    load(target, sound).then((buffer) => {
      // Nel frattempo si può aver cambiato area o chiuso tutto.
      if (!disposed && wanted === id) startMusic(target, sound, buffer);
    }, warn(sound.id));
  };

  const syncMusic = () => {
    const id = musicFor(area, experience, sounds);
    if (id === wanted) return;
    wanted = id;
    playWanted();
  };

  const player = () => game.locate({ kind: 'player' });

  const wantedBeds = () =>
    (area ? bedsFor(area.id, room?.areaId === area.id ? room.roomId : null) : []).filter(
      (bed) => !bed.when || meets(bed.when, game.save.state, game.content),
    );

  const setLevel = (voice: Voice, level: number) => {
    voice.level = level;
    voice.gain.gain.setTargetAtTime(level, context!.currentTime, 0.4);
  };

  /** Quanta musica resta accanto a una sorgente che suona già un brano. */
  const beside = () =>
    [...beds.values()].reduce(
      (rest, { bed, level }) => Math.min(rest, 1 - ((bed.quiets ?? 0) * level) / bed.gain),
      1,
    );

  /** Accende i fondi del posto in cui si è e spegne gli altri. */
  function syncAmbience(): void {
    const target = context;
    if (!target) return;
    const list = wantedBeds();
    for (const [id, voice] of beds)
      if (!list.some((bed) => bed.sound === id)) {
        release(voice, target.currentTime, FADE_SECONDS);
        beds.delete(id);
      }
    for (const bed of list) {
      const playing = beds.get(bed.sound);
      if (playing) {
        playing.bed = bed;
        setLevel(playing, bedLevel(bed, player()));
        continue;
      }
      const sound = sounds.get(bed.sound);
      if (!sound) continue;
      cached(ambient, target, sound).then((buffer) => {
        const still = wantedBeds().find((other) => other.sound === sound.id);
        if (disposed || !still || beds.has(sound.id)) return;
        const gain = target.createGain();
        gain.gain.value = 0;
        gain.connect(ducks.get('ambience')!);
        const loop = AMBIENCE_LOOPS[sound.id];
        const source = loopSource(target, buffer, loop);
        source.connect(gain);
        source.start(target.currentTime, loop?.start ?? 0);
        const voice = { id: sound.id, source, gain, level: 0, bed: still };
        beds.set(sound.id, voice);
        setLevel(voice, bedLevel(still, player()));
        applyDucking();
      }, warn(sound.id));
    }
    applyDucking();
  }

  /** Mentre qualcuno parla la musica e l'ambiente si fanno da parte. */
  const applyDucking = () => {
    if (!context) return;
    const busy = experience === 'activity' || experience === 'explore';
    const factors = {
      music: (talking ? DUCK.music : 1) * beside() * (headphones || ownMusic ? 0 : 1),
      ambience: (talking || busy ? DUCK.ambience : 1) * (headphones || ownMusic ? 0.3 : 1),
    };
    for (const [name, node] of ducks)
      node.gain.setTargetAtTime(
        factors[name as keyof typeof factors],
        context.currentTime,
        talking ? 0.05 : 0.25,
      );
  };

  const applyVolumes = () => {
    if (!context) return;
    for (const [name, node] of channels)
      node.gain.setTargetAtTime(channelVolume(game.save.state.settings, name), context.currentTime, 0.05);
  };

  const resume = () => {
    if (context && context.state !== 'running' && !hidden()) context.resume().catch(() => {});
  };

  /** Chiamato a ogni gesto: la prima volta crea il contesto, poi lo risveglia se il browser l'ha fermato. */
  const unlock = () => {
    if (disposed) return;
    if (!context) {
      const created = env.createContext();
      if (!created) return;
      context = created;
      for (const name of AUDIO_CHANNELS) {
        const node = created.createGain();
        node.gain.value = channelVolume(game.save.state.settings, name);
        node.connect(created.destination);
        channels.set(name, node);
      }
      for (const name of ['music', 'ambience'] as const) {
        const node = created.createGain();
        node.connect(channels.get(name)!);
        ducks.set(name, node);
      }
      for (const sound of sounds.values())
        if (sound.channel === 'effects') cached(effects, created, sound).catch(warn(sound.id));
      applyDucking();
      playWanted();
      syncAmbience();
      if (hidden()) created.suspend().catch(() => {});
    }
    resume();
  };

  const onVisibility = () => {
    if (!context) return;
    if (hidden()) context.suspend().catch(() => {});
    else resume();
  };

  function play(cue: SoundCue): void {
    const target = context;
    if (!target || hidden()) return;
    const sound = pickVariant(cueVariants(sounds, cue), lastVariant.get(cue), env.random);
    if (!sound) return;
    lastVariant.set(cue, sound.id);
    const asked = env.now();
    cached(effects, target, sound).then((buffer) => {
      if (disposed || env.now() - asked > LATE_MS) return;
      const source = target.createBufferSource();
      const gain = target.createGain();
      source.buffer = buffer;
      gain.gain.value = sound.gain ?? 1;
      source.connect(gain);
      gain.connect(channels.get(sound.channel)!);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
      };
      source.start();
    }, warn(sound.id));
  }

  /** Un suono che nasce in un punto: campioni fatti dal gioco (di norma una voce) o un file. */
  function playAt(sound: WorldSound, volume = 1, channel: AudioChannel = 'voices'): void {
    const target = context;
    const file = 'soundId' in sound ? sounds.get(sound.soundId) : undefined;
    const line = file?.channel ?? channel;
    const missing = 'soundId' in sound && !file;
    if (!target || hidden() || missing || channelVolume(game.save.state.settings, line) === 0)
      return sound.ended?.(false);
    const output = channels.get(line)!;
    if ('samples' in sound) {
      const buffer = target.createBuffer(1, sound.samples.length, sound.rate);
      buffer.getChannelData(0).set(sound.samples);
      world.play(target, output, sound, buffer, volume);
      return;
    }
    const asked = place;
    cached(effects, target, file!).then(
      (buffer) => {
        if (disposed || asked !== place) return sound.ended?.(false);
        world.play(target, output, sound, buffer, volume * (file!.gain ?? 1));
      },
      (error: unknown) => {
        warn(file!.id)(error);
        sound.ended?.(false);
      },
    );
  }

  /** Un oggetto toccato risponde piano, da dove sta. Dentro un'esperienza il punto è di un'altra scena. */
  const tap = ({ at, strength }: Feedback) => {
    const here = game.locate({ kind: 'player' });
    const spot = experience === null && at ? at : here;
    if (spot) playAt({ ...TAP_SOURCE, at: spot, reach: 16 }, 0.5 + strength / 2, 'effects');
  };

  const takeOff = () => {
    headphones?.stop();
  };

  /** Il brano che si sente solo con le cuffie, sul canale della musica. */
  function wearHeadphones(): void {
    const target = context;
    if (!target || headphones || hidden()) return;
    const [left, right] = renderHeadphones(HEADPHONES_RATE);
    const buffer = target.createBuffer(2, left.length, HEADPHONES_RATE);
    buffer.getChannelData(0).set(left);
    buffer.getChannelData(1).set(right);
    const source = target.createBufferSource();
    source.buffer = buffer;
    source.connect(channels.get('music')!);
    source.onended = () => {
      source.disconnect();
      if (headphones !== source) return;
      headphones = null;
      applyDucking();
    };
    headphones = source;
    source.start();
    applyDucking();
  }

  // Ogni tasto fisico dell'interfaccia fa il suo scatto, con il mouse come con la tastiera.
  const onKey = (event: Event) => {
    const hit = event.target as Element | null;
    if (hit?.closest?.('.cg-btn, .cg-button, .workspace-side .button')) play('ui-select');
  };

  const subscriptions = [
    game.events.on('settings:changed', applyVolumes),
    game.events.on('experience:opened', ({ target }) => {
      takeOff();
      experience = target.kind;
      ownMusic = target.kind === 'play' && OWN_MUSIC.has(target.minigameId);
      syncMusic();
      applyDucking();
    }),
    game.events.on('experience:closed', () => {
      experience = null;
      talking = false;
      ownMusic = false;
      syncMusic();
      // Un gioco appena vinto può aver acceso qualcosa nel posto in cui si è.
      syncAmbience();
      applyDucking();
    }),
    game.events.on('dialogue:line', () => {
      talking = true;
      applyDucking();
    }),
    game.events.on('dialogue:ended', () => {
      talking = false;
      applyDucking();
    }),
    game.events.on('room:entered', ({ areaId, roomId }) => {
      room = { areaId, roomId };
      syncAmbience();
    }),
    game.events.on('sound', ({ cue }) => play(cue)),
    game.events.on('sound:world', (sound) => playAt(sound)),
    game.events.on('feedback:touch', tap),
    game.events.on('discovery:found', ({ discoveryId }) => {
      if (discoveryId === HEADPHONES_DISCOVERY) wearHeadphones();
    }),
  ];
  for (const type of GESTURES) env.window.addEventListener(type, unlock, true);
  env.document.addEventListener('visibilitychange', onVisibility);
  env.document.addEventListener('click', onKey, true);
  if (env.activated()) unlock();

  return {
    areaEntered(_instance, definition) {
      // Uscendo dal posto le cuffie restano sul loro supporto.
      if (area && area.id !== definition.id) {
        takeOff();
        place++;
        if (context) world.stop(context);
      }
      area = definition;
      syncMusic();
      syncAmbience();
    },
    update() {
      if (!context) return;
      world.update(context);
      let moved = false;
      for (const voice of beds.values()) {
        if (!voice.bed.at) continue;
        const level = bedLevel(voice.bed, player());
        // Solo quando cambia davvero, per non riempire l'orologio audio di comandi.
        if (Math.abs(level - voice.level) <= 0.02) continue;
        setLevel(voice, level);
        moved ||= voice.bed.quiets !== undefined;
      }
      if (moved) applyDucking();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      subscriptions.forEach((off) => off());
      if (context) world.stop(context);
      for (const type of GESTURES) env.window.removeEventListener(type, unlock, true);
      env.document.removeEventListener('visibilitychange', onVisibility);
      env.document.removeEventListener('click', onKey, true);
      for (const voice of [music, music?.previous, ...beds.values()]) {
        if (!voice) continue;
        voice.source.stop();
        voice.source.disconnect();
        voice.gain.disconnect();
      }
      music = null;
      beds.clear();
      takeOff();
      headphones = null;
      for (const node of [...ducks.values(), ...channels.values()]) node.disconnect();
      ducks.clear();
      channels.clear();
      effects.clear();
      ambient.clear();
      context?.close().catch(() => {});
      context = null;
    },
  };
}
