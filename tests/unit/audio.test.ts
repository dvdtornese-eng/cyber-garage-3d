import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { SOUND_CUES, type SoundDefinition } from '../../src/contracts/audio';
import type { GameEvents } from '../../src/contracts/events';
import type { GameContext } from '../../src/contracts/runtime';
import { newSave } from '../../src/contracts/save';
import type { AreaDefinition } from '../../src/contracts/world';
import { content } from '../../src/content';
import { LOOPS } from '../../src/audio/loops';
import { channelVolume, cueVariants, decodeDataUrl, musicFor, pickVariant } from '../../src/audio/logic';
import { createAudioSystem, type AudioEnvironment } from '../../src/audio/system';

const sounds = content.sounds;
const MUSIC = ['music-campus', 'music-garage', 'music-activity'];
const file = (sound: SoundDefinition) => `src/assets/audio/${sound.id}.mp3`;

describe('file audio', () => {
  it('ogni effetto richiesto dai moduli ha almeno un suono', () => {
    for (const cue of SOUND_CUES) expect(cueVariants(sounds, cue).length, cue).toBeGreaterThan(0);
  });

  it("i tre brani ci sono, in ripetizione, con il loro giro dentro l'MP3 e sotto i 500 KB", () => {
    for (const id of MUSIC) {
      const sound = sounds.get(id)!;
      expect(sound).toMatchObject({ channel: 'music', loop: true });
      expect(statSync(file(sound)).size).toBeLessThan(500 * 1024);
      const { start, length } = LOOPS[id]!;
      // 80 kbit/s: il file contiene il giro più i due margini.
      expect(statSync(file(sound)).size / 10_000).toBeGreaterThan(start + length);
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
  const playing = () => sources.map((source) => source.buffer?.url ?? '');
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
    expect(t.sources[0]!.loopStart).toBe(LOOPS['music-campus']!.start);
    expect(t.sources[0]!.loopEnd).toBeCloseTo(0.5 + LOOPS['music-campus']!.length);
  });

  it('cambia brano con area ed esperienze, sfumando quello di prima', async () => {
    const t = setup();
    await t.gesture();
    await t.enter('campus');
    await t.enter('garage');
    await t.emit('experience:opened', { target: { kind: 'talk', npcId: 'x' } });
    await t.emit('experience:opened', { target: { kind: 'activity', activityId: 'x' } });
    await t.emit('experience:closed', { target: { kind: 'activity', activityId: 'x' } });
    const urls = ['campus', 'garage', 'activity', 'garage'].map((id) => sounds.get(`music-${id}`)!.url);
    expect(t.playing()).toEqual(urls);
    expect(t.sources.slice(0, 3).every((source) => source.stop.mock.calls.length === 1)).toBe(true);
    expect(t.sources[3]!.stop).not.toHaveBeenCalled();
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
