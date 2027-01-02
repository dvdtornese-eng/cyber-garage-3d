import { describe, expect, it } from 'vitest';
import type { SimAction } from '../../src/contracts';
import locks, { type LockState } from '../../src/simulation/locks';

const start = (): LockState => ({
  ...locks.initial(),
  keys: [
    { id: 'k1', holders: ['ada', 'leo'], doors: ['lab'] },
    { id: 'k2', holders: [], doors: [] },
  ],
  log: [
    { id: 'a', who: 'ada', at: 10, door: 'lab', key: 'k1', ok: true },
    { id: 'b', who: 'leo', at: 3, door: 'lab', key: 'k1', ok: true },
    { id: 'c', who: 'ugo', at: 15, door: 'lab', key: '', ok: false },
  ],
});

const run = (actions: SimAction[], state = start()) =>
  actions.reduce((current, action) => locks.apply(current, action).state, state);

const solution: SimAction[] = [
  { type: 'setLock', digits: 4, tries: 3 },
  { type: 'guess', digits: '0000' },
  { type: 'hand', key: 'k1', to: 'ada', door: 'lab' },
  { type: 'hand', key: 'k2', to: 'leo', door: 'shed' },
  { type: 'mark', entry: 'a', as: 'none' },
  { type: 'mark', entry: 'b', as: 'hour' },
  { type: 'mark', entry: 'c', as: 'key' },
];

describe('locks', () => {
  it('parte da una serratura corta e vuota, senza obiettivi raggiunti', () => {
    const state = locks.initial();
    expect(state).toMatchObject({ code: [4], tries: 3, used: 0, open: false, keys: [], log: [] });
    for (const goal of locks.goalIds) expect(locks.check(state, goal).reached).toBe(false);
  });

  it('rifiuta le azioni non valide senza cambiare lo stato', () => {
    const state = start();
    const invalid: SimAction[] = [
      { type: 'boh' },
      { type: 'setLock' },
      { type: 'setLock', digits: 0 },
      { type: 'setLock', digits: 7 },
      { type: 'setLock', digits: 2.5 },
      { type: 'setLock', tries: 0 },
      { type: 'guess', digits: '12' },
      { type: 'guess', digits: 'x' },
      { type: 'hand', key: 'k9', to: 'ada', door: 'lab' },
      { type: 'hand', key: 'k1', to: '', door: 'lab' },
      { type: 'mark', entry: 'z', as: 'none' },
      { type: 'mark', entry: 'a', as: 'boh' },
    ];
    for (const action of invalid) {
      const result = locks.apply(state, action);
      expect(result).toMatchObject({ accepted: false, feedbackKey: 'locks.invalid' });
      expect(result.state).toBe(state);
    }
  });

  it('apre con il codice giusto e si blocca finiti i tentativi', () => {
    expect(locks.apply(start(), { type: 'guess', digits: '4' })).toMatchObject({
      feedbackKey: 'locks.open',
      state: { open: true, used: 1 },
    });
    const blocked = run(Array<SimAction>(3).fill({ type: 'guess', digits: '0' }));
    expect(locks.apply(blocked, { type: 'guess', digits: '4' })).toMatchObject({
      accepted: false,
      feedbackKey: 'locks.blocked',
    });
    expect(run([{ type: 'setLock', digits: 2 }], blocked)).toMatchObject({ used: 0, code: [4, 7] });
  });

  it('spiega gentilmente i segni sbagliati', () => {
    const key = (entry: string, as: string) => locks.apply(start(), { type: 'mark', entry, as }).feedbackKey;
    expect(key('a', 'hour')).toBe('locks.not-suspicious');
    expect(key('b', 'none')).toBe('locks.suspicious');
    expect(key('b', 'key')).toBe('locks.wrong-reason');
  });

  it('strong usa minDigits e maxTries', () => {
    const state = run([{ type: 'setLock', digits: 4, tries: 10 }]);
    expect(locks.check(state, 'strong').reached).toBe(true);
    expect(locks.check(state, 'strong', { minDigits: 6 }).feedbackKeys).toEqual(['locks.short']);
    expect(locks.check(state, 'strong', { maxTries: 3 }).feedbackKeys).toEqual(['locks.many-tries']);
    expect(locks.check(run([{ type: 'setLock', digits: 3 }]), 'strong').reached).toBe(false);
  });

  it('raggiunge tutti gli obiettivi, e non prima di aver finito', () => {
    const done = run(solution);
    for (const goal of locks.goalIds) expect(locks.check(done, goal).reached).toBe(true);
    const half = run(solution.slice(0, -1).filter((a) => a.key !== 'k1'));
    expect(locks.check(half, 'keyed').feedbackKeys).toEqual(['locks.keys-more']);
    expect(locks.check(half, 'explained').feedbackKeys).toEqual(['locks.log-more']);
  });

  it('non modifica lo stato ricevuto ed è deterministica', () => {
    let state = start();
    for (const action of solution) {
      const before = structuredClone(state);
      const next = locks.apply(state, action).state;
      expect(state).toEqual(before);
      state = next;
    }
    expect(run(solution)).toEqual(state);
  });
});
