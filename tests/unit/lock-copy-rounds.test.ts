// Serratura, copia e decisioni a giri: le regole e le dimostrazioni delle attività che verranno.
import { describe, expect, it } from 'vitest';
import { startState, type Json, type SimAction, type Simulation } from '../../src/contracts';
import copy, { fingerprint, type CopyState } from '../../src/simulation/copy';
import decide, { currentRound, type DecideState } from '../../src/simulation/decide';
import lock, { grade, type LockState } from '../../src/simulation/lock';

type Step = { goalId: string; goalParams?: Json; actionTypes: string[]; demo: SimAction[] };
type Activity = { id: string; bench: string; setup: { [key: string]: Json }; steps: Step[] };

// Preparazione e passi `demo` copiati dai dati dei corsi.
const ACTIVITIES: Activity[] = [
  {
    id: 'lock-strength',
    bench: 'lock',
    setup: { wheels: 3, symbols: 'digits', pick: 'random', brake: false, tried: false },
    steps: [
      { goalId: 'tried', actionTypes: ['try'], demo: [{ type: 'try' }] },
      {
        goalId: 'length',
        goalParams: { wheels: 12 },
        actionTypes: ['wheel', 'try'],
        demo: [
          { type: 'wheel', by: 3 },
          { type: 'wheel', by: 3 },
          { type: 'wheel', by: 3 },
        ],
      },
      {
        goalId: 'grade',
        goalParams: { min: 3 },
        actionTypes: ['wheel', 'symbols', 'try'],
        demo: [
          { type: 'symbols', id: 'letters' },
          { type: 'wheel', by: 3 },
        ],
      },
      {
        goalId: 'picked',
        goalParams: { pick: 'common' },
        actionTypes: ['pick', 'try'],
        demo: [{ type: 'pick', id: 'common' }],
      },
      {
        goalId: 'safe',
        actionTypes: ['pick', 'brake', 'try'],
        demo: [{ type: 'pick', id: 'random' }, { type: 'brake' }],
      },
    ],
  },
  {
    id: 'untouched-original',
    bench: 'copy',
    setup: {
      original: 'Torno alle 5',
      copy: '',
      blocked: false,
      prints: { original: '', copy: '' },
      compared: '',
    },
    steps: [
      { goalId: 'blocked', actionTypes: ['block', 'edit-original'], demo: [{ type: 'block' }] },
      { goalId: 'copied', actionTypes: ['copy', 'edit-original'], demo: [{ type: 'copy' }] },
      {
        goalId: 'printed',
        actionTypes: ['print', 'edit-original'],
        demo: [
          { type: 'print', on: 'original' },
          { type: 'print', on: 'copy' },
        ],
      },
      { goalId: 'matched', actionTypes: ['print', 'compare', 'edit-original'], demo: [{ type: 'compare' }] },
      {
        goalId: 'changed',
        actionTypes: ['change', 'print', 'compare', 'edit-original'],
        demo: [{ type: 'change' }, { type: 'print', on: 'copy' }, { type: 'compare' }],
      },
    ],
  },
  {
    id: 'vera-holiday',
    bench: 'decide',
    setup: {
      look: 'holiday',
      mood: 'start',
      readings: [
        { id: 'chi', nameKey: 'chi', valueKey: 'chi', round: 1 },
        { id: 'serve', nameKey: 'serve', valueKey: 'serve', round: 1 },
        { id: 'dentro', nameKey: 'dentro', valueKey: 'dentro', round: 1 },
        { id: 'testo', nameKey: 'testo', valueKey: 'testo', round: 2 },
        { id: 'numero', nameKey: 'numero', valueKey: 'numero', round: 2 },
        { id: 'fretta', nameKey: 'fretta', valueKey: 'fretta', round: 2 },
        { id: 'ritorno', nameKey: 'ritorno', valueKey: 'ritorno', round: 3 },
        { id: 'ancora', nameKey: 'ancora', valueKey: 'ancora', round: 3 },
        { id: 'registro', nameKey: 'registro', valueKey: 'registro', round: 3 },
      ],
      choices: [
        { id: 'presta', nameKey: 'presta', resultKey: 'presta', mood: 'presta', right: false, round: 1 },
        { id: 'proprio', nameKey: 'proprio', resultKey: 'proprio', mood: 'proprio', right: true, round: 1 },
        { id: 'foglio', nameKey: 'foglio', resultKey: 'foglio', mood: 'foglio', right: false, round: 1 },
        { id: 'manda', nameKey: 'manda', resultKey: 'manda', mood: 'manda', right: false, round: 2 },
        { id: 'chiama', nameKey: 'chiama', resultKey: 'chiama', mood: 'chiama', right: true, round: 2 },
        {
          id: 'rispondi',
          nameKey: 'rispondi',
          resultKey: 'rispondi',
          mood: 'rispondi',
          right: false,
          round: 2,
        },
        { id: 'lascia', nameKey: 'lascia', resultKey: 'lascia', mood: 'lascia', right: false, round: 3 },
        { id: 'togli', nameKey: 'togli', resultKey: 'togli', mood: 'togli', right: true, round: 3 },
        { id: 'cambia', nameKey: 'cambia', resultKey: 'cambia', mood: 'cambia', right: false, round: 3 },
      ],
    },
    steps: [
      {
        goalId: 'read',
        goalParams: { round: 1 },
        actionTypes: ['read'],
        demo: [
          { type: 'read', id: 'chi' },
          { type: 'read', id: 'serve' },
          { type: 'read', id: 'dentro' },
        ],
      },
      {
        goalId: 'decided',
        goalParams: { round: 1 },
        actionTypes: ['read', 'choose'],
        demo: [{ type: 'choose', id: 'proprio' }],
      },
      {
        goalId: 'read',
        goalParams: { round: 2 },
        actionTypes: ['read'],
        demo: [
          { type: 'read', id: 'testo' },
          { type: 'read', id: 'numero' },
          { type: 'read', id: 'fretta' },
        ],
      },
      {
        goalId: 'decided',
        goalParams: { round: 2 },
        actionTypes: ['read', 'choose'],
        demo: [{ type: 'choose', id: 'chiama' }],
      },
      {
        goalId: 'decided',
        goalParams: { round: 3 },
        actionTypes: ['read', 'choose'],
        demo: [{ type: 'choose', id: 'togli' }],
      },
    ],
  },
  {
    id: 'missing-sign',
    bench: 'decide',
    setup: {
      look: 'sign',
      mood: 'start',
      readings: [
        { id: 'chiodi', nameKey: 'chiodi', valueKey: 'chiodi', round: 1 },
        { id: 'goccia', nameKey: 'goccia', valueKey: 'goccia', round: 1 },
        { id: 'bacheca', nameKey: 'bacheca', valueKey: 'bacheca', round: 1 },
        { id: 'nove', nameKey: 'nove', valueKey: 'nove', round: 2 },
        { id: 'undicif', nameKey: 'undicif', valueKey: 'undicif', round: 2 },
        { id: 'porta', nameKey: 'porta', valueKey: 'porta', round: 2 },
        { id: 'verde', nameKey: 'verde', valueKey: 'verde', round: 3 },
        { id: 'serra', nameKey: 'serra', valueKey: 'serra', round: 3 },
        { id: 'lista', nameKey: 'lista', valueKey: 'lista', round: 3 },
      ],
      choices: [
        { id: 'pulisci', nameKey: 'pulisci', resultKey: 'pulisci', mood: 'pulisci', right: false, round: 1 },
        {
          id: 'fotografa',
          nameKey: 'fotografa',
          resultKey: 'fotografa',
          mood: 'fotografa',
          right: true,
          round: 1,
        },
        { id: 'chiedi', nameKey: 'chiedi', resultKey: 'chiedi', mood: 'chiedi', right: false, round: 1 },
        { id: 'prima', nameKey: 'prima', resultKey: 'prima', mood: 'prima', right: false, round: 2 },
        { id: 'fra', nameKey: 'fra', resultKey: 'fra', mood: 'fra', right: true, round: 2 },
        {
          id: 'presonives',
          nameKey: 'presonives',
          resultKey: 'presonives',
          mood: 'presonives',
          right: false,
          round: 2,
        },
        { id: 'accusa', nameKey: 'accusa', resultKey: 'accusa', mood: 'accusa', right: false, round: 3 },
        { id: 'parla', nameKey: 'parla', resultKey: 'parla', mood: 'parla', right: true, round: 3 },
        { id: 'vento', nameKey: 'vento', resultKey: 'vento', mood: 'vento', right: false, round: 3 },
      ],
    },
    steps: [
      {
        goalId: 'read',
        goalParams: { round: 1 },
        actionTypes: ['read'],
        demo: [
          { type: 'read', id: 'chiodi' },
          { type: 'read', id: 'goccia' },
          { type: 'read', id: 'bacheca' },
        ],
      },
      {
        goalId: 'decided',
        goalParams: { round: 1 },
        actionTypes: ['read', 'choose'],
        demo: [{ type: 'choose', id: 'fotografa' }],
      },
      {
        goalId: 'read',
        goalParams: { round: 2 },
        actionTypes: ['read'],
        demo: [
          { type: 'read', id: 'nove' },
          { type: 'read', id: 'undicif' },
          { type: 'read', id: 'porta' },
        ],
      },
      {
        goalId: 'decided',
        goalParams: { round: 2 },
        actionTypes: ['read', 'choose'],
        demo: [{ type: 'choose', id: 'fra' }],
      },
      {
        goalId: 'decided',
        goalParams: { round: 3 },
        actionTypes: ['read', 'choose'],
        demo: [{ type: 'choose', id: 'parla' }],
      },
    ],
  },
];

const benches: Record<string, Simulation> = { lock, copy, decide };
const start = <S extends Json>(id: string) => {
  const found = ACTIVITIES.find((item) => item.id === id)!;
  return startState(benches[found.bench]!, found) as S;
};
const run = <S extends Json>(simulation: Simulation<S>, state: S, ...actions: SimAction[]): S =>
  actions.reduce((now, action) => simulation.apply(now, action).state, state);

it.each(ACTIVITIES)('la dimostrazione di $id raggiunge ogni traguardo', (activity) => {
  const simulation = benches[activity.bench]!;
  let state = start<Json>(activity.id);
  for (const step of activity.steps) {
    expect(simulation.goalIds).toContain(step.goalId);
    for (const action of step.demo) {
      expect(step.actionTypes).toContain(action.type);
      const result = simulation.apply(state, action);
      expect(result.accepted).toBe(true);
      state = result.state;
    }
    expect(simulation.check(state, step.goalId, step.goalParams).reached).toBe(true);
  }
  expect(JSON.parse(JSON.stringify(state))).toEqual(state);
});

describe('banco Serratura', () => {
  const first = start<LockState>('lock-strength');

  it('non esce da 3..15 rotelle e lo dice', () => {
    expect(lock.apply(first, { type: 'wheel', by: -3 })).toEqual({
      state: first,
      accepted: false,
      feedbackKey: 'lock.min',
    });
    const full = { ...first, wheels: 15 };
    expect(lock.apply(full, { type: 'wheel', by: 3 })).toMatchObject({ feedbackKey: 'lock.max' });
    expect(lock.apply(full, { type: 'wheel', by: -3 }).state.wheels).toBe(12);
  });

  it('rifiuta azioni e valori che non conosce', () => {
    for (const action of [
      { type: 'wheel', by: 1 },
      { type: 'symbols', id: 'emoji' },
      { type: 'pick', id: 'x' },
      { type: 'open' },
    ])
      expect(lock.apply(first, action)).toEqual({ state: first, accepted: false });
  });

  it.each<[Partial<LockState>, number]>([
    [{}, 0],
    [{ wheels: 12 }, 1],
    [{ wheels: 12, symbols: 'letters' }, 2],
    [{ wheels: 15, symbols: 'letters' }, 3],
    [{ wheels: 15, symbols: 'letters', pick: 'common', brake: true }, 0],
    [{ brake: true }, 1],
  ])('grado di %o: %i', (change, expected) => {
    expect(grade({ ...first, ...change })).toBe(expected);
  });

  it('ogni traguardo resta chiuso finché non è il momento', () => {
    expect(lock.check(first, 'tried').reached).toBe(false);
    expect(lock.check(first, 'length', { wheels: 12 }).reached).toBe(false);
    expect(lock.check(first, 'grade', { min: 3 }).reached).toBe(false);
    expect(lock.check(first, 'picked', { pick: 'common' }).reached).toBe(false);
    const strong = run(lock, { ...first, wheels: 15 }, { type: 'symbols', id: 'letters' });
    expect(lock.check(strong, 'safe').reached).toBe(false);
    const braked = run(lock, strong, { type: 'brake' });
    expect(lock.check(braked, 'safe').reached).toBe(true);
    expect(lock.check(run(lock, braked, { type: 'pick', id: 'common' }), 'safe').reached).toBe(false);
    expect(run(lock, braked, { type: 'brake' }).brake).toBe(false);
  });
});

describe('banco Copia', () => {
  const first = start<CopyState>('untouched-original');
  const block = { type: 'block' };
  const make = { type: 'copy' };
  const print = (on: string) => ({ type: 'print', on });
  const refused = (state: CopyState, action: SimAction, why: string) =>
    expect(copy.apply(state, action)).toEqual({ state, accepted: false, feedbackKey: `copy.why.${why}` });

  it('rifiuta ciò che è fuori ordine e spiega perché', () => {
    refused(first, make, 'unblocked');
    refused(first, print('copy'), 'nocopy');
    refused(first, { type: 'change' }, 'nocopy');
    refused(first, { type: 'compare' }, 'noprints');
    refused(run(copy, first, print('original')), { type: 'compare' }, 'noprints');
    const copied = run(copy, first, block, make);
    refused(copied, make, 'copied');
    refused(copied, { type: 'edit-original' }, 'original');
    expect(copy.apply(copied, print('wall')).accepted).toBe(false);
    expect(copy.apply(copied, { type: 'open' }).accepted).toBe(false);
    expect(run(copy, copied, block).blocked).toBe(false);
  });

  it('un segno cambiato si vede, e un secondo cambio lo rimette', () => {
    const matched = run(copy, first, block, make, print('original'), print('copy'), { type: 'compare' });
    expect(matched.compared).toBe('same');
    const changed = run(copy, matched, { type: 'change' });
    expect(changed).toMatchObject({ copy: 'Torno alle 6', compared: '', original: 'Torno alle 5' });
    expect(changed.prints).toEqual({ original: matched.prints.original, copy: '' });
    expect(run(copy, changed, { type: 'change' }).copy).toBe('Torno alle 5');
  });

  it('l’impronta è di 8 cifre, ripetibile e diversa per testi diversi', () => {
    expect(fingerprint('Torno alle 5')).toMatch(/^[0-9a-f]{8}$/);
    expect(fingerprint('Torno alle 5')).toBe(fingerprint('Torno alle 5'));
    expect(fingerprint('Torno alle 6')).not.toBe(fingerprint('Torno alle 5'));
  });

  it('nessun traguardo è raggiunto alla partenza', () => {
    for (const goal of copy.goalIds) expect(copy.check(first, goal).reached).toBe(false);
  });
});

describe('banco Decidi a giri', () => {
  const first = start<DecideState>('vera-holiday');
  const choose = (id: string) => ({ type: 'choose', id });
  const ids = (state: DecideState) => currentRound(state).choices.map((item) => item.id);

  it('si passa al giro dopo solo con la scelta giusta, e all’ultimo si resta', () => {
    expect(ids(first)).toEqual(['presta', 'proprio', 'foglio']);
    expect(ids(run(decide, first, choose('presta')))).toEqual(['presta', 'proprio', 'foglio']);
    const second = run(decide, first, choose('proprio'));
    expect(ids(second)).toEqual(['manda', 'chiama', 'rispondi']);
    expect(currentRound(second).readings.map((item) => item.id)).toEqual(['testo', 'numero', 'fretta']);
    const done = run(decide, second, choose('chiama'), choose('togli'));
    expect(ids(done)).toEqual(['lascia', 'togli', 'cambia']);
    // Un giro risolto resta risolto anche se poi si sceglie altro.
    expect(decide.check(done, 'decided', { round: 1 }).reached).toBe(true);
  });

  it('traguardi per giro', () => {
    expect(decide.check(first, 'decided', { round: 1 }).reached).toBe(false);
    const some = run(decide, first, { type: 'read', id: 'chi' }, { type: 'read', id: 'serve' });
    expect(decide.check(some, 'read', { round: 1 }).reached).toBe(false);
    const all = run(decide, some, { type: 'read', id: 'dentro' });
    expect(decide.check(all, 'read', { round: 1 }).reached).toBe(true);
    expect(decide.check(all, 'read', { round: 2 }).reached).toBe(false);
    expect(decide.check(all, 'read').reached).toBe(false);
  });

  it('senza giri si vede tutto, e un salvataggio senza `solved` vale ancora', () => {
    const old: DecideState = {
      ...first,
      readings: first.readings.map(({ round: _round, ...item }) => item),
      choices: first.choices.map(({ round: _round, ...item }) => item),
    };
    expect(decide.initial()).not.toHaveProperty('solved');
    const chosen = run(decide, old, choose('proprio'));
    expect(currentRound(chosen).choices).toHaveLength(9);
    expect(currentRound(chosen).readings).toHaveLength(9);
    expect(decide.check(chosen, 'decided').reached).toBe(true);
    expect(decide.check({ ...chosen, solved: undefined } as unknown as DecideState, 'decided').reached).toBe(
      true,
    );
  });
});
