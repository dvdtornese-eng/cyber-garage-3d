// Le regole di «Una linea sola»: il robot deve fare tutte le strade una volta sola. Nessuna scena qui: così i
// percorsi si generano e si provano da soli.

import { seeded } from '../shell/random';

export interface LineLevel {
  junctions: number;
  roads: number;
  oneWays: number;
}

export const LEVELS: readonly LineLevel[] = [
  { junctions: 5, roads: 7, oneWays: 0 },
  { junctions: 6, roads: 9, oneWays: 0 },
  { junctions: 7, roads: 11, oneWays: 0 },
  { junctions: 8, roads: 13, oneWays: 1 },
  { junctions: 9, roads: 15, oneWays: 0 },
  { junctions: 10, roads: 18, oneWays: 2 },
];

export type Point = readonly [x: number, z: number];

/** Posti veri della piazza dove le strade si incrociano: ingresso del Garage, globo, viale, fontana, pergola. */
export const SPOTS: readonly Point[] = [
  [-9.5, -12],
  [-3, -13],
  [3, -12.5],
  [9.5, -11],
  [-5.5, -4.5],
  [-0.5, -6],
  [4, -4],
  [9, -5],
  [-10.5, 2],
  [-3.5, 2],
  [1.5, 0.5],
  [5, 5.5],
  [-9, 7],
  [-2.5, 10],
  [3.5, 12],
  [10, 10.5],
];

/** Ciò che una strada non può attraversare: globo e fontana, centro e raggio. */
const BLOCKS: readonly (readonly [number, number, number])[] = [
  [-9, -6, 2.6],
  [10, 2, 3.8],
];

export interface Road {
  a: number;
  b: number;
  /** Si percorre solo da `a` a `b`. */
  oneWay: boolean;
}

export interface Puzzle {
  junctions: readonly Point[];
  roads: readonly Road[];
  /** I due incroci con un numero dispari di strade: da uno di questi si deve partire. */
  odd: readonly [number, number];
}

const LONGEST = 14.5;

function toSegment(p: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const t = Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t);
}

const side = (a: Point, b: Point, c: Point): number =>
  Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));

const crosses = (a: Point, b: Point, c: Point, d: Point): boolean =>
  side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;

function attempt(rules: LineLevel, random: () => number): Puzzle | null {
  // Un gruppo di posti vicini fra loro, che parte da uno a caso.
  const picked: Point[] = [SPOTS[Math.floor(random() * SPOTS.length)]!];
  while (picked.length < rules.junctions) {
    const near = SPOTS.filter((s) => !picked.includes(s))
      .map((s) => ({
        s,
        d: Math.min(...picked.map((p) => Math.hypot(p[0] - s[0], p[1] - s[1]))) + random() * 4,
      }))
      .sort((a, b) => a.d - b.d);
    picked.push(near[0]!.s);
  }
  // Un po' di scarto, perché ogni giro sia diverso.
  const junctions = picked.map(([x, z]): Point => [x + (random() - 0.5) * 1.2, z + (random() - 0.5) * 1.2]);
  const possible = junctions.map(() => [] as number[]);
  junctions.forEach((a, i) =>
    junctions.forEach((b, j) => {
      if (i === j || Math.hypot(a[0] - b[0], a[1] - b[1]) > LONGEST) return;
      if (junctions.some((p, k) => k !== i && k !== j && toSegment(p, a, b) < 1.6)) return;
      if (BLOCKS.some(([x, z, r]) => toSegment([x, z], a, b) < r)) return;
      possible[i]!.push(j);
    }),
  );
  // Le strade sono i passi di una passeggiata: così una soluzione esiste di sicuro.
  const roads: Road[] = [];
  const taken = new Set<number>();
  const key = (i: number, j: number) => Math.min(i, j) * 32 + Math.max(i, j);
  const start = Math.floor(random() * junctions.length);
  let at = start;
  while (roads.length < rules.roads) {
    const next = possible[at]!.filter(
      (j) =>
        !taken.has(key(at, j)) &&
        !roads.some(({ a, b }) => crosses(junctions[at]!, junctions[j]!, junctions[a]!, junctions[b]!)),
    );
    if (!next.length) return null;
    const to = next[Math.floor(random() * next.length)]!;
    taken.add(key(at, to));
    roads.push({ a: at, b: to, oneWay: false });
    at = to;
  }
  if (at === start) return null;
  if (junctions.some((_, i) => !roads.some(({ a, b }) => a === i || b === i))) return null;
  for (let left = rules.oneWays; left > 0;) {
    const road = roads[Math.floor(random() * roads.length)]!;
    if (road.oneWay) continue;
    road.oneWay = true;
    left -= 1;
  }
  const map: Puzzle = { junctions, roads, odd: [start, at] };
  // I sensi unici non devono togliere la soluzione a nessuno dei due incroci da cui conviene partire.
  return rules.oneWays && !solvableFrom(map, at) ? null : map;
}

/** Vero se partendo da `at` si possono fare tutte le strade. Con 18 strade al massimo si provano tutte. */
export function solvableFrom(map: Puzzle, at: number): boolean {
  const used = map.roads.map(() => false);
  const search = (from: number, left: number): boolean =>
    !left ||
    map.roads.some(({ a, b, oneWay }, i) => {
      const to = a === from ? b : !oneWay && b === from ? a : -1;
      if (used[i] || to < 0) return false;
      used[i] = true;
      const found = search(to, left - 1);
      used[i] = false;
      return found;
    });
  return search(at, map.roads.length);
}

export function puzzle(level: number, seed: number): Puzzle {
  const random = seeded(seed);
  for (;;) {
    const made = attempt(LEVELS[level]!, random);
    if (made) return made;
  }
}

export interface LineState {
  /** Gli incroci toccati, dal primo. Vuoto: la partenza è da scegliere. */
  path: number[];
  used: boolean[];
  /** Quante volte ci si è bloccati. */
  stuck: number;
  /** Vero finché non si è tornati indietro né ricominciato. */
  clean: boolean;
}

export const startLine = (map: Puzzle): LineState => ({
  path: [],
  used: map.roads.map(() => false),
  stuck: 0,
  clean: true,
});

/** La strada libera che porta da dove si è fino a `to`, nel verso permesso; -1 se non c'è. */
export function roadTo(map: Puzzle, state: LineState, to: number): number {
  const from = state.path.at(-1);
  if (from === undefined) return -1;
  return map.roads.findIndex(
    ({ a, b, oneWay }, i) =>
      !state.used[i] && ((a === from && b === to) || (!oneWay && b === from && a === to)),
  );
}

export const choices = (map: Puzzle, state: LineState): number[] =>
  map.junctions.map((_, i) => i).filter((i) => !state.path.length || roadTo(map, state, i) >= 0);

export const solved = (state: LineState): boolean => state.used.every(Boolean);

export type Step = 'start' | 'road' | 'stuck' | 'done' | null;

export function go(map: Puzzle, state: LineState, to: number): Step {
  if (!state.path.length) {
    state.path.push(to);
    return 'start';
  }
  const road = roadTo(map, state, to);
  if (road < 0) return null;
  state.used[road] = true;
  state.path.push(to);
  if (solved(state)) return 'done';
  if (choices(map, state).length) return 'road';
  state.stuck += 1;
  return 'stuck';
}

/** L'incrocio dove andare per riuscire ancora a finire; -1 se ormai non si può. */
export function nextMove(map: Puzzle, state: LineState): number {
  if (!state.path.length) return map.odd[0];
  for (const to of choices(map, state)) {
    const road = roadTo(map, state, to);
    state.used[road] = true;
    state.path.push(to);
    const fine = solved(state) || nextMove(map, state) >= 0;
    state.path.pop();
    state.used[road] = false;
    if (fine) return to;
  }
  return -1;
}

/** Un passo indietro; al primo incrocio si torna a scegliere la partenza. */
export function undo(map: Puzzle, state: LineState): boolean {
  const last = state.path.pop();
  if (last === undefined) return false;
  const from = state.path.at(-1);
  if (from === undefined) return true;
  const road = map.roads.findIndex(
    ({ a, b }, i) => state.used[i] && ((a === from && b === last) || (b === from && a === last)),
  );
  if (road >= 0) state.used[road] = false;
  state.clean = false;
  return true;
}

export function restart(state: LineState): void {
  if (state.path.length > 1) state.clean = false;
  state.path.length = 0;
  state.used.fill(false);
}
