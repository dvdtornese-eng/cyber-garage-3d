// La lampadina colpevole: una fila in serie, una sola rotta. La sonda dopo una lampadina accende il tratto
// fin lì se è sano. Ogni prova a metà dimezza i sospetti.

export interface Level {
  readonly bulbs: number;
  readonly tests: number;
}

export const LEVELS: readonly Level[] = [
  // Al primo livello le prove bastano anche andando una per una: non si può perdere.
  { bulbs: 6, tests: 5 },
  { bulbs: 10, tests: 5 },
  { bulbs: 16, tests: 5 },
  { bulbs: 24, tests: 6 },
  { bulbs: 32, tests: 6 },
  { bulbs: 40, tests: 7 },
];

export interface Run extends Level {
  /** Da 0: la prima è quella vicino alla presa. */
  readonly broken: number;
  /** I sospetti vanno da `low` a `high`, estremi compresi. */
  low: number;
  high: number;
  /** Dopo quali lampadine si è messa la sonda, in ordine. */
  readonly probes: number[];
  picked: number | null;
}

export type Reading = 'lit' | 'dark';

function pick(seed: number, n: number): number {
  let h = (seed ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) % n;
}

export function startRun(level: number, seed: number): Run {
  const { bulbs, tests } = LEVELS[Math.min(LEVELS.length - 1, Math.max(0, level))]!;
  return {
    bulbs,
    tests,
    broken: pick(seed, bulbs),
    low: 0,
    high: bulbs - 1,
    probes: [],
    picked: null,
  };
}

export const left = (run: Run): number => run.tests - run.probes.length;
export const suspects = (run: Run): number => run.high - run.low + 1;

/**
 * Sonda dopo la lampadina `at`: accese le prime `at + 1` se la rotta sta più in là. `null` se non si spende
 * niente: partita chiusa, prove finite o un punto che non direbbe nulla di nuovo.
 */
export function probe(run: Run, at: number): Reading | null {
  if (run.picked !== null || left(run) <= 0) return null;
  if (!Number.isInteger(at) || at < run.low || at >= run.high) return null;
  run.probes.push(at);
  if (run.broken > at) {
    run.low = Math.max(run.low, at + 1);
    return 'lit';
  }
  run.high = Math.min(run.high, at);
  return 'dark';
}

/** Si indica la colpevole: una volta sola. */
export function accuse(run: Run, at: number): boolean | null {
  if (run.picked !== null || !Number.isInteger(at) || at < 0 || at >= run.bulbs) return null;
  run.picked = at;
  return at === run.broken;
}

/** Quante prove di fila ha fatto andando avanti (o indietro) di una lampadina alla volta, partendo dal fondo. */
export function oneByOne(run: Run): number {
  const { probes } = run;
  const first = probes[0];
  if (first !== 0 && first !== run.bulbs - 2) return 0;
  const step = first === 0 ? 1 : -1;
  let n = 1;
  while (n < probes.length && probes[n] === first + step * n) n++;
  return n;
}

export type Mistake =
  | { kind: 'one-by-one'; n: number }
  | { kind: 'early'; n: number }
  | { kind: 'spent'; n: number }
  | { kind: 'sure'; n: number };

/** Perché si è sbagliato: guarda ciò che il giocatore ha fatto davvero. `n` di 'sure' è il numero in fila. */
export function mistake(run: Run): Mistake {
  const linear = oneByOne(run);
  if (linear >= 3) return { kind: 'one-by-one', n: linear };
  const open = suspects(run);
  if (open === 1) return { kind: 'sure', n: run.broken + 1 };
  return left(run) > 0 ? { kind: 'early', n: open } : { kind: 'spent', n: open };
}
