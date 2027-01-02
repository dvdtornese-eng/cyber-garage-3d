import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { SOUND_CUES, type SoundDefinition } from '../../src/contracts/audio';
import type { GameEvents } from '../../src/contracts/events';
import type { GameContext } from '../../src/contracts/runtime';
import { newMinigame } from '../../src/contracts/minigame';
import { newSave } from '../../src/contracts/save';
import type { AreaDefinition } from '../../src/contracts/world';
import { content } from '../../src/content';
import { AMBIENCE, bedLevel, bedsFor } from '../../src/audio/ambience';
import { AMBIENCE_LOOPS } from '../../src/audio/ambience-loops';
import { HEADPHONES_DISCOVERY, HEADPHONES_SECONDS, renderHeadphones } from '../../src/audio/headphones';
import { LOOPS } from '../../src/audio/loops';
import { channelVolume, cueVariants, decodeDataUrl, musicFor, pickVariant } from '../../src/audio/logic';
import { LIMIT, loudness, walled } from '../../src/audio/world';
import { createAudioSystem, DUCK, type AudioEnvironment } from '../../src/audio/system';

const sounds = content.sounds;
const MUSIC = ['music-campus', 'music-garage', 'music-activity'];
const file = (sound: SoundDefinition) => `src/assets/audio/${sound.id}.mp3`;

describe('file audio', () => {
  it('ogni effetto richiesto dai moduli ha almeno un suono', () => {
    for (const cue of SOUND_CUES) expect(cueVariants(sounds, cue).length, cue).toBeGreaterThan(0);
  });

  it("i tre brani ci sono, in ripetizione, con il loro giro dentro l'MP3 e sotto 1,2 MB", () => {
    for (const id of MUSIC) {
      const sound = sounds.get(id)!;
      expect(sound).toMatchObject({ channel: 'music', loop: true });
      expect(statSync(file(sound)).size).toBeLessThan(1.2 * 1024 * 1024);
      const { start, length } = LOOPS[id]!;
      // 128 kbit/s: il file contiene il giro più i due margini.
      expect(statSync(file(sound)).size / 16_000).toBeGreaterThan(start + length);
    }
  });

  it('ogni suono è un MP3 presente e con licenza ammessa', () => {
    for (const sound of sounds.values()) {
      expect(existsSync(file(sound)), sound.id).toBe(true);
      const head = readFileSync(file(sound)).subarray(0, 3);
      expect(head.toString('latin1') === 'ID3' || head[0] === 0xff, sound.id).toBe(true);
      expect(['original', 'CC0-1.0', 'MIT']).toContain(sound.credit.license);
      expect(sound.credit.source, sound.id).toMatch(/^https:\/\//);
    }
  });
});

describe('scelte', () => {
  const garage = { id: 'garage' };

  it("sceglie il brano dall'area e dall'esperienza aperta", () => {
    expect(musicFor(null, null, sounds)).toBeNull();
    expect(musicFor(garage, null, sounds)).toBe('music-garage');
    expect(musicFor({ id: 'garage', musicId: 'music-campus' }, null, sounds)).toBe('music-campus');
    expect(musicFor({ id: 'garage', musicId: 'manca' }, null, sounds)).toBe('music-garage');
    expect(musicFor(garage, 'activity', sounds)).toBe('music-activity');
    expect(musicFor(garage, 'explore', sounds)).toBe('music-activity');
    expect(musicFor(garage, 'talk', sounds)).toBe('music-garage');
    expect(musicFor({ id: 'altrove' }, null, sounds)).toBeNull();
  });

  it('applica volumi e muto', () => {
    const { settings } = newSave();
    expect(channelVolume(settings, 'effects')).toBe(0.8);
    expect(channelVolume({ ...settings, muted: true }, 'effects')).toBe(0);
    expect(channelVolume({ ...settings, volumes: { ...settings.volumes, music: 7 } }, 'music')).toBe(1);
  });

  it('non ripete lo stesso passo due volte di fila', () => {
    const steps = cueVariants(sounds, 'footstep');
    expect(steps.length).toBe(4);
    for (const value of [0, 0.5, 0.999])
      expect(pickVariant(steps, 'footstep-2', () => value)!.id).not.toBe('footstep-2');
    expect(pickVariant([], undefined, () => 0)).toBeUndefined();
  });

  it('legge gli indirizzi data: senza richieste', () => {
    const bytes = (url: string) => [...new Uint8Array(decodeDataUrl(url)!)];
    expect(bytes('data:audio/mpeg;base64,SUQzAA==')).toEqual([73, 68, 51, 0]);
    expect(bytes('data:audio/mpeg,ID%FF')).toEqual([73, 68, 255]);
    expect(decodeDataUrl('./assets/door.mp3')).toBeNull();
  });
});

// ------------------------------------------------------------------ il sistema, con un Web Audio finto

const param = () => ({
  value: 1,
  cancelScheduledValues: vi.fn(),
  setValueAtTime: vi.fn(),
  linearRampToValueAtTime: vi.fn(),
  setTargetAtTime: vi.fn(function (this: { value: number }, value: number) {
    this.value = value;
  }),
});

function setup() {
  const gains: { gain: ReturnType<typeof param> }[] = [];
  const sources: {
    onended: unknown;
    buffer: { url: string } | null;
    loopStart: number;
    loopEnd: number;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
  }[] = [];
  const context = {
    state: 'suspended',
    currentTime: 0,
    destination: {},
    resume: vi.fn(async () => void (context.state = 'running')),
    suspend: vi.fn(async () => void (context.state = 'suspended')),
    close: vi.fn(async () => {}),
    createGain() {
      const node = { gain: param(), connect: vi.fn(), disconnect: vi.fn() };
      gains.push(node);
      return node;
    },
    createBuffer(_channels: number, length: number) {
      const sides = [new Float32Array(length), new Float32Array(length)];
      return { url: 'cuffie', getChannelData: (side: number) => sides[side]! };
    },
    createBufferSource() {
      const node = {
        buffer: null,
        loop: false,
        loopStart: 0,
        loopEnd: 0,
        onended: null,
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      sources.push(node);
      return node;
    },
    decodeAudioData(bytes: ArrayBuffer, done: (buffer: unknown) => void) {
      done({ url: new TextDecoder().decode(bytes) });
    },
  };
  const listeners = new Map<string, () => void>();
  const target = {
    addEventListener: (type: string, listener: () => void) => void listeners.set(type, listener),
    removeEventListener: (type: string) => void listeners.delete(type),
  };
  const page = { ...target, visibilityState: 'visible' as DocumentVisibilityState };
  const createContext = vi.fn(() => context as unknown as AudioContext);
  const player = { position: [0, 0, 0] as [number, number, number] };
  const env: AudioEnvironment = {
    window: target as unknown as Window,
    document: page as unknown as Document,
    createContext,
    load: async (url) => new TextEncoder().encode(url).buffer,
    activated: () => false,
    now: () => 0,
    random: () => 0,
  };
  const handlers = new Map<string, (event: unknown) => void>();
  const save = newSave();
  const game = {
    content,
    save: { state: save },
    locate: () => player.position,
    events: {
      on: (type: string, handler: (event: unknown) => void) => {
        handlers.set(type, handler);
        return () => handlers.delete(type);
      },
    },
  } as unknown as GameContext;
  const system = createAudioSystem(game, env);
  const emit = async <K extends keyof GameEvents>(type: K, event: GameEvents[K]) => {
    handlers.get(type)?.(event);
    await settle();
  };
  const settle = () => new Promise((resolve) => setTimeout(resolve));
  const enter = async (id: string) => {
    await system.areaEntered!(
      null as never,
      content.areas.get(id) as AreaDefinition,
      { position: [0, 0, 0], heading: 0 },
      null as never,
    );
    await settle();
  };
  const gesture = async () => {
    listeners.get('pointerdown')!();
    await settle();
  };
  const all = () => sources.map((source) => source.buffer?.url ?? '');
  const tracks = () => sources.filter((source) => source.buffer?.url.includes('music-'));
  const playing = () => all().filter((url) => !url.includes('ambience-'));
  const bed = (id: string) => sources.find((source) => source.buffer?.url.includes(id));
  return {
    context,
    createContext,
    page,
    listeners,
    handlers,
    save,
    system,
    gains,
    sources,
    player,
    tracks,
    bed,
    emit,
    enter,
    gesture,
    playing,
    settle,
  };
}

describe('sistema audio', () => {
  it('non crea né suona nulla prima di un gesto', async () => {
    const t = setup();
    await t.enter('campus');
    await t.emit('sound', { cue: 'door' });
    expect(t.createContext).not.toHaveBeenCalled();
    await t.gesture();
    expect(t.context.resume).toHaveBeenCalled();
    expect(t.playing()).toEqual([sounds.get('music-campus')!.url]);
    const [music] = t.tracks();
    expect(music!.loopStart).toBe(LOOPS['music-campus']!.start);
    expect(music!.loopEnd).toBeCloseTo(0.5 + LOOPS['music-campus']!.length);
  });

  it('cambia brano con area ed esperienze, sfumando quello di prima', async () => {
    const t = setup();
    await t.gesture();
    // Fra un cambio e l'altro passa abbastanza tempo perché il passaggio cominci.
    const later = () => (t.context.currentTime += 10);
    await t.enter('campus');
    later();
    await t.enter('garage');
    later();
    await t.emit('experience:opened', { target: { kind: 'talk', npcId: 'x' } });
    await t.emit('experience:opened', { target: { kind: 'activity', activityId: 'x' } });
    later();
    await t.emit('experience:closed', { target: { kind: 'activity', activityId: 'x' } });
    const urls = ['campus', 'garage', 'activity', 'garage'].map((id) => sounds.get(`music-${id}`)!.url);
    expect(t.playing()).toEqual(urls);
    const tracks = t.tracks();
    expect(tracks.slice(0, 3).every((source) => source.stop.mock.calls.length === 1)).toBe(true);
    expect(tracks[3]!.stop).not.toHaveBeenCalled();
  });

  it("passa da un brano all'altro sulla battuta", async () => {
    const t = setup();
    await t.gesture();
    await t.enter('campus');
    const { bar } = LOOPS['music-campus']!;
    t.context.currentTime = 4;
    await t.enter('garage');
    const [first, second] = t.tracks();
    const at = 2 * bar!;
    expect(second!.start).toHaveBeenCalledWith(at, LOOPS['music-garage']!.start);
    expect(first!.stop.mock.calls.at(-1)![0]).toBeCloseTo(at + bar!);
  });

  it('annulla il passaggio se si torna indietro prima della battuta', async () => {
    const t = setup();
    await t.gesture();
    await t.enter('campus');
    t.context.currentTime = 4;
    await t.enter('garage');
    t.context.currentTime = 4.5;
    await t.enter('campus');
    const [first, second] = t.tracks();
    expect(t.tracks()).toHaveLength(2);
    expect(second!.stop).toHaveBeenCalledWith();
    expect(first!.stop.mock.calls.at(-1)![0]).toBeGreaterThan(1000);
  });

  it('abbassa musica e ambiente mentre qualcuno parla', async () => {
    const t = setup();
    await t.gesture();
    const [music, , ambience, , duckMusic, duckAmbience] = t.gains;
    const levels = () => [duckMusic!.gain.value, duckAmbience!.gain.value];
    await t.emit('dialogue:line', { npcId: 'x', dialogueId: 'x', nodeId: 'x' });
    expect(levels()).toEqual([DUCK.music, DUCK.ambience]);
    // Il volume scelto dall'utente non si tocca.
    expect([music!.gain.value, ambience!.gain.value]).toEqual([0.5, 0.5]);
    await t.emit('dialogue:ended', { npcId: 'x', dialogueId: 'x' });
    expect(levels()).toEqual([1, 1]);
  });

  it('ogni posto ha il suo ambiente, e la fontana si sente solo da vicino', async () => {
    const t = setup();
    await t.gesture();
    await t.enter('campus');
    expect(t.bed('ambience-birds')!.loopStart).toBe(AMBIENCE_LOOPS['ambience-birds']!.start);
    const water = t.bed('ambience-water')!;
    const fountain = bedsFor('campus', null)[1]!;
    expect(bedLevel(fountain, [fountain.at![0], 0, fountain.at![1]])).toBe(fountain.gain);
    expect(bedLevel(fountain, [fountain.at![0] + 30, 0, fountain.at![1]])).toBe(0);
    await t.enter('garage');
    expect(water.stop).toHaveBeenCalled();
    expect(t.bed('ambience-room')).toBeDefined();
  });

  it('nella stanza delle idee il fondo è più basso', async () => {
    const t = setup();
    await t.gesture();
    await t.enter('garage');
    const gains = t.gains.length;
    await t.emit('room:entered', { areaId: 'garage', roomId: 'ideas' });
    expect(t.gains).toHaveLength(gains);
    expect(t.gains.at(-1)!.gain.value).toBe(AMBIENCE['garage/ideas']![0]!.gain);
  });

  it('la radio di Tullio si sente solo dopo aver ritrovato la stazione, e da vicino copre la musica', async () => {
    const t = setup();
    t.player.position = [6, 0, -6.4];
    await t.gesture();
    await t.enter('campus');
    expect(t.bed('ambience-radio')).toBeUndefined();
    t.save.minigames['radio-tuner'] = { ...newMinigame(), reached: 1 };
    await t.emit('experience:closed', {} as GameEvents['experience:closed']);
    expect(t.bed('ambience-radio')).toBeDefined();
    const duckMusic = t.gains[4]!;
    const near = duckMusic.gain.value;
    expect(near).toBeCloseTo(0.25);
    t.player.position = [6, 0, 30];
    t.system.update!(0.1);
    expect(duckMusic.gain.value).toBe(1);
  });

  it('suona gli effetti e segue le impostazioni', async () => {
    const t = setup();
    await t.gesture();
    await t.emit('sound', { cue: 'door' });
    expect(t.playing()).toEqual([sounds.get('door')!.url]);
    const [music, effects] = t.gains;
    expect([music!.gain.value, effects!.gain.value]).toEqual([0.5, 0.8]);
    t.save.settings.muted = true;
    await t.emit('settings:changed', {});
    expect([music!.gain.value, effects!.gain.value]).toEqual([0, 0]);
  });

  it('si ferma a scheda nascosta e riprende', async () => {
    const t = setup();
    await t.gesture();
    t.page.visibilityState = 'hidden';
    t.listeners.get('visibilitychange')!();
    await t.emit('sound', { cue: 'door' });
    expect(t.context.state).toBe('suspended');
    expect(t.sources).toHaveLength(0);
    t.page.visibilityState = 'visible';
    t.listeners.get('visibilitychange')!();
    expect(t.context.state).toBe('running');
  });

  it('libera tutto', async () => {
    const t = setup();
    await t.enter('garage');
    await t.gesture();
    t.system.dispose();
    expect(t.sources[0]!.stop).toHaveBeenCalled();
    expect(t.context.close).toHaveBeenCalled();
    expect(t.listeners.size).toBe(0);
    expect(t.handlers.size).toBe(0);
  });
});

describe('le cuffie dello Studio', () => {
  it('suonano un brano in stereo, intero e senza distorsioni', () => {
    const [left, right] = renderHeadphones(8000);
    expect(left.length).toBe(Math.ceil(HEADPHONES_SECONDS * 8000));
    let peak = 0;
    for (const side of [left, right]) for (const value of side) peak = Math.max(peak, Math.abs(value));
    expect(peak).toBeCloseTo(0.6, 3);
    expect(left.some((value, i) => Math.abs(value - right[i]!) > 0.05)).toBe(true);
  });

  it('la loro scoperta esiste davvero nello Studio', () => {
    expect(content.discoveries.has(HEADPHONES_DISCOVERY)).toBe(true);
  });

  it('la musica si fa da parte finché suonano, e torna quando finiscono', async () => {
    const t = setup();
    await t.gesture();
    await t.enter('garage');
    const ducks = () => t.gains.map((node) => node.gain.value);
    await t.emit('discovery:found', { discoveryId: 'altro', first: true });
    expect(t.bed('cuffie')).toBeUndefined();
    await t.emit('discovery:found', { discoveryId: HEADPHONES_DISCOVERY, first: true });
    const tune = t.bed('cuffie')!;
    expect(tune.start).toHaveBeenCalled();
    expect(ducks()).toContain(0);
    (tune.onended as () => void)();
    expect(ducks()).not.toContain(0);
  });
});

describe('suoni nel mondo', () => {
  /** Dentro un'area, con l'audio sbloccato, pronto a dire che cosa succede a un suono messo a `x` metri. */
  const ready = async () => {
    const game = setup();
    await game.enter('campus');
    await game.gesture();
    const say = async (x: number) => {
      const started = vi.fn();
      const ended = vi.fn();
      const before = game.sources.length;
      await game.emit('sound:world', {
        samples: new Float32Array(2400),
        rate: 24000,
        at: [x, 0, 0],
        reach: 10,
        started,
        ended,
      });
      return { started, ended, source: game.sources[before] };
    };
    return { ...game, say };
  };

  it('vicino si sente: parte, e la fine arriva una volta sola', async () => {
    const { say } = await ready();
    const voice = await say(2);
    expect(voice.started).toHaveBeenCalledOnce();
    expect(voice.source!.start).toHaveBeenCalledOnce();
    (voice.source!.onended as () => void)();
    (voice.source!.onended as () => void)?.();
    voice.started.mock.calls[0]![0].stop();
    expect(voice.ended.mock.calls).toEqual([[true]]);
  });

  it('lontano o col volume delle voci a zero resta il testo', async () => {
    const { say, save } = await ready();
    const far = await say(30);
    expect(far.source).toBeUndefined();
    expect(far.ended.mock.calls).toEqual([[false]]);
    save.settings.volumes.voices = 0;
    const muted = await say(2);
    expect(muted.started).not.toHaveBeenCalled();
    expect(muted.ended.mock.calls).toEqual([[false]]);
  });

  it('sono pochi insieme e vincono i più vicini', async () => {
    const { say } = await ready();
    const near = [];
    for (let i = 0; i < LIMIT; i++) near.push(await say(2 + i));
    const farther = await say(9);
    expect(farther.ended.mock.calls).toEqual([[false]]);
    const closer = await say(1);
    expect(closer.started).toHaveBeenCalledOnce();
    expect(near.at(-1)!.ended.mock.calls).toEqual([[true]]);
    expect(near[0]!.ended).not.toHaveBeenCalled();
  });

  it('cambiando area tacciono', async () => {
    const { say, enter } = await ready();
    const voice = await say(2);
    await enter('garage');
    expect(voice.ended.mock.calls).toEqual([[true]]);
  });

  it('il tocco di un oggetto fa il suo suono, e col muto no', async () => {
    const { emit, sources, save } = await ready();
    const before = sources.length;
    await emit('feedback:touch', { at: [1, 0, 0], strength: 0.3 });
    expect(sources.length).toBe(before + 1);
    save.settings.muted = true;
    await emit('feedback:touch', { at: [1, 0, 0], strength: 0.3 });
    expect(sources.length).toBe(before + 1);
  });

  it('più lontano è più piano, e un muro in mezzo si riconosce', () => {
    expect(loudness(1, 10)).toBe(1);
    expect(loudness(4, 10)).toBeGreaterThan(loudness(7, 10));
    expect(loudness(10, 10)).toBe(0);
    const wall = {
      wall: true as const,
      kind: 'box' as const,
      center: [2, 0] as const,
      size: [0.2, 4] as const,
    };
    expect(walled([wall], [0, 0, 0], [4, 0, 0])).toBe(true);
    expect(walled([wall], [0, 0, 0], [1, 0, 0])).toBe(false);
    expect(walled([wall], [0, 0, 3], [4, 0, 3])).toBe(false);
  });
});
