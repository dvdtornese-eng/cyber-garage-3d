// Il totem scombinato: la mappa è a tasselli e c'è un buco. Qui le regole, senza scena né DOM.
// Le caselle si contano per righe; ogni tassello ha il numero della casella che gli spetta, e il buco spetta
// all'ultima. Si mescola solo con mosse vere a partire dalla mappa a posto: così si risolve sempre.

import { seeded } from '../shell/random';

export interface Level {
  cols: number;
  rows: number;
  /** Quante mosse servono almeno, nel caso migliore e nel peggiore. */
  min: number;
  max: number;
  /** Un tassello è avvitato al suo posto. */
  bolted: boolean;
  /** Mosse concesse (Infinity: non si perde). */
  budget: number;
  /** I numerini sui tasselli. */
  numbers: boolean;
}

export const LEVELS: readonly Level[] = [
  { cols: 3, rows: 3, min: 2, max: 3, bolted: false, budget: Infinity, numbers: true },
  { cols: 3, rows: 3, min: 9, max: 11, bolted: false, budget: Infinity, numbers: true },
  { cols: 3, rows: 3, min: 9, max: 11, bolted: true, budget: Infinity, numbers: true },
  { cols: 3, rows: 3, min: 9, max: 11, bolted: true, budget: 30, numbers: true },
  { cols: 3, rows: 4, min: 11, max: 13, bolted: true, budget: 50, numbers: true },
  { cols: 3, rows: 4, min: 11, max: 13, bolted: true, budget: 50, numbers: false },
];

export interface Run {
  cols: number;
  rows: number;
  /** Quale tassello c'è in ogni casella; il buco è il numero `cells.length - 1`. */
  cells: number[];
  /** La casella del tassello avvitato, o -1. */
  bolt: number;
  moves: number;
  budget: number;
}

/** Le caselle che confinano con `at`. */
export function neighbours(at: number, cols: number, rows: number): number[] {
  const col = at % cols;
  const row = Math.floor(at / cols);
  const all: number[] = [];
  if (row > 0) all.push(at - cols);
  if (row < rows - 1) all.push(at + cols);
  if (col > 0) all.push(at - 1);
  if (col < cols - 1) all.push(at + 1);
  return all;
}

export const gapOf = (cells: readonly number[]): number => cells.indexOf(cells.length - 1);

/** Quante caselle separano il tassello da casa sua. */
const away = (tile: number, at: number, cols: number): number =>
  Math.abs((tile % cols) - (at % cols)) + Math.abs(Math.floor(tile / cols) - Math.floor(at / cols));

/**
 * La via più corta: le caselle da toccare, in ordine. `null` se ne servono più di `most`.
 * Ricerca a profondità crescente con la distanza di ogni tassello da casa come stima.
 */
export function solve(
  start: readonly number[],
  cols: number,
  rows: number,
  bolt = -1,
  most = 60,
): number[] | null {
  const cells = [...start];
  const blank = cells.length - 1;
  const near = cells.map((_, at) => neighbours(at, cols, rows).filter((next) => next !== bolt));
  let left = cells.reduce((sum, tile, at) => sum + (tile === blank ? 0 : away(tile, at, cols)), 0);
  const path: number[] = [];

  /** -1: trovata; altrimenti il più piccolo limite che farebbe andare oltre. */
  function search(gap: number, bound: number, from: number): number {
    if (path.length + left > bound) return path.length + left;
    if (left === 0) return -1;
    let next = Infinity;
    for (const at of near[gap]!) {
      if (at === from) continue;
      const tile = cells[at]!;
      const change = away(tile, gap, cols) - away(tile, at, cols);
      cells[gap] = tile;
      cells[at] = blank;
      left += change;
      path.push(at);
      const found = search(at, bound, gap);
      if (found === -1) return -1;
      next = Math.min(next, found);
      path.pop();
      left -= change;
      cells[at] = tile;
      cells[gap] = blank;
    }
    return next;
  }

  for (let bound = left; bound <= most;) {
    const found = search(gapOf(cells), bound, -1);
    if (found === -1) return path;
    bound = found;
  }
  return null;
}

/** Dove si può avvitare senza chiudere la strada: un angolo, o in mezzo se la mappa è alta. */
const boltSpots = (cols: number, rows: number): readonly number[] =>
  rows > cols ? [cols + 1, cols * 2 + 1] : [0, cols - 1, cols * (rows - 1)];

export function startRun(level: number, seed: number, calm: boolean): Run {
  const { cols, rows, min, max, bolted, budget } = LEVELS[level]!;
  const random = seeded(seed);
  const spots = boltSpots(cols, rows);
  const bolt = bolted ? spots[Math.floor(random() * spots.length)]! : -1;
  for (;;) {
    const cells = Array.from({ length: cols * rows }, (_, at) => at);
    const blank = cells.length - 1;
    let gap = blank;
    let from = -1;
    // Si cammina più del necessario: molte mosse a caso si annullano fra loro.
    const steps = min + Math.floor(random() * (max * 2 - min + 1));
    for (let i = 0; i < steps; i++) {
      const open = neighbours(gap, cols, rows).filter((at) => at !== bolt && at !== from);
      const at = open[Math.floor(random() * open.length)]!;
      cells[gap] = cells[at]!;
      cells[at] = blank;
      from = gap;
      gap = at;
    }
    const way = solve(cells, cols, rows, bolt, max);
    if (way && way.length >= min)
      return { cols, rows, cells, bolt, moves: 0, budget: calm ? Infinity : budget };
  }
}

export const solved = (run: Run): boolean => run.cells.every((tile, at) => tile === at);

export function state(run: Run): 'on' | 'won' | 'lost' {
  if (solved(run)) return 'won';
  return run.moves >= run.budget ? 'lost' : 'on';
}

/** Il tassello nella casella `at` può scivolare nel buco? */
export const canSlide = (run: Run, at: number): boolean =>
  at !== run.bolt && neighbours(gapOf(run.cells), run.cols, run.rows).includes(at);

export function slide(run: Run, at: number): boolean {
  if (state(run) !== 'on' || !canSlide(run, at)) return false;
  const gap = gapOf(run.cells);
  run.cells[gap] = run.cells[at]!;
  run.cells[at] = run.cells.length - 1;
  run.moves++;
  return true;
}

export type Way = 'left' | 'right' | 'up' | 'down';

/** La casella del tassello che, andando verso `way`, finisce nel buco; -1 se non c'è. */
export function pushed(run: Run, way: Way): number {
  const gap = gapOf(run.cells);
  const col = gap % run.cols;
  const row = Math.floor(gap / run.cols);
  if (way === 'left') return col < run.cols - 1 ? gap + 1 : -1;
  if (way === 'right') return col > 0 ? gap - 1 : -1;
  if (way === 'up') return row < run.rows - 1 ? gap + run.cols : -1;
  return row > 0 ? gap - run.cols : -1;
}

/** Quanti tasselli non sono ancora a casa. */
export const misplaced = (run: Run): number =>
  run.cells.filter((tile, at) => tile !== at && tile !== run.cells.length - 1).length;
