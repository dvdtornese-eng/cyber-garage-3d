import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  MOST,
  heightAt,
  likeness,
  matched,
  puzzleOf,
  worst,
} from '../../src/minigames/somma-le-onde/logic';
import { seeded } from '../../src/minigames/shell/random';

const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);

describe('Somma le onde', () => {
  it('ha sempre una risposta dentro la corsa dei cursori, e non è mai quella di partenza', () => {
    for (const level of LEVELS)
      for (const seed of SEEDS) {
        const puzzle = puzzleOf(level, seeded(seed));
        expect(puzzle.answer.every((n) => Number.isInteger(n) && Math.abs(n) <= MOST)).toBe(true);
        expect(puzzle.answer.filter(Boolean)).toHaveLength(level.used);
        expect(matched(puzzle, puzzle.answer)).toBe(true);
        expect(likeness(puzzle, puzzle.answer)).toBe(100);
        expect(
          matched(
            puzzle,
            puzzle.waves.map(() => 0),
          ),
        ).toBe(false);
      }
  });

  it('seguendo la spia, un cursore alla volta, si arriva in fondo senza mai allontanarsi', () => {
    for (const level of LEVELS)
      for (const seed of SEEDS.slice(0, 40)) {
        const puzzle = puzzleOf(level, seeded(seed));
        const sliders = puzzle.waves.map(() => 0);
        let before = likeness(puzzle, sliders);
        for (let i = 0; i < level.used; i++) {
          const next = worst(puzzle, sliders);
          sliders[next] = puzzle.answer[next]!;
          const now = likeness(puzzle, sliders);
          expect(now).toBeGreaterThanOrEqual(before);
          before = now;
        }
        expect(matched(puzzle, sliders)).toBe(true);
      }
  });

  it('nei livelli del rumore la somma giusta è una riga piatta', () => {
    for (const level of LEVELS.filter((one) => one.kind === 'hush')) {
      const puzzle = puzzleOf(level, seeded(7));
      const sum = puzzle.answer.map((n, i) => n + puzzle.noise[i]!);
      for (let x = 0; x <= 1; x += 0.1) expect(heightAt(puzzle.waves, sum, x)).toBeCloseTo(0);
    }
  });

  it('dal terzo livello c’è un’onda da capovolgere', () => {
    for (const level of LEVELS.filter((one) => one.flipped))
      for (const seed of SEEDS) expect(puzzleOf(level, seeded(seed)).answer.some((n) => n < 0)).toBe(true);
  });
});
