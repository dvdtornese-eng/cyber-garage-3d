import { describe, expect, it } from 'vitest';
import {
  clean,
  fewest,
  generate,
  LEVELS,
  nextFlip,
  nextMirror,
  solved,
  startRun,
  trace,
  turn,
  type Mirror,
  type Puzzle,
} from '../../src/minigames/il-labirinto-di-luce/logic';

/** Tutte le disposizioni degli specchi che accendono il nodo. */
function answers(puzzle: Puzzle): Mirror[][] {
  const n = puzzle.mirrors.length;
  const good: Mirror[][] = [];
  for (let bits = 0; bits < 1 << n; bits++) {
    const turned = Array.from({ length: n }, (_, i): Mirror => (bits & (1 << i) ? '/' : '\\'));
    if (solved(puzzle, turned)) good.push(turned);
  }
  return good;
}

describe('il labirinto di luce', () => {
  it('seguendo il suggerimento della prova si arriva sempre al nodo', () => {
    for (let level = 0; level < LEVELS.length; level++) {
      for (let seed = 0; seed < 10; seed++) {
        const run = startRun(level, seed);
        for (let i = 0; i < run.turned.length && !run.done; i++) turn(run, nextFlip(run));
        expect(run.done).toBe(true);
      }
    }
  });

  it('ogni livello ha le misure giuste, si può risolvere e non parte risolto', () => {
    LEVELS.forEach((spec, level) => {
      for (let seed = 0; seed < 40; seed++) {
        const puzzle = generate(level, seed);
        expect(puzzle.mirrors).toHaveLength(spec.mirrors);
        expect(puzzle.walls).toHaveLength(spec.walls);
        const cells = [...puzzle.mirrors, ...puzzle.walls].map(([r, c]) => `${r},${c}`);
        expect(new Set(cells).size).toBe(cells.length);
        expect(solved(puzzle, puzzle.start)).toBe(false);
        const good = answers(puzzle);
        expect(good.length).toBeGreaterThan(0);
        // La strada più corta fa i rimbalzi promessi.
        const bounces = Math.max(...good.map((turned) => trace(puzzle, turned).hit.length));
        expect(bounces).toBeGreaterThanOrEqual(spec.bounces);
      }
    });
  });

  it('servono sempre abbastanza tocchi, contando ogni strada', () => {
    LEVELS.forEach((spec, level) => {
      for (let seed = 0; seed < 150; seed++) {
        const puzzle = generate(level, seed);
        const taps = Math.min(
          ...answers(puzzle).map((turned) => turned.filter((m, i) => m !== puzzle.start[i]).length),
        );
        expect(taps).toBe(fewest(puzzle));
        expect(taps).toBeGreaterThanOrEqual(spec.taps);
      }
    });
  });

  it('il raggio entra da sinistra e rimbalza con lo stesso angolo', () => {
    const puzzle: Puzzle = {
      rows: 3,
      cols: 3,
      entry: 1,
      target: [-1, 1],
      mirrors: [[1, 1]],
      walls: [],
      start: ['\\'],
    };
    expect(trace(puzzle, ['/']).end).toEqual([-1, 1]);
    expect(trace(puzzle, ['\\']).end).toEqual([3, 1]);
    expect(trace({ ...puzzle, walls: [[1, 2]], mirrors: [] }, []).end).toEqual([1, 2]);
  });

  it('girare uno specchio due volte si nota', () => {
    const run = startRun(0, 4);
    expect(clean(run)).toBe(true);
    turn(run, 0);
    if (!run.done) turn(run, 0);
    expect(clean(run)).toBe(run.done);
  });

  it('quando il nodo è acceso non si gira più niente', () => {
    const run = startRun(1, 7);
    const good = answers(run.puzzle)[0]!;
    good.forEach((mirror, i) => {
      if (!run.done && run.turned[i] !== mirror) turn(run, i);
    });
    expect(run.done).toBe(true);
    expect(turn(run, 0)).toBe(false);
  });

  it('con le frecce si raggiungono tutti gli specchi', () => {
    for (let level = 0; level < LEVELS.length; level++) {
      const puzzle = generate(level, 11);
      const reached = new Set([0]);
      for (const from of reached)
        for (const [dr, dc] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const)
          reached.add(nextMirror(puzzle, from, dr, dc));
      expect(reached.size).toBe(puzzle.mirrors.length);
    }
  });
});
