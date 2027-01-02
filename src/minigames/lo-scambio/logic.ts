// Lo scambio: sul nastro ci sono scambi a bascula, che cambiano lato dopo ogni pacco. Si mettono le posizioni
// di partenza, poi il nastro va da solo. Rete dei nastri, regole e generatore, senza scena né DOM.

import { seeded } from '../shell/random';

/** Dove porta un'uscita: uno scambio (il suo numero) o una cassa (`crate`). */
export const crate = (n: number): number => -1 - n;

export interface Switch {
  x: number;
  z: number;
  /** Lato 0 (verso il fondo) e lato 1 (verso chi gioca). */
  out: readonly [number, number];
}

export interface Level {
  switches: readonly Switch[];
  /** La z di ogni cassa. */
  crates: readonly number[];
  packages: number;
  /** Uno scambio rosso, che non scatta. */
  fixed: boolean;
}

const node = (x: number, z: number, left: number, right: number): Switch => ({ x, z, out: [left, right] });

const ONE = [node(0.3, 0, crate(0), crate(1))];
const TWO = [node(-0.3, 0, crate(0), 1), node(1.25, 0.5, crate(1), crate(2))];
// I nastri di due scambi si riuniscono nel terzo.
const JOIN = [node(-0.6, 0, 1, 2), node(0.55, -0.65, crate(0), 2), node(1.75, 0.4, crate(1), crate(2))];
const FOUR = [
  node(-0.7, 0, 1, 2),
  node(0.45, -0.7, crate(0), 3),
  node(0.45, 0.7, 3, crate(3)),
  node(1.75, 0, crate(1), crate(2)),
];
const FIVE = [
  node(-0.9, 0, 1, 2),
  node(0.2, -0.75, crate(0), 3),
  node(0.2, 0.75, 3, 4),
  node(1.4, -0.4, crate(1), crate(2)),
  node(1.8, 0.85, crate(2), crate(3)),
];

const level = (
  switches: readonly Switch[],
  crates: readonly number[],
  packages: number,
  fixed = false,
): Level => ({ switches, crates, packages, fixed });

const THREE_CRATES = [-1.05, 0, 1.05];
const FOUR_CRATES = [-1.45, -0.48, 0.48, 1.45];

export const LEVELS: readonly Level[] = [
  level(ONE, [-0.75, 0.75], 3),
  level(TWO, THREE_CRATES, 4),
  level(JOIN, THREE_CRATES, 5),
  level(FOUR, FOUR_CRATES, 6),
  level(FIVE, FOUR_CRATES, 7),
  level(FIVE, FOUR_CRATES, 8, true),
];

/** Dove finiscono i nastri. */
export const END = 3.15;
/** Quanti avvii, dal secondo livello e senza «Senza fretta». */
export const TRIES = 3;

export interface Route {
  /** Gli scambi attraversati e il lato preso a ciascuno. */
  at: number[];
  ways: number[];
  crate: number;
}

export interface Puzzle {
  rules: Level;
  /** La cassa di ogni pacco, dal primo che parte. */
  queue: number[];
  /** Le posizioni che si trovano: non risolvono. */
  start: number[];
  /** Lo scambio che non scatta, o -1. */
  fixed: number;
}

/** Manda i pacchi uno dopo l'altro: ogni scambio attraversato cambia lato, tranne quello fisso. */
export function run(rules: Level, positions: readonly number[], fixed: number, packages: number): Route[] {
  const now = [...positions];
  return Array.from({ length: packages }, () => {
    const route: Route = { at: [], ways: [], crate: 0 };
    let next = 0;
    while (next >= 0) {
      const way = now[next]!;
      route.at.push(next);
      route.ways.push(way);
      if (next !== fixed) now[next] = 1 - way;
      next = rules.switches[next]!.out[way]!;
    }
    route.crate = -1 - next;
    return route;
  });
}

export function solves(puzzle: Puzzle, positions: readonly number[]): boolean {
  return run(puzzle.rules, positions, puzzle.fixed, puzzle.queue.length).every(
    (route, i) => route.crate === puzzle.queue[i],
  );
}

/** Tutte le partenze che portano ogni pacco a casa (al massimo 32 da provare). */
export function solutions(puzzle: Puzzle): number[][] {
  const n = puzzle.rules.switches.length;
  return Array.from({ length: 1 << n }, (_, bits) =>
    Array.from({ length: n }, (_, i) => (bits >> i) & 1),
  ).filter((positions) => solves(puzzle, positions));
}

/** La fila nasce da una partenza giusta: la soluzione c'è sempre. */
export function createPuzzle(index: number, seed: number): Puzzle {
  const rules = LEVELS[index]!;
  const random = seeded(seed);
  const n = rules.switches.length;
  const anyway = () => Array.from({ length: n }, () => (random() < 0.5 ? 0 : 1));
  for (;;) {
    const answer = anyway();
    const fixed = rules.fixed ? Math.floor(random() * n) : -1;
    const routes = run(rules, answer, fixed, rules.packages);
    // Ogni scambio deve contare, e quello fisso deve vedere almeno due pacchi.
    const seen = rules.switches.map((_, i) => routes.filter((route) => route.at.includes(i)).length);
    if (seen.some((times, i) => times < (i === fixed ? 2 : 1))) continue;
    const queue = routes.map((route) => route.crate);
    if (new Set(queue).size < Math.min(3, rules.crates.length)) continue;
    const puzzle: Puzzle = { rules, queue, start: answer, fixed };
    let start = anyway();
    while (solves(puzzle, start)) start = anyway();
    return { ...puzzle, start };
  }
}

export interface Game {
  puzzle: Puzzle;
  /** Le posizioni scelte dal giocatore. */
  positions: number[];
  tries: number;
  /** 0: senza limite (primo livello e «Senza fretta»). */
  limit: number;
}

export function createGame(index: number, seed: number, calm: boolean): Game {
  const puzzle = createPuzzle(index, seed);
  return { puzzle, positions: [...puzzle.start], tries: 0, limit: index && !calm ? TRIES : 0 };
}

export function toggle(game: Game, at: number): void {
  game.positions[at] = 1 - game.positions[at]!;
}

/** «Avvia»: le strade che faranno i pacchi. */
export function launch(game: Game): Route[] {
  game.tries++;
  return run(game.puzzle.rules, game.positions, game.puzzle.fixed, game.puzzle.queue.length);
}

export const outOfTries = (game: Game): boolean => game.limit > 0 && game.tries >= game.limit;

/** Il tratto diritto prima e dopo ogni curva. */
const STRAIGHT = 0.2;

/** La z di un nastro che va da (x0, z0) a (x1, z1), all'altezza `x`. */
export function bend(x0: number, z0: number, x1: number, z1: number, x: number): number {
  const s = Math.max(0, Math.min(1, (x - x0 - STRAIGHT / 2) / (x1 - x0 - STRAIGHT * 1.5)));
  return z0 + (z1 - z0) * s * s * (3 - 2 * s);
}

/** La z di un pacco che segue `route`, quando è arrivato a `x`. */
export function along(rules: Level, route: Route, x: number): number {
  let i = 0;
  while (i + 1 < route.at.length && x >= rules.switches[route.at[i + 1]!]!.x) i++;
  const from = rules.switches[route.at[i]!]!;
  const next = i + 1 < route.at.length ? rules.switches[route.at[i + 1]!]! : null;
  return bend(from.x, from.z, next ? next.x : END, next ? next.z : rules.crates[route.crate]!, x);
}
