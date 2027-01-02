// Sbroglia i cavi: prese su tre file, spinotti, cavi. Si parte da un quadro che ha una soluzione, poi si mescola.

import { seeded } from '../shell/random';

export interface Point {
  x: number;
  y: number;
}
export type Cable = readonly [number, number];

export interface UntangleLevel {
  sockets: number;
  plugs: number;
  cables: number;
  /** Incroci alla partenza, almeno. */
  crossings: number;
}

const level = (sockets: number, plugs: number, cables: number, crossings: number): UntangleLevel => ({
  sockets,
  plugs,
  cables,
  crossings,
});

export const LEVELS: readonly UntangleLevel[] = [
  level(8, 5, 5, 2),
  level(9, 6, 7, 3),
  level(10, 7, 8, 5),
  level(12, 8, 10, 6),
  level(12, 9, 12, 8),
  level(14, 10, 14, 10),
];

/** Il quadro è largo 1.5 e alto 0.9, centrato. */
export const BOARD = { width: 1.5, height: 0.9 } as const;

export interface Puzzle {
  sockets: Point[];
  cables: Cable[];
  /** Presa di ogni spinotto: come è nato (senza incroci) e come si parte. */
  solution: number[];
  start: number[];
}

const side = (a: Point, b: Point, c: Point) =>
  Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));

/** Due segmenti che si tagliano. */
export const cross = (a: Point, b: Point, c: Point, d: Point): boolean =>
  side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;

/** Quanti altri cavi incrocia ogni cavo. `at` dà la presa di ogni spinotto. */
export function crossingsOf(
  sockets: readonly Point[],
  at: readonly number[],
  cables: readonly Cable[],
): number[] {
  const counts = cables.map(() => 0);
  const p = (plug: number) => sockets[at[plug]!]!;
  cables.forEach(([a, b], i) => {
    for (let j = i + 1; j < cables.length; j++) {
      const [c, d] = cables[j]!;
      if (a === c || a === d || b === c || b === d) continue;
      if (cross(p(a), p(b), p(c), p(d))) {
        counts[i]!++;
        counts[j]!++;
      }
    }
  });
  return counts;
}

/** Il numero di incroci. */
export const total = (counts: readonly number[]): number => counts.reduce((sum, n) => sum + n, 0) / 2;

/** Sposta uno spinotto su una presa; se è occupata, si scambiano. */
export function move(at: readonly number[], plug: number, socket: number): number[] {
  const next = [...at];
  const other = next.indexOf(socket);
  if (other >= 0) next[other] = next[plug]!;
  next[plug] = socket;
  return next;
}

export interface Tip {
  plug: number;
  socket: number;
}

/**
 * Lo spostamento da consigliare, verso una presa libera: quello che lascia meno incroci. Se nessuno migliora,
 * uno che riporta uno spinotto dov'era quando il quadro era a posto. `only` limita allo spinotto in mano.
 */
export function suggest(
  { sockets, cables, solution }: Puzzle,
  at: readonly number[],
  only?: number,
): Tip | null {
  let best = total(crossingsOf(sockets, at, cables));
  if (best === 0) return null;
  let tip: Tip | null = null;
  const plugs = only === undefined ? at.map((_, plug) => plug) : [only];
  for (const plug of plugs)
    sockets.forEach((_, socket) => {
      if (at.includes(socket)) return;
      const left = total(crossingsOf(sockets, move(at, plug, socket), cables));
      if (left < best) {
        best = left;
        tip = { plug, socket };
      }
    });
  if (tip) return tip;
  const plug = plugs.find((p) => at[p] !== solution[p]);
  return plug === undefined ? null : { plug, socket: solution[plug]! };
}

/** La presa più vicina andando in una direzione; se non ce n'è, quella di partenza. */
export function neighbour(sockets: readonly Point[], from: number, dx: number, dy: number): number {
  let best = from;
  let cost = Infinity;
  sockets.forEach((s, i) => {
    const x = s.x - sockets[from]!.x;
    const y = s.y - sockets[from]!.y;
    const along = x * dx + y * dy;
    if (i === from || along <= 0.04) return;
    const across = Math.abs(x * dy - y * dx);
    const value = along + across * 2.5;
    if (value < cost) {
      cost = value;
      best = i;
    }
  });
  return best;
}

function rows(count: number, random: () => number): Point[] {
  const sizes = [0, 1, 2].map((row) => Math.floor(count / 3) + (row < count % 3 ? 1 : 0));
  const pitch = BOARD.height / 3;
  return sizes.flatMap((size, row) => {
    const step = BOARD.width / size;
    return Array.from({ length: size }, (_, column) => ({
      // Uno scarto di un quarto di passo: così non ce ne sono tre in linea.
      x: -BOARD.width / 2 + step * (column + 0.5) + (random() - 0.5) * step * 0.5,
      y: BOARD.height / 2 - pitch * (row + 0.5) + (random() - 0.5) * pitch * 0.5,
    }));
  });
}

function shuffled<T>(items: readonly T[], random: () => number): T[] {
  return items
    .map((item) => ({ item, k: random() }))
    .sort((a, b) => a.k - b.k)
    .map((entry) => entry.item);
}

/** Vero se basta spostare uno spinotto: un quadro così non è un quadro. */
export function oneMove({ sockets, cables, start }: Puzzle): boolean {
  return start.some((_, plug) =>
    sockets.some(
      (_, socket) =>
        !start.includes(socket) && total(crossingsOf(sockets, move(start, plug, socket), cables)) === 0,
    ),
  );
}

function guided(puzzle: Puzzle): boolean {
  let at: readonly number[] = puzzle.start;
  for (let moves = 0; moves < 6; moves++) {
    const tip = suggest(puzzle, at);
    if (!tip) break;
    if (at.includes(tip.socket)) return false;
    at = move(at, tip.plug, tip.socket);
  }
  return total(crossingsOf(puzzle.sockets, at, puzzle.cables)) === 0;
}

function tryPuzzle(rules: UntangleLevel, random: () => number): Puzzle | null {
  const sockets = rows(rules.sockets, random);
  const places = sockets.map((_, i) => i);
  const solution = shuffled(places, random).slice(0, rules.plugs);
  const pairs: Cable[] = [];
  for (let a = 0; a < rules.plugs; a++) for (let b = a + 1; b < rules.plugs; b++) pairs.push([a, b]);
  const order = shuffled(pairs, random);
  const cables: Cable[] = [];
  const fits = (pair: Cable) => total(crossingsOf(sockets, solution, [...cables, pair])) === 0;
  // Prima i cavi che collegano tutti gli spinotti, poi gli altri.
  const group = Array.from({ length: rules.plugs }, (_, i) => i);
  for (const pair of order) {
    const [a, b] = pair;
    if (group[a] === group[b] || !fits(pair)) continue;
    const old = group[b]!;
    group.forEach((g, i) => g === old && (group[i] = group[a]!));
    cables.push(pair);
  }
  if (new Set(group).size > 1) return null;
  for (const pair of order) {
    if (cables.length === rules.cables) break;
    if (!cables.includes(pair) && fits(pair)) cables.push(pair);
  }
  if (cables.length !== rules.cables) return null;
  for (let attempt = 0; attempt < 200; attempt++) {
    const start = shuffled(places, random).slice(0, rules.plugs);
    const puzzle = { sockets, cables, solution, start };
    if (total(crossingsOf(sockets, start, cables)) < rules.crossings || oneMove(puzzle)) continue;
    // Il primo livello deve anche potersi vincere seguendo il consiglio.
    if (rules !== LEVELS[0] || guided(puzzle)) return puzzle;
  }
  return null;
}

export function createPuzzle(index: number, seed: number): Puzzle {
  const random = seeded(seed);
  for (let attempt = 0; attempt < 500; attempt++) {
    const puzzle = tryPuzzle(LEVELS[index]!, random);
    if (puzzle) return puzzle;
  }
  throw new Error(`Quadro non generato: livello ${index + 1}, seme ${seed}`);
}
