// Il sistema audio. Tutto ciò che viene dal browser arriva da AudioEnvironment, così si prova in node.
import type { Id, InteractionTarget, SoundDefinition } from '../contracts';
import type { SoundCue } from '../contracts/audio';
import { AUDIO_CHANNELS, type AudioChannel } from '../contracts/audio';
import type { GameContext, GameSystem } from '../contracts/runtime';
import type { AreaDefinition } from '../contracts/world';
import { LOOPS } from './loops';
import { channelVolume, cueVariants, musicFor, pickVariant } from './logic';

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

/** Secondi di sfumatura fra un brano e l'altro. */
export const FADE_SECONDS = 1.2;
/** Un effetto ancora da preparare si suona solo se è pronto entro questo tempo, in millisecondi. */
const LATE_MS = 250;
const GESTURES = ['pointerdown', 'keydown', 'click'] as const;

interface Voice {
  id: Id;
  source: AudioBufferSourceNode;
  gain: GainNode;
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
  let music: Voice | null = null;
  let disposed = false;

  const hidden = () => env.document.visibilityState === 'hidden';
  const warn = (id: Id) => (error: unknown) => console.warn(`Audio «${id}» non disponibile`, error);

  const load = async (target: AudioContext, sound: SoundDefinition): Promise<AudioBuffer> => {
    const bytes = await env.load(sound.url);
    // Forma a funzioni: la sola che i Safari più vecchi capiscono.
    return new Promise((resolve, reject) => {
      target.decodeAudioData(bytes, resolve, reject)?.catch(reject);
    });
  };

  const effect = (target: AudioContext, sound: SoundDefinition): Promise<AudioBuffer> => {
    let buffer = effects.get(sound.id);
    if (!buffer) {
      buffer = load(target, sound);
      effects.set(sound.id, buffer);
      buffer.catch(() => effects.delete(sound.id));
    }
    return buffer;
  };

  const fadeOut = () => {
    if (!context || !music) return;
    const { source, gain } = music;
    const now = context.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(0, now + FADE_SECONDS);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
    };
    source.stop(now + FADE_SECONDS);
    music = null;
  };

  const startMusic = (target: AudioContext, sound: SoundDefinition, buffer: AudioBuffer) => {
    fadeOut();
    const gain = target.createGain();
    const now = target.currentTime;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(sound.gain ?? 1, now + FADE_SECONDS);
    gain.connect(channels.get(sound.channel)!);
    const source = target.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const loop = LOOPS[sound.id];
    if (loop) {
      source.loopStart = loop.start;
      source.loopEnd = loop.start + loop.length;
    }
    source.connect(gain);
    source.start(now, loop?.start ?? 0);
    music = { id: sound.id, source, gain };
  };

  const playWanted = () => {
    const target = context;
    const id = wanted;
    if (!target || id === (music?.id ?? null)) return;
    const sound = id === null ? undefined : sounds.get(id);
    if (!sound) return fadeOut();
    load(target, sound).then((buffer) => {
      // Nel frattempo si può aver cambiato area o chiuso tutto.
      if (!disposed && wanted === id && music?.id !== id) startMusic(target, sound, buffer);
    }, warn(sound.id));
  };

  const syncMusic = () => {
    const id = musicFor(area, experience, sounds);
    if (id === wanted) return;
    wanted = id;
    playWanted();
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
      for (const sound of sounds.values())
        if (sound.channel !== 'music') effect(created, sound).catch(warn(sound.id));
      playWanted();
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
    effect(target, sound).then((buffer) => {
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

  // Ogni tasto fisico dell'interfaccia fa il suo scatto, con il mouse come con la tastiera.
  const onKey = (event: Event) => {
    const hit = event.target as Element | null;
    if (hit?.closest?.('.cg-btn, .cg-button, .workspace-side .button')) play('ui-select');
  };

  const subscriptions = [
    game.events.on('settings:changed', applyVolumes),
    game.events.on('experience:opened', ({ target }) => {
      experience = target.kind;
      syncMusic();
    }),
    game.events.on('experience:closed', () => {
      experience = null;
      syncMusic();
    }),
    game.events.on('sound', ({ cue }) => play(cue)),
  ];
  for (const type of GESTURES) env.window.addEventListener(type, unlock, true);
  env.document.addEventListener('visibilitychange', onVisibility);
  env.document.addEventListener('click', onKey, true);
  if (env.activated()) unlock();

  return {
    areaEntered(_instance, definition) {
      area = definition;
      syncMusic();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      subscriptions.forEach((off) => off());
      for (const type of GESTURES) env.window.removeEventListener(type, unlock, true);
      env.document.removeEventListener('visibilitychange', onVisibility);
      env.document.removeEventListener('click', onKey, true);
      music?.source.stop();
      music?.source.disconnect();
      music?.gain.disconnect();
      music = null;
      channels.forEach((node) => node.disconnect());
      channels.clear();
      effects.clear();
      context?.close().catch(() => {});
      context = null;
    },
  };
}
