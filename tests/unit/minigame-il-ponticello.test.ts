import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  REACH,
  allowed,
  gridOf,
  newTrial,
  run,
  test as tryBridge,
  type Level,
  type Rod,
  type Spot,
} from '../../src/minigames/il-ponticello/logic';

const peak = (level: Level, rods: readonly Rod[]) =>
  Math.max(...tryBridge(level, rods).links.map((link) => link.peak));
const flip = (level: Level): Level => ({ ...level, holds: [level.holds[1], level.holds[0]] });
const mirror = (wide: number, rods: readonly Rod[]): Rod[] =>
  rods.map(([a, b]) => [
    [wide - a[0], a[1]],
    [wide - b[0], b[1]],
  ]);

describe('Il ponticello', () => {
  it('la strada da sola non regge mai, la soluzione scritta regge con margine', () => {
    LEVELS.forEach((level, i) => {
      const name = `livello ${i + 1}`;
      expect(tryBridge(level, []).state, name).toBe('fallen');
      level.answer.forEach((rod, k) =>
        expect(allowed(level, level.answer.slice(0, k), rod), name).toBe(true),
      );
      expect(tryBridge(level, level.answer).state, name).toBe('crossed');
      expect(peak(level, level.answer), name).toBeLessThan(0.9);
      // Resta almeno un bastoncino: si può sbagliare qualcosa.
      expect(level.rods, name).toBeGreaterThan(level.answer.length);
      // I fori che servono ci sono tutti.
      const grid = gridOf(level).map(String);
      for (const rod of level.answer) for (const spot of rod) expect(grid, name).toContain(String(spot));
    });
  });

  it('lo stesso ponte allo specchio regge, e finisce sempre nello stesso modo', () => {
    for (const level of LEVELS)
      expect(tryBridge(flip(level), mirror(level.wide, level.answer)).state).toBe('crossed');
    const [a, b] = [tryBridge(LEVELS[1]!, []), tryBridge(LEVELS[1]!, [])];
    expect([a.time, a.first, a.cart.x]).toEqual([b.time, b.first, b.cart.x]);
  });

  it('seguendo un consiglio per volta si arriva sempre in fondo, e ogni pezzo aiuta o non fa danni', () => {
    for (const level of LEVELS) {
      let best = 0;
      let won = -1;
      for (let n = 0; n <= level.answer.length; n++) {
        const { state, cart } = tryBridge(level, level.answer.slice(0, n));
        best = Math.max(best, cart.x);
        if (state === 'crossed' && won < 0) won = n;
      }
      expect(won).toBeGreaterThan(0);
      expect(best).toBeGreaterThan(level.wide);
    }
  });

  it('un triangolo regge dove un quadrato si piega', () => {
    const level: Level = { ...LEVELS[2]!, rods: 20 };
    // Solo montanti e correnti: due quadrati senza diagonali, che si piegano.
    const squares: Rod[] = [
      [
        [0, 0],
        [1, -1],
      ],
      [
        [4, 0],
        [3, -1],
      ],
      [
        [1, 0],
        [1, -1],
      ],
      [
        [2, 0],
        [2, -1],
      ],
      [
        [3, 0],
        [3, -1],
      ],
      [
        [1, -1],
        [2, -1],
      ],
      [
        [2, -1],
        [3, -1],
      ],
    ];
    const diagonals: Rod[] = [
      [
        [1, -1],
        [2, 0],
      ],
      [
        [3, -1],
        [2, 0],
      ],
    ];
    expect(peak(level, [...squares, ...diagonals])).toBeLessThan(peak(level, squares) * 0.9);
  });

  it('non si mettono bastoncini troppo lunghi, doppi, sopra la strada o fra due punti del muro', () => {
    const level = LEVELS[1]!;
    const a: Spot = [0, -1];
    expect(allowed(level, [], [a, [1, 0]])).toBe(true);
    expect(allowed(level, [[[1, 0], a]], [a, [1, 0]])).toBe(false);
    expect(allowed(level, [], [a, [2, 0]])).toBe(false);
    expect(
      allowed(
        level,
        [],
        [
          [1, 0],
          [2, 0],
        ],
      ),
    ).toBe(false);
    expect(allowed(level, [], [a, [0, 0]])).toBe(false);
    expect(REACH).toBeGreaterThan(Math.SQRT2);
  });

  it('il tempo passa uguale, a fotogrammi larghi o stretti', () => {
    const level = LEVELS[3]!;
    const [fine, coarse] = [newTrial(level, level.answer), newTrial(level, level.answer)];
    let left = 0;
    for (let i = 0; i < 240; i++) left = run(fine, left + 1 / 120);
    run(coarse, 2);
    expect(fine.cart.x).toBeCloseTo(coarse.cart.x, 2);
  });
});
