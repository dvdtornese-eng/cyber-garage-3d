import { describe, expect, it } from 'vitest';
import {
  END,
  LEVELS,
  TRIES,
  along,
  bend,
  crate,
  createGame,
  createPuzzle,
  launch,
  outOfTries,
  run,
  solutions,
  solves,
  toggle,
} from '../../src/minigames/lo-scambio/logic';

const SEEDS = 600;

describe('Lo scambio', () => {
  it('ogni livello aggiunge una cosa sola', () => {
    expect(LEVELS.map((l) => [l.switches.length, l.crates.length, l.packages, Number(l.fixed)])).toEqual([
      [1, 2, 3, 0],
      [2, 3, 4, 0],
      [3, 3, 5, 0],
      [4, 4, 6, 0],
      [5, 4, 7, 0],
      [5, 4, 8, 1],
    ]);
  });

  it('lo scambio a bascula cambia lato dopo ogni pacco; quello rosso no', () => {
    const one = LEVELS[0]!;
    expect(run(one, [0], -1, 3).map((r) => r.crate)).toEqual([0, 1, 0]);
    expect(run(one, [1], -1, 3).map((r) => r.crate)).toEqual([1, 0, 1]);
    expect(run(one, [1], 0, 3).map((r) => r.crate)).toEqual([1, 1, 1]);
  });

  it('ogni quadro ha una soluzione e non è già risolto', () => {
    LEVELS.forEach((rules, level) => {
      for (let seed = 1; seed <= SEEDS; seed++) {
        const puzzle = createPuzzle(level, seed);
        const where = `livello ${level + 1}, seme ${seed}`;
        const good = solutions(puzzle);
        expect(good.length, where).toBeGreaterThan(0);
        expect(solves(puzzle, puzzle.start), where).toBe(false);
        expect(puzzle.queue, where).toHaveLength(rules.packages);
        expect(new Set(puzzle.queue).size, where).toBeGreaterThanOrEqual(Math.min(3, rules.crates.length));
        expect(puzzle.fixed >= 0, where).toBe(rules.fixed);
        const routes = run(rules, good[0]!, puzzle.fixed, rules.packages);
        rules.switches.forEach((_, i) =>
          expect(routes.filter((route) => route.at.includes(i)).length, where).toBeGreaterThanOrEqual(
            i === puzzle.fixed ? 2 : 1,
          ),
        );
      }
    });
  });

  it('lo stesso seme dà lo stesso quadro', () => {
    expect(createPuzzle(5, 91)).toEqual(createPuzzle(5, 91));
  });

  it('si vince mettendo le leve come nella soluzione', () => {
    LEVELS.forEach((_, level) => {
      const game = createGame(level, 7, false);
      const answer = solutions(game.puzzle)[0]!;
      answer.forEach((way, i) => way !== game.positions[i] && toggle(game, i));
      expect(launch(game).map((route) => route.crate)).toEqual(game.puzzle.queue);
      expect(game.tries).toBe(1);
    });
  });

  it('il primo livello e «Senza fretta» non finiscono mai; gli altri dopo tre avvii', () => {
    const first = createGame(0, 1, false);
    const calm = createGame(4, 1, true);
    const other = createGame(4, 1, false);
    for (let i = 0; i < TRIES; i++) {
      expect(outOfTries(other)).toBe(false);
      for (const game of [first, calm, other]) launch(game);
    }
    expect([outOfTries(first), outOfTries(calm), outOfTries(other)]).toEqual([false, false, true]);
  });

  it('i nastri portano alla cassa e non si incrociano', () => {
    for (const rules of LEVELS) {
      const belts = rules.switches.flatMap((from, i) =>
        from.out.map((to) => {
          const next = to >= 0 ? rules.switches[to]! : null;
          return { i, to, from, x: next ? next.x : END, z: next ? next.z : rules.crates[-1 - to]! };
        }),
      );
      for (const a of belts) {
        // Si va sempre avanti.
        expect(a.x - a.from.x).toBeGreaterThan(0.8);
        for (const b of belts) {
          if (a === b || a.i === b.i || a.to === b.to) continue;
          const start = Math.max(a.from.x, b.from.x);
          const end = Math.min(a.x, b.x);
          let side = 0;
          for (let x = start; x <= end; x += 0.05) {
            const gap = bend(a.from.x, a.from.z, a.x, a.z, x) - bend(b.from.x, b.from.z, b.x, b.z, x);
            if (Math.abs(gap) < 0.05) continue;
            expect(side * Math.sign(gap)).toBeGreaterThanOrEqual(0);
            side = Math.sign(gap);
          }
        }
      }
    }
    const route = run(LEVELS[1]!, [1, 0], -1, 1)[0]!;
    expect(route.crate).toBe(-1 - crate(1));
    expect(along(LEVELS[1]!, route, END)).toBeCloseTo(LEVELS[1]!.crates[1]!);
  });
});
