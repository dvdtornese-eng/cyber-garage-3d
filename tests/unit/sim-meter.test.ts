import { describe, expect, it } from 'vitest';
import type { SimAction } from '../../src/contracts';
import texts from '../../src/content/texts/it/sim-meter';
import meter, { type MeterState } from '../../src/simulation/meter';

const start = (): MeterState => ({
  ...meter.initial(),
  appliances: [
    { id: 'led', watts: 10 },
    { id: 'portatile', watts: 50 },
    { id: 'bollitore', watts: 2000 },
    { id: 'forno', watts: 2000 },
  ],
});

const run = (actions: readonly SimAction[], state = start()) =>
  actions.reduce((current, action) => meter.apply(current, action).state, state);

// Le dimostrazioni dei passi del corso, in ordine.
const demos: readonly (readonly [goal: string, actions: readonly SimAction[]])[] = [
  ['lit', [{ type: 'plug', id: 'led' }]],
  ['boil', [{ type: 'plug', id: 'bollitore' }]],
  ['tripped', [{ type: 'plug', id: 'forno' }]],
  ['restored', [{ type: 'unplug', id: 'forno' }, { type: 'reset' }]],
  ['equal', [{ type: 'hours', value: 10 }]],
];

const blown = () =>
  run([
    { type: 'plug', id: 'bollitore' },
    { type: 'plug', id: 'forno' },
  ]);

describe('meter', () => {
  it('parte senza traguardi raggiunti', () => {
    for (const state of [meter.initial(), start()])
      for (const goal of meter.goalIds) {
        const result = meter.check(state, goal);
        expect(result.reached).toBe(false);
        expect(texts).toHaveProperty([result.feedbackKeys[0] ?? '']);
      }
    expect(meter.check(start(), 'boh').reached).toBe(false);
  });

  it('ogni dimostrazione è accettata e raggiunge il suo traguardo, non prima', () => {
    expect(demos.map(([goal]) => goal)).toEqual(meter.goalIds);
    let state = start();
    for (const [goal, actions] of demos) {
      expect(meter.check(state, goal).reached).toBe(false);
      for (const action of actions) {
        const before = structuredClone(state);
        const result = meter.apply(state, action);
        expect(result.accepted).toBe(true);
        expect(state).toEqual(before);
        state = result.state;
      }
      expect(meter.check(state, goal)).toEqual({ reached: true, feedbackKeys: [] });
    }
  });

  it('stacca solo oltre il limite', () => {
    const exact = run([{ type: 'plug', id: 'bollitore' }], { ...start(), limit: 2000 });
    expect(exact.tripped).toBe(false);
    expect(meter.apply(exact, { type: 'plug', id: 'led' })).toMatchObject({
      accepted: true,
      feedbackKey: 'sim.meter.tripped',
      state: { tripped: true, everTripped: true },
    });
  });

  it('a contatore staccato non attacca, e si rialza solo dopo aver tolto abbastanza', () => {
    const state = blown();
    expect(meter.apply(state, { type: 'plug', id: 'led' }).feedbackKey).toBe('sim.meter.first-reset');
    expect(meter.apply(state, { type: 'reset' })).toMatchObject({
      accepted: false,
      feedbackKey: 'sim.meter.still',
    });
    expect(meter.check(state, 'restored').reached).toBe(false);
    const restored = run([{ type: 'unplug', id: 'bollitore' }, { type: 'reset' }], state);
    expect(meter.check(restored, 'restored').reached).toBe(true);
  });

  it('rifiuta le azioni sbagliate senza cambiare lo stato', () => {
    const state = run([{ type: 'plug', id: 'portatile' }]);
    const invalid: SimAction[] = [
      { type: 'boh' },
      { type: 'plug', id: 'frigo' },
      { type: 'plug', id: 'portatile' },
      { type: 'unplug', id: 'led' },
      { type: 'reset' },
      { type: 'hours', value: 3 },
      { type: 'hours', value: '10' },
    ];
    for (const action of invalid) {
      const result = meter.apply(state, action);
      expect(result.accepted).toBe(false);
      expect(result.state).toBe(state);
      expect(texts).toHaveProperty([result.feedbackKey ?? '']);
    }
    for (const goal of meter.goalIds) expect(meter.check(state, goal).reached).toBe(false);
  });

  it('con 5 ore la lampadina consuma ancora poco', () => {
    expect(meter.check(run([{ type: 'hours', value: 5 }]), 'equal')).toEqual({
      reached: false,
      feedbackKeys: ['sim.meter.less'],
    });
  });
});
