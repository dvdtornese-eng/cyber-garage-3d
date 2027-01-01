import { describe, expect, it } from 'vitest';
import { afterPlay, newProgress, reached } from '../../src/minigames/shell/progress';

describe('guscio dei minigiochi', () => {
  it('un livello si sblocca solo vincendo', () => {
    const lost = afterPlay(newProgress(), 0, { won: false, score: 9 }, 'high');
    expect(lost).toMatchObject({ level: 0, best: {}, times: 1 });
    const won = afterPlay(lost, 0, { won: true, score: 3 }, 'high');
    expect(won).toMatchObject({ level: 1, best: { 0: 3 }, times: 2 });
    expect(reached(won)).toBe(1);
    expect(reached({ ...won, level: 6 })).toBe(5);
  });

  it('il record è per livello, migliora e non peggiora; 0 non è un record', () => {
    let progress = afterPlay(newProgress(), 0, { won: true, score: 7 }, 'low');
    progress = afterPlay(progress, 0, { won: true, score: 9 }, 'low');
    progress = afterPlay(progress, 0, { won: true, score: 0 }, 'low');
    progress = afterPlay(progress, 1, { won: true, score: 12 }, 'low');
    expect(progress.best).toEqual({ 0: 7, 1: 12 });
    expect(afterPlay(progress, 0, { won: true, score: 5 }, 'low').best[0]).toBe(5);
  });
});
