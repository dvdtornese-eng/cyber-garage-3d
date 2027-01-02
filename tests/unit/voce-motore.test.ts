import { describe, expect, it } from 'vitest';
import type { GameContext } from '../../src/contracts';
import type { Playback } from '../../src/contracts/audio';
import type { RenderResult } from '../../src/voce/babble/engine';
import { createVoiceSystem, type VoiceEnvironment } from '../../src/voce';
import { HEARING_RANGE } from '../../src/voce/profiles';

type Sent = {
  samples: Float32Array;
  rate: number;
  at(): unknown;
  reach?: number;
  started(playback: Playback): void;
  ended(heard: boolean): void;
};

/** Un gioco finto e un motore finto: registra ciò che il sistema emette e lascia richiamare gli ascoltatori. */
function setup(options: { speakerAt?: number[]; muted?: boolean } = {}) {
  const listeners = new Map<string, ((event: never) => void)[]>();
  const emitted: { type: string; event: unknown }[] = [];
  let speakerAt = options.speakerAt ?? [5, 0, 0];
  let renders = 0;
  const babble = {
    render: (): RenderResult => {
      renders++;
      return {
        pcm: new Float32Array(2400).fill(0.5),
        sampleRate: 24000,
        duration: 0.1,
        style: 'sim',
        voice: 'lottie',
        syllables: [],
        reveal: [],
        mouth: [
          { time: 0, shape: 'D' },
          { time: 0.08, shape: 'X' },
        ],
      };
    },
  };
  const game = {
    content: {
      sounds: new Map(),
      dialogues: new Map([['d', { id: 'd', nodes: [{ id: 'n', speaker: 'ada', textKey: 'dlg.ada.hi' }] }]]),
    },
    save: { state: { settings: { muted: options.muted ?? false } } },
    text: (key: string) => key,
    locate: (target: { kind: string }) => (target.kind === 'player' ? [0, 0, 0] : speakerAt),
    events: {
      on(type: string, listener: (event: never) => void) {
        listeners.set(type, [...(listeners.get(type) ?? []), listener]);
        return () => {};
      },
      emit(type: string, event: unknown) {
        emitted.push({ type, event });
      },
    },
  } as unknown as GameContext;
  const env: VoiceEnvironment = {
    babble,
    document: { hidden: false, addEventListener: () => {} },
    activated: () => true,
  };
  const system = createVoiceSystem(game, env);
  const fire = (type: string, event: unknown) =>
    (listeners.get(type) ?? []).forEach((listener) => listener(event as never));
  const sent = () =>
    emitted.filter((item) => item.type === 'sound:world').map((item) => item.event as never as Sent);
  const mouths = () =>
    emitted
      .filter((item) => item.type === 'npc:mouth')
      .map((item) => item.event as never as { mouth: Record<string, number> });
  return {
    system,
    fire,
    sent,
    mouths,
    renders: () => renders,
    tick: (delta: number) => system.update?.(delta),
    moveSpeaker: (at: number[]) => {
      speakerAt = at;
    },
  };
}

const playback = (time = 0): Playback & { time: number; stops: number } => {
  const live = {
    time,
    duration: 0.1,
    stops: 0,
    stop() {
      live.stops++;
    },
  };
  return live;
};

describe('voce del motore', () => {
  it('una battuta vicina parte come campioni nel mondo, non come file', () => {
    const t = setup();
    t.fire('npc:bark', { npcId: 'ada', textKey: 'conv.ada.1' });
    const [request] = t.sent();
    expect(request).toBeDefined();
    expect(request!.samples.length).toBe(2400);
    expect(request!.rate).toBe(24000);
    expect(request!.reach).toBe(HEARING_RANGE);
    expect(request!.at()).toEqual([5, 0, 0]);
    expect('soundId' in request!).toBe(false);
  });

  it('chi è lontano oltre la portata non parla', () => {
    const t = setup({ speakerAt: [100, 0, 0] });
    t.fire('npc:bark', { npcId: 'ada', textKey: 'conv.ada.1' });
    expect(t.sent()).toHaveLength(0);
  });

  it('con «muto» nelle impostazioni nessuno parla', () => {
    const t = setup({ muted: true });
    t.fire('npc:bark', { npcId: 'ada', textKey: 'conv.ada.1' });
    expect(t.sent()).toHaveLength(0);
  });

  it('la bocca segue il tempo del motore e si chiude alla fine', () => {
    const t = setup();
    t.fire('npc:bark', { npcId: 'ada', textKey: 'conv.ada.1' });
    const p = playback(0.01);
    t.sent()[0]!.started(p);
    t.tick(0.5);
    expect(t.mouths().at(-1)!.mouth['mouth-open']).toBeGreaterThan(0.5);
    p.time = 0.2;
    t.tick(1);
    expect(t.mouths().at(-1)!.mouth['mouth-open']).toBeLessThan(0.05);
  });

  it('una battuta aspetta che la precedente finisca', () => {
    const t = setup();
    t.fire('npc:bark', { npcId: 'ada', textKey: 'conv.ada.1' });
    t.fire('npc:bark', { npcId: 'ada', textKey: 'conv.ada.2' });
    expect(t.sent()).toHaveLength(1);
    t.sent()[0]!.started(playback());
    t.sent()[0]!.ended(true);
    expect(t.sent()).toHaveLength(2);
  });

  it('se il motore non fa partire la battuta, dopo un attimo passa la successiva', () => {
    const t = setup();
    t.fire('npc:bark', { npcId: 'ada', textKey: 'conv.ada.1' });
    t.fire('npc:bark', { npcId: 'ada', textKey: 'conv.ada.2' });
    t.tick(1);
    t.tick(1);
    expect(t.sent()).toHaveLength(2);
  });

  it("una domanda di dialogo ferma la frase in corso e ne parte un'altra", () => {
    const t = setup();
    t.fire('npc:bark', { npcId: 'ada', textKey: 'conv.ada.1' });
    const p = playback();
    t.sent()[0]!.started(p);
    t.fire('dialogue:line', { dialogueId: 'd', nodeId: 'n' });
    expect(p.stops).toBe(1);
    expect(t.sent()).toHaveLength(2);
  });

  it('le battute si riusano: poche rese per la stessa frase', () => {
    const t = setup();
    for (let i = 0; i < 6; i++) {
      t.fire('npc:bark', { npcId: 'ada', textKey: 'conv.ada.1' });
      t.sent().at(-1)!.ended(true);
    }
    expect(t.renders()).toBeLessThanOrEqual(3);
  });
});
