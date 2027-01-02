import { describe, expect, it } from 'vitest';
import type { SimAction } from '../../src/contracts';
import texts from '../../src/content/texts/it/sim-wave';
import wave, { lit, type WaveState } from '../../src/simulation/wave';

const run = (actions: readonly SimAction[], state: WaveState = wave.initial()) =>
  actions.reduce((current, action) => wave.apply(current, action).state, state);

// Le dimostrazioni dei passi del corso, nell'ordine.
const steps: readonly { goal: string; demo: SimAction }[] = [
  { goal: 'on', demo: { type: 'power' } },
  { goal: 'freq', demo: { type: 'freq', value: 4 } },
  { goal: 'tuned', demo: { type: 'tune', value: 4 } },
  { goal: 'away', demo: { type: 'distance', value: 3 } },
  { goal: 'heard', demo: { type: 'amp', value: 3 } },
];
const before = (index: number) => run(steps.slice(0, index).map((step) => step.demo));

describe('wave', () => {
  it('parte spenta e senza traguardi raggiunti', () => {
    const state = wave.initial();
    expect(state).toEqual({ on: false, freq: 2, amp: 1, distance: 1, receiver: 2 });
    expect(wave.goalIds).toEqual(steps.map((step) => step.goal));
    for (const goal of wave.goalIds) expect(wave.check(state, goal).reached).toBe(false);
  });

  it('accetta ogni dimostrazione, che raggiunge il suo traguardo', () => {
    steps.forEach(({ goal, demo }, index) => {
      const state = before(index);
      expect(wave.check(state, goal).reached).toBe(false);
      const result = wave.apply(state, demo);
      expect(result.accepted).toBe(true);
      expect(wave.check(result.state, goal)).toEqual({ reached: true, feedbackKeys: [] });
    });
  });

  it('racconta cosa succede alla lucina passo dopo passo', () => {
    const heard = steps.map(({ demo }, index) => wave.apply(before(index), demo).feedbackKey);
    expect(heard).toEqual(['on', 'untuned', 'on', 'weak', 'on'].map((name) => `sim.wave.${name}`));
  });

  it('le azioni sbagliate non raggiungono il traguardo', () => {
    const wrong: SimAction[] = [
      { type: 'freq', value: 4 },
      { type: 'freq', value: 3 },
      { type: 'tune', value: 3 },
      { type: 'distance', value: 2 },
      { type: 'amp', value: 2 },
    ];
    wrong.forEach((action, index) => {
      const state = wave.apply(before(index), action).state;
      const result = wave.check(state, steps[index]!.goal);
      expect(result.reached).toBe(false);
      expect(result.feedbackKeys.length).toBeGreaterThan(0);
    });
  });

  it('heard vale solo con la lucina accesa in fondo al tavolo', () => {
    const far = before(steps.length);
    expect(wave.check(run([{ type: 'power' }], far), 'heard').feedbackKeys).toEqual(['sim.wave.off']);
    expect(wave.check(run([{ type: 'distance', value: 1 }], far), 'heard').feedbackKeys).toEqual([
      'sim.wave.near',
    ]);
    // Va bene anche un'altra frequenza, purché il ricevitore la segua.
    const other = run(
      [
        { type: 'freq', value: 3 },
        { type: 'tune', value: 3 },
      ],
      far,
    );
    expect(lit(other)).toBe(true);
    expect(wave.check(other, 'heard').reached).toBe(true);
  });

  it('rifiuta azioni e valori fuori elenco senza cambiare lo stato', () => {
    const state = before(2);
    const invalid: SimAction[] = [
      { type: 'boh' },
      { type: 'toString', value: 2 },
      { type: 'freq' },
      { type: 'freq', value: 5 },
      { type: 'freq', value: '4' },
      { type: 'amp', value: 0 },
      { type: 'tune', value: 1 },
      { type: 'distance', value: 4 },
      { type: 'distance', value: 2.5 },
    ];
    for (const action of invalid) {
      const result = wave.apply(state, action);
      expect(result).toMatchObject({ accepted: false, feedbackKey: 'sim.wave.invalid' });
      expect(result.state).toBe(state);
    }
    expect(wave.check(state, 'boh').reached).toBe(false);
  });

  it('non modifica lo stato ricevuto', () => {
    const state = wave.initial();
    for (const { demo } of steps) wave.apply(state, demo);
    expect(state).toEqual(wave.initial());
  });

  it('ha un testo per ogni chiave che restituisce', () => {
    const states = steps.map((_, index) => before(index));
    const keys = states.flatMap((state) => [
      ...wave.goalIds.flatMap((goal) => wave.check(state, goal).feedbackKeys),
      ...steps.map(({ demo }) => wave.apply(state, demo).feedbackKey!),
      wave.apply(state, { type: 'boh' }).feedbackKey!,
    ]);
    for (const key of keys) expect(texts).toHaveProperty([key]);
  });
});
