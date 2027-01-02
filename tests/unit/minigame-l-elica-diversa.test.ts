import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  found,
  learn,
  puzzleOf,
  startDoubts,
  weigh,
  type Doubt,
  type Level,
  type Puzzle,
} from '../../src/minigames/l-elica-diversa/logic';
import { seeded } from '../../src/minigames/shell/random';

const every = (level: Level): Puzzle[] =>
  Array.from({ length: level.many }, (_, odd) => odd).flatMap((odd): Puzzle[] =>
    level.lighter
      ? [{ odd, sign: -1 }]
      : [
          { odd, sign: -1 },
          { odd, sign: 1 },
        ],
  );

/** Quanti casi restano in piedi: chi può essere sia leggera sia pesante ne vale due. */
const cases = (doubts: readonly Doubt[]) => doubts.reduce<number>((sum, one) => sum + Math.abs(one), 0);

/** Sceglie i due piatti che, nel caso peggiore, lasciano meno dubbi. */
function wise(doubts: readonly Doubt[]): [number[], number[]] {
  const kinds = [2, -1, 1, 0].map((kind) => doubts.flatMap((one, i) => (one === kind ? [i] : [])));
  let best: [number[], number[]] = [[0], [1]];
  let least = Infinity;
  const counts = (most: number) => Array.from({ length: Math.min(most, 6) + 1 }, (_, n) => n);
  for (const a of counts(kinds[0]!.length))
    for (const b of counts(kinds[0]!.length - a))
      for (const c of counts(kinds[1]!.length))
        for (const d of counts(kinds[1]!.length - c))
          for (const e of counts(kinds[2]!.length))
            for (const f of counts(kinds[2]!.length - e)) {
              const gap = a + c + e - (b + d + f);
              const size = Math.max(a + c + e, b + d + f);
              if (!size || size > 6 || Math.abs(gap) > kinds[3]!.length) continue;
              const left = [...kinds[0]!.slice(0, a), ...kinds[1]!.slice(0, c), ...kinds[2]!.slice(0, e)];
              const right = [
                ...kinds[0]!.slice(a, a + b),
                ...kinds[1]!.slice(c, c + d),
                ...kinds[2]!.slice(e, e + f),
              ];
              (gap < 0 ? left : right).push(...kinds[3]!.slice(0, Math.abs(gap)));
              const worst = Math.max(
                ...([-1, 0, 1] as const).map((fell) => cases(learn(doubts, left, right, fell))),
              );
              if (worst >= least) continue;
              least = worst;
              best = [left, right];
            }
  return best;
}

/** Chi gioca senza pensarci troppo: confronta fra loro, metà e metà, le eliche con lo stesso segno. */
function halves(doubts: readonly Doubt[]): [number[], number[]] {
  const groups = ([2, -1, 1] as const).map((kind) => doubts.flatMap((one, i) => (one === kind ? [i] : [])));
  const open = groups.sort((a, b) => b.length - a.length)[0]!;
  const safe = doubts.flatMap((one, i) => (one ? [] : [i]));
  // Ne resta una per segno, o due di cui non si sa niente: una si confronta con una sicura.
  if (safe.length && (open.length === 1 || (open.length === 2 && doubts[open[0]!] === 2)))
    return [[open[0]!], [safe[0]!]];
  const size = Math.max(1, Math.floor(open.length / 2) - (open.length === 12 && doubts[0] === 2 ? 2 : 0));
  return [open.slice(0, size), open.slice(size, size * 2)];
}

function play(level: Level, puzzle: Puzzle, how: typeof wise): number {
  let doubts = startDoubts(level);
  for (let n = 1; n < 12; n++) {
    const [left, right] = how(doubts);
    doubts = learn(doubts, left, right, weigh(puzzle, left, right));
    expect(doubts[puzzle.odd]).not.toBe(0);
    if (found(doubts) >= 0) {
      expect(found(doubts)).toBe(puzzle.odd);
      return n;
    }
  }
  return 99;
}

describe('L’elica diversa', () => {
  it('a chi divide bene bastano le pesate promesse, qualunque sia l’elica', () => {
    for (const level of LEVELS) {
      const worst = Math.max(...every(level).map((puzzle) => play(level, puzzle, wise)));
      expect(worst).toBe(level.best);
      expect(level.limit).toBeGreaterThan(level.best);
    }
  });

  it('anche chi divide a metà ogni volta ci arriva in tempo', () => {
    for (const level of LEVELS)
      for (const puzzle of every(level)) expect(play(level, puzzle, halves)).toBeLessThanOrEqual(level.limit);
  });

  it('scende dalla parte più pesante, e ogni partita ne ha una sola diversa', () => {
    expect(weigh({ odd: 1, sign: -1 }, [0], [1])).toBe(-1);
    expect(weigh({ odd: 1, sign: 1 }, [0], [1])).toBe(1);
    expect(weigh({ odd: 2, sign: 1 }, [0], [1])).toBe(0);
    for (const level of LEVELS)
      for (let seed = 1; seed < 60; seed++) {
        const puzzle = puzzleOf(level, seeded(seed));
        expect(puzzle.odd).toBeLessThan(level.many);
        if (level.lighter) expect(puzzle.sign).toBe(-1);
      }
  });
});
