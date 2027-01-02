import { describe, expect, it } from 'vitest';
import {
  CELLS,
  INSIDE,
  LEVELS,
  average,
  crateOf,
  markOf,
  missBy,
  rowPlace,
} from '../../src/minigames/quanti-sono/logic';
import { seeded } from '../../src/minigames/shell/random';

const SEEDS = Array.from({ length: 120 }, (_, i) => i + 1);

describe('Quanti sono?', () => {
  it('riempie ogni cassa con il numero promesso, dentro le pareti e senza pezzi uno sull’altro', () => {
    for (const level of LEVELS)
      for (const seed of SEEDS) {
        const { count, pieces } = crateOf(level, seeded(seed));
        expect(count).toBeGreaterThanOrEqual(level.from);
        expect(count).toBeLessThanOrEqual(level.to);
        expect(level.top).toBeGreaterThan(level.to * 1.3);
        expect(pieces.filter((one) => one.counts)).toHaveLength(count);
        for (const [i, one] of pieces.entries()) {
          expect(Math.abs(one.x)).toBeLessThan(INSIDE.wide / 2 - 0.04);
          expect(Math.abs(one.z)).toBeLessThan(INSIDE.deep / 2 - 0.04);
          for (const other of pieces.slice(i + 1))
            expect(Math.hypot(one.x - other.x, one.z - other.z)).toBeGreaterThan(0.06);
        }
      }
  });

  it('nel livello delle caselle, contarne una e moltiplicare porta a meno del 30% di sbaglio', () => {
    const level = LEVELS.find((one) => one.cells)!;
    const many = CELLS.across * CELLS.down;
    for (const seed of SEEDS) {
      const { count, pieces } = crateOf(level, seeded(seed));
      const cell = pieces.filter((one) => one.x < -INSIDE.wide / 4 && one.z < 0).length;
      expect(missBy(count, cell * many)).toBeLessThanOrEqual(level.limit);
    }
  });

  it('chi sbaglia come sbagliano tutti, di un quinto, passa ogni livello', () => {
    for (const level of LEVELS)
      for (const seed of SEEDS) {
        const random = seeded(seed);
        const misses = Array.from({ length: level.crates }, () => {
          const { count } = crateOf(level, random);
          return missBy(count, Math.round(count * 0.8));
        });
        expect(average(misses)).toBeLessThanOrEqual(level.limit);
      }
  });

  it('mette in fila per dieci dentro la cassa, e le lampade dicono quanto si è sbagliato', () => {
    for (let i = 0; i < 60; i++) {
      const { x, z } = rowPlace(i, 60);
      expect(Math.abs(x)).toBeLessThan(INSIDE.wide / 2 - 0.05);
      expect(Math.abs(z)).toBeLessThan(INSIDE.deep / 2 - 0.05);
    }
    expect([missBy(20, 21), missBy(20, 15), missBy(20, 9)].map(markOf)).toEqual(['good', 'near', 'far']);
  });
});
