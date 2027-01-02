import { describe, expect, it } from 'vitest';
import {
  accuse,
  left,
  LEVELS,
  mistake,
  probe,
  startRun,
  suspects,
  type Run,
} from '../../src/minigames/la-lampadina-colpevole/logic';

/** Prova sempre a metà di ciò che resta. */
function halve(run: Run): void {
  while (suspects(run) > 1) expect(probe(run, Math.floor((run.low + run.high) / 2))).not.toBeNull();
}

describe('la lampadina colpevole', () => {
  it('a metà si trova sempre, con almeno una prova di scorta', () => {
    for (let level = 0; level < LEVELS.length; level++)
      for (let seed = 0; seed < 300; seed++) {
        const run = startRun(level, seed);
        halve(run);
        expect(left(run)).toBeGreaterThanOrEqual(1);
        expect(run.low).toBe(run.broken);
        expect(accuse(run, run.low)).toBe(true);
      }
  });

  it('la sonda accende il tratto sano e restringe i sospetti', () => {
    const run = startRun(2, 5);
    for (let at = 0; at < run.bulbs - 1 && left(run) > 0; at += 3) {
      const informs = at >= run.low && at < run.high;
      expect(probe(run, at)).toBe(informs ? (run.broken > at ? 'lit' : 'dark') : null);
      expect(run.broken).toBeGreaterThanOrEqual(run.low);
      expect(run.broken).toBeLessThanOrEqual(run.high);
    }
  });

  it('non spende prove a vuoto', () => {
    const run = startRun(0, 1);
    expect(probe(run, run.bulbs - 1)).toBeNull();
    expect(probe(run, -1)).toBeNull();
    probe(run, 2);
    expect(probe(run, 2)).toBeNull();
    expect(left(run)).toBe(run.tests - 1);
    // Un punto già escluso, o l'ultima delle rimaste, non direbbe niente: non costa.
    const before = left(run);
    expect(probe(run, run.high)).toBeNull();
    expect(probe(run, run.low - 1)).toBeNull();
    expect(left(run)).toBe(before);
  });

  it('la rotta cambia da una partita all’altra e sta ovunque', () => {
    const seen = new Set(Array.from({ length: 200 }, (_, seed) => startRun(0, seed).broken));
    expect([...seen].sort()).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('al primo livello non si perde, nemmeno provandole una per una', () => {
    for (let seed = 0; seed < 300; seed++) {
      const run = startRun(0, seed);
      for (let at = run.bulbs - 2; at >= 0; at--) probe(run, at);
      expect(suspects(run)).toBe(1);
      expect(run.low).toBe(run.broken);
    }
  });

  it('dice perché si è sbagliato', () => {
    const wrong = (run: Run) => (run.broken + 1) % run.bulbs;
    const run = startRun(5, 3);
    for (let at = 0; at < 5; at++) probe(run, at);
    accuse(run, wrong(run));
    expect(mistake(run)).toEqual({ kind: 'one-by-one', n: 5 });

    const hasty = startRun(5, 3);
    probe(hasty, 19);
    accuse(hasty, wrong(hasty));
    expect(mistake(hasty)).toEqual({ kind: 'early', n: suspects(hasty) });

    const sure = startRun(2, 9);
    halve(sure);
    accuse(sure, wrong(sure));
    expect(mistake(sure)).toEqual({ kind: 'sure', n: sure.broken + 1 });
  });
});
