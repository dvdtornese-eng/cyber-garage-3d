import { describe, expect, it } from 'vitest';
import { startState, type SimAction } from '../../src/contracts';
import texts from '../../src/content/texts/it/sim-stereo';
import stereo, { eyeShift, type StereoState } from '../../src/simulation/stereo';

const setup = {
  view: 'both',
  eyes: [],
  picked: '',
  sep: 63,
  sawFlat: false,
  objects: [
    { id: 'cubo', nome: 'Cubo', distance: 1 },
    { id: 'sfera', nome: 'Sfera', distance: 2 },
    { id: 'cono', nome: 'Cono', distance: 4 },
  ],
};

const start = () => startState(stereo, { setup }) as StereoState;

const run = (actions: readonly SimAction[], state = start()) =>
  actions.reduce((current, action) => stereo.apply(current, action).state, state);

// Le dimostrazioni dei passi dell'attività, in ordine.
const steps: { goal: string; demo: SimAction[] }[] = [
  {
    goal: 'looked',
    demo: [
      { type: 'eye', value: 'left' },
      { type: 'eye', value: 'right' },
    ],
  },
  { goal: 'nearest', demo: [{ type: 'pick', id: 'cubo' }] },
  { goal: 'flat', demo: [{ type: 'separation', value: 0 }] },
  { goal: 'depth', demo: [{ type: 'separation', value: 63 }] },
];

describe('stereo', () => {
  it('parte senza traguardi raggiunti', () => {
    for (const state of [stereo.initial(), start()])
      for (const goal of stereo.goalIds) expect(stereo.check(state, goal).reached).toBe(false);
    expect(stereo.check(start(), 'boh').reached).toBe(false);
  });

  it('accetta ogni dimostrazione e raggiunge il suo traguardo, anche ripetuta', () => {
    let state = start();
    for (const { goal, demo } of steps) {
      expect(stereo.check(state, goal).reached).toBe(false);
      for (const action of [...demo, ...demo]) {
        const before = structuredClone(state);
        const result = stereo.apply(state, action);
        expect(result.accepted).toBe(true);
        expect(state).toEqual(before);
        state = result.state;
      }
      expect(stereo.check(state, goal)).toEqual({ reached: true, feedbackKeys: [] });
    }
  });

  it('non raggiunge i traguardi con le azioni sbagliate', () => {
    const wrong: Record<string, SimAction[]> = {
      looked: [
        { type: 'eye', value: 'left' },
        { type: 'eye', value: 'both' },
      ],
      nearest: [{ type: 'pick', id: 'sfera' }],
      flat: [{ type: 'separation', value: 200 }],
      // Le telecamere a 63 millimetri senza aver mai visto il mondo piatto.
      depth: [{ type: 'separation', value: 63 }],
    };
    for (const goal of stereo.goalIds) {
      const result = stereo.check(run(wrong[goal] ?? []), goal);
      expect(result.reached).toBe(false);
      expect(result.feedbackKeys).toHaveLength(1);
    }
    expect(stereo.check(run([{ type: 'separation', value: 0 }]), 'depth').reached).toBe(false);
  });

  it('rifiuta le azioni non valide senza cambiare lo stato', () => {
    const state = start();
    const invalid: SimAction[] = [
      { type: 'boh' },
      { type: 'eye' },
      { type: 'eye', value: 'su' },
      { type: 'pick', id: 'dado' },
      { type: 'separation' },
      { type: 'separation', value: 10 },
      { type: 'separation', value: '0' },
    ];
    for (const action of invalid) {
      const result = stereo.apply(state, action);
      expect(result).toMatchObject({ accepted: false, feedbackKey: 'sim.stereo.invalid' });
      expect(result.state).toBe(state);
    }
    for (const id of ['sfera', 'cono'])
      expect(stereo.apply(state, { type: 'pick', id })).toEqual({
        state,
        accepted: false,
        feedbackKey: 'sim.stereo.far',
      });
  });

  it('spiega il mondo piatto e gli occhi troppo lontani', () => {
    const key = (value: number) => stereo.apply(start(), { type: 'separation', value }).feedbackKey;
    expect(key(0)).toBe('sim.stereo.flat');
    expect(key(200)).toBe('sim.stereo.wide');
    expect(key(63)).toBeUndefined();
  });

  it('ignora i parametri: nessun passo ne usa', () => {
    const done = run(steps.flatMap((step) => step.demo));
    expect(stereo.check(done, 'depth', { sep: 200 }).reached).toBe(true);
    expect(stereo.check(start(), 'flat', { sep: 63 }).reached).toBe(false);
  });

  it('sposta di più le forme vicine, in versi opposti, e niente a zero', () => {
    expect(eyeShift(63, 1, 'left')).toBeCloseTo(0.15);
    expect(eyeShift(63, 1, 'right')).toBeCloseTo(-0.15);
    expect(eyeShift(63, 4, 'left')).toBeLessThan(eyeShift(63, 2, 'left'));
    expect(Math.abs(eyeShift(0, 1, 'right'))).toBe(0);
  });

  it('ha un testo per ogni frase', () => {
    const states = [start(), run(steps.flatMap((step) => step.demo))];
    const keys = states.flatMap((state) => [
      ...stereo.goalIds.flatMap((goal) => stereo.check(state, goal).feedbackKeys),
      ...stereo.check(state, 'boh').feedbackKeys,
    ]);
    for (const key of keys) expect(texts).toHaveProperty([key]);
  });
});
