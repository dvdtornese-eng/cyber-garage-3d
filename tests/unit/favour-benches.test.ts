import { describe, expect, it } from 'vitest';
import { content } from '../../src/content';
import { checkDemos } from '../../src/content/validate';
import { startState } from '../../src/contracts';
import decide, { type DecideState } from '../../src/simulation/decide';
import sort, { type SortState } from '../../src/simulation/sort';

const activity = (id: string) => content.activities.get(id)!;

describe('banco Smista', () => {
  const start = startState(sort, activity('led-drawer')) as SortState;

  it('non fa entrare un pezzo nello scomparto sbagliato e spiega perché', () => {
    const wrong = sort.apply(start, { type: 'put', item: 'a', bin: 'green' });
    expect(wrong).toMatchObject({ accepted: false, feedbackKey: 'leddrawer.why', state: start });
    expect(sort.apply(start, { type: 'put', item: 'a', bin: 'red' }).state.placed).toEqual({ a: 'red' });
  });

  it('chiede anche il verso: un pezzo girato due volte torna com’era', () => {
    expect(sort.check(start, 'upright').reached).toBe(false);
    const turn = (state: SortState, item: string) => sort.apply(state, { type: 'turn', item }).state;
    expect(sort.check(turn(turn(start, 'b'), 'e'), 'upright').reached).toBe(true);
    expect(sort.check(turn(turn(turn(start, 'b'), 'b'), 'e'), 'upright').reached).toBe(false);
  });
});

describe('banco Decidi', () => {
  const start = startState(decide, activity('basil-water')) as DecideState;

  it('una scelta sbagliata si vede e si può cambiare', () => {
    const bucket = decide.apply(start, { type: 'choose', id: 'bucket' }).state;
    expect(bucket.mood).toBe('flooded');
    expect(decide.check(bucket, 'decided').reached).toBe(false);
    const glass = decide.apply(bucket, { type: 'choose', id: 'glass' }).state;
    expect(decide.check(glass, 'decided').reached).toBe(true);
  });
});

it('le dimostrazioni dei due favori arrivano in fondo', () => {
  expect(checkDemos(activity('led-drawer'), sort)).toEqual([]);
  expect(checkDemos(activity('basil-water'), decide)).toEqual([]);
});
