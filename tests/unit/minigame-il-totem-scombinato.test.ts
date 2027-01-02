import { describe, expect, it } from 'vitest';
import {
  canSlide,
  gapOf,
  LEVELS,
  misplaced,
  neighbours,
  pushed,
  slide,
  solve,
  solved,
  startRun,
  state,
  type Run,
} from '../../src/minigames/il-totem-scombinato/logic';
import { seeded } from '../../src/minigames/shell/random';

const SEEDS = Array.from({ length: 150 }, (_, i) => i * 977 + 1);

/**
 * Chi gioca senza un piano: guarda poche mosse avanti, cerca di avvicinare i tasselli a casa, evita di tornare
 * dove è già stato e ogni tanto sbaglia.
 */
function casual(run: Run, seed: number): void {
  const random = seeded(seed * 31 + 7);
  const far = (cells: readonly number[]) =>
    cells.reduce(
      (sum, tile, at) =>
        tile === cells.length - 1
          ? sum
          : sum +
            Math.abs((tile % run.cols) - (at % run.cols)) +
            Math.abs(Math.floor(tile / run.cols) - Math.floor(at / run.cols)),
      0,
    );
  const seen = new Map<string, number>();
  const look = (cells: number[], depth: number, from: number): number => {
    const here = far(cells);
    if (depth === 0 || here === 0) return here;
    const gap = gapOf(cells);
    let best = Infinity;
    for (const at of neighbours(gap, run.cols, run.rows)) {
      if (at === run.bolt || at === from) continue;
      const next = [...cells];
      [next[gap], next[at]] = [next[at]!, next[gap]!];
      best = Math.min(best, look(next, depth - 1, gap));
    }
    return Math.min(best, here + 0.5);
  };
  while (state(run) === 'on') {
    const gap = gapOf(run.cells);
    let chosen = -1;
    let best = Infinity;
    for (const at of neighbours(gap, run.cols, run.rows)) {
      if (!canSlide(run, at)) continue;
      const next = [...run.cells];
      [next[gap], next[at]] = [next[at]!, next[gap]!];
      const score = look(next, 5, gap) + (seen.get(next.join()) ?? 0) * 3 + random() * 0.9;
      if (score < best) {
        best = score;
        chosen = at;
      }
    }
    slide(run, chosen);
    seen.set(run.cells.join(), (seen.get(run.cells.join()) ?? 0) + 1);
  }
}

describe('Il totem scombinato', () => {
  it('ha sei livelli, e ognuno aggiunge una cosa sola', () => {
    expect(LEVELS).toHaveLength(6);
    for (let i = 2; i < LEVELS.length; i++) {
      const before = LEVELS[i - 1]!;
      const now = LEVELS[i]!;
      const news = [
        now.bolted !== before.bolted,
        Number.isFinite(now.budget) !== Number.isFinite(before.budget),
        now.rows !== before.rows,
        now.numbers !== before.numbers,
      ].filter(Boolean);
      expect(news, `livello ${i + 1}`).toHaveLength(1);
    }
    // Il secondo cambia solo quanto è mescolata.
    expect(LEVELS[1]!.min).toBeGreaterThan(LEVELS[0]!.max);
  });

  it.each(LEVELS.map((rules, level) => [level + 1, rules] as const))(
    'livello %i: il risolutore la rimette a posto nelle mosse dette',
    (number, rules) => {
      for (const seed of SEEDS) {
        const run = startRun(number - 1, seed, false);
        expect([...run.cells].sort((a, b) => a - b)).toEqual(run.cells.map((_, at) => at));
        expect(run.bolt >= 0).toBe(rules.bolted);
        if (run.bolt >= 0) expect(run.cells[run.bolt]).toBe(run.bolt);
        const way = solve(run.cells, run.cols, run.rows, run.bolt)!;
        expect(way.length).toBeGreaterThanOrEqual(rules.min);
        expect(way.length).toBeLessThanOrEqual(rules.max);
        expect(way.length).toBeLessThan(run.budget);
        for (const at of way) expect(slide(run, at)).toBe(true);
        expect(state(run)).toBe('won');
      }
    },
  );

  it('lo stesso seme dà la stessa mappa', () => {
    for (let level = 0; level < LEVELS.length; level++)
      expect(startRun(level, 42, false)).toEqual(startRun(level, 42, false));
  });

  it('si muove solo un tassello accanto al buco, e mai quello avvitato', () => {
    const run = startRun(4, 3, false);
    const gap = gapOf(run.cells);
    const beside = neighbours(gap, run.cols, run.rows);
    for (let at = 0; at < run.cells.length; at++)
      expect(canSlide(run, at)).toBe(beside.includes(at) && at !== run.bolt);
    const before = [...run.cells];
    expect(slide(run, gap)).toBe(false);
    expect(slide(run, run.bolt)).toBe(false);
    expect(run.cells).toEqual(before);
    expect(run.moves).toBe(0);
  });

  it('le frecce spingono il tassello verso il buco', () => {
    const run = startRun(0, 1, false);
    run.cells = [0, 1, 2, 3, 8, 5, 6, 7, 4];
    expect([pushed(run, 'left'), pushed(run, 'right'), pushed(run, 'up'), pushed(run, 'down')]).toEqual([
      5, 3, 7, 1,
    ]);
    run.cells = [0, 1, 2, 3, 4, 5, 6, 7, 8];
    expect([pushed(run, 'left'), pushed(run, 'up')]).toEqual([-1, -1]);
    expect(solved(run)).toBe(true);
    expect(misplaced(run)).toBe(0);
  });

  it('il primo livello non si può perdere', () => {
    const random = seeded(5);
    const run = startRun(0, 9, false);
    for (let i = 0; i < 400 && state(run) === 'on'; i++) {
      const open = run.cells.map((_, at) => at).filter((at) => canSlide(run, at));
      slide(run, open[Math.floor(random() * open.length)]!);
    }
    expect(state(run)).not.toBe('lost');
  });

  it('a mosse finite si perde, ma l’ultima mossa buona vale', () => {
    const run = startRun(3, 11, false);
    const way = solve(run.cells, run.cols, run.rows, run.bolt)!;
    run.budget = way.length;
    for (const at of way) slide(run, at);
    expect(state(run)).toBe('won');
    const late = startRun(3, 11, false);
    late.budget = 1;
    slide(late, way[0]!);
    expect(state(late)).toBe('lost');
    expect(slide(late, way[1]!)).toBe(false);
  });

  it('senza fretta le mosse non si contano', () => {
    for (let level = 0; level < LEVELS.length; level++)
      expect(startRun(level, 2, true).budget).toBe(Infinity);
  });

  it('dove le mosse sono contate bastano anche a chi va a tentoni', () => {
    for (const [level, rules] of LEVELS.entries()) {
      if (!Number.isFinite(rules.budget)) continue;
      let wins = 0;
      for (const seed of SEEDS.slice(0, 80)) {
        const run = startRun(level, seed, false);
        casual(run, seed);
        if (state(run) === 'won') wins++;
      }
      expect(wins / 80, `livello ${level + 1}`).toBeGreaterThan(0.85);
    }
  });
});
