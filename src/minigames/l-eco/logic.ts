// L'eco: le regole. Una pianta a caselle da un metro, al buio. La tromba suona dal bordo della casella del
// carrellino: il ritorno arriva tanto più tardi quante sono le caselle libere davanti (distanza = velocità ×
// tempo ÷ 2). Paletti e tende rimandano un'eco piccola, e dietro se ne sente una più grande.

import { seeded } from '../shell/random';

/** Metri al secondo, in aria. */
export const SOUND = 340;
/** Il gioco rallenta il suono tante volte. */
export const SLOW = 50;
/** Secondi di gioco per un metro di distanza, andata e ritorno. */
export const METRE = (2 / SOUND) * SLOW;

export interface Level {
  size: number;
  /** Quanti ostacoli in tutto: paletti e tende compresi. */
  obstacles: number;
  posts: number;
  soft: number;
  /** Si legge contando le tacche, senza il numero. */
  ticks: boolean;
  sounds: number;
  bumps: number;
}

const FREE = Infinity;
const level = (
  size: number,
  obstacles: number,
  posts: number,
  soft: number,
  ticks: boolean,
  sounds: number,
  bumps: number,
): Level => ({ size, obstacles, posts, soft, ticks, sounds, bumps });

export const LEVELS: readonly Level[] = [
  level(5, 0, 0, 0, false, FREE, FREE),
  level(5, 4, 0, 0, false, FREE, 3),
  level(6, 7, 0, 0, true, FREE, 3),
  level(6, 8, 3, 0, true, FREE, 2),
  level(7, 11, 2, 3, true, FREE, 2),
  level(7, 11, 2, 3, true, 14, 1),
];

/** Est, sud, ovest, nord: girare a destra è il numero dopo. */
export const STEPS = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const;

export type Kind = 'wall' | 'box' | 'post' | 'curtain';

export interface Obstacle {
  x: number;
  y: number;
  kind: Exclude<Kind, 'wall'>;
}

export interface Plan {
  size: number;
  start: readonly [number, number];
  goal: readonly [number, number];
  obstacles: readonly Obstacle[];
}

export interface Echo {
  /** Metri dalla bocca della tromba. */
  distance: number;
  /** Quanto è forte il ritorno, 0..1. */
  strength: number;
  kind: Kind;
  /** La casella che risponde; un muro sta appena fuori dalla pianta. */
  x: number;
  y: number;
}

export interface Ping {
  x: number;
  y: number;
  dir: number;
  echoes: readonly Echo[];
}

export interface Run {
  level: Level;
  map: Plan;
  x: number;
  y: number;
  dir: number;
  sounds: number;
  bumps: number;
  status: 'on' | 'won' | 'lost';
  heard: Ping | null;
}

const inside = (size: number, x: number, y: number) => x >= 0 && y >= 0 && x < size && y < size;

export const obstacleAt = (map: Plan, x: number, y: number) =>
  map.obstacles.find((item) => item.x === x && item.y === y);

/** La via più corta fino alla spia, passo per passo (numeri di casella y·lato+x), o null. */
export function route(size: number, blocked: ReadonlySet<number>, from: number, to: number): number[] | null {
  const before: number[] = [];
  before[from] = from;
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const at = queue[i]!;
    if (at === to) {
      const way: number[] = [];
      for (let p = at; p !== from; p = before[p]!) way.unshift(p);
      return way;
    }
    for (const [dx, dy] of STEPS) {
      const x = (at % size) + dx;
      const y = Math.floor(at / size) + dy;
      const next = y * size + x;
      if (!inside(size, x, y) || blocked.has(next) || before[next] !== undefined) continue;
      before[next] = at;
      queue.push(next);
    }
  }
  return null;
}

export function makeMap(at: number, seed: number): Plan {
  const { size, obstacles, posts, soft } = LEVELS[at]!;
  const random = seeded(seed);
  const from = (size - 1) * size;
  const to = size - 1;
  for (;;) {
    const cells = new Set<number>();
    while (cells.size < obstacles) {
      const cell = Math.floor(random() * size * size);
      if (cell !== from && cell !== to) cells.add(cell);
    }
    if (!route(size, cells, from, to)) continue;
    return {
      size,
      start: [0, size - 1],
      goal: [size - 1, 0],
      // Le caselle escono a caso: le prime sono le tende, poi i paletti.
      obstacles: [...cells].map((cell, i) => ({
        x: cell % size,
        y: Math.floor(cell / size),
        kind: i < soft ? 'curtain' : i < soft + posts ? 'post' : 'box',
      })),
    };
  }
}

export function startRun(at: number, seed: number): Run {
  const map = makeMap(at, seed);
  const [x, y] = map.start;
  // La tromba comincia verso il muro: la prima cosa da fare è puntarla.
  return { level: LEVELS[at]!, map, x, y, dir: 2, sounds: 0, bumps: 0, status: 'on', heard: null };
}

/** Caselle libere davanti: di tante si può avanzare. */
export function free(map: Plan, x: number, y: number, dir: number): number {
  const [dx, dy] = STEPS[dir]!;
  let n = 0;
  for (;;) {
    const u = x + dx * (n + 1);
    const v = y + dy * (n + 1);
    if (!inside(map.size, u, v) || obstacleAt(map, u, v)) return n;
    n++;
  }
}

const STRENGTH: Record<Kind, number> = { wall: 1, box: 1, post: 0.42, curtain: 0.2 };

/** Che cosa torna: il primo ostacolo, e se è piccolo o morbido anche il primo duro che sta dietro. */
export function echoes(map: Plan, x: number, y: number, dir: number): Echo[] {
  const [dx, dy] = STEPS[dir]!;
  const found: Echo[] = [];
  for (let n = 1; ; n++) {
    const u = x + dx * n;
    const v = y + dy * n;
    const kind: Kind | undefined = inside(map.size, u, v) ? obstacleAt(map, u, v)?.kind : 'wall';
    if (!kind) continue;
    const hard = kind === 'wall' || kind === 'box';
    // Dietro una cosa piccola il suono che passa torna un po' più debole.
    if (!found.length || hard)
      found.push({
        distance: n - 1,
        strength: STRENGTH[kind] * (found.length ? 0.85 : 1),
        kind,
        x: u,
        y: v,
      });
    if (hard) return found;
  }
}

/** Un suono davanti a sé; null se sono finiti. */
export function ping(run: Run): Ping | null {
  if (run.status !== 'on' || run.sounds >= run.level.sounds) return null;
  run.sounds++;
  run.heard = { x: run.x, y: run.y, dir: run.dir, echoes: echoes(run.map, run.x, run.y, run.dir) };
  return run.heard;
}

export function turn(run: Run, by: 1 | -1): void {
  if (run.status === 'on') run.dir = (run.dir + by + 4) % 4;
}

export interface Bump {
  x: number;
  y: number;
  kind: Kind;
  /** Quanti metri si erano presi per liberi e quanti lo erano; null se lì non si era suonato. */
  misread: { said: number; was: number } | null;
}

/** Avanti di una casella: null se si passa, altrimenti che cosa si è urtato. */
export function advance(run: Run): Bump | null {
  if (run.status !== 'on') return null;
  const [dx, dy] = STEPS[run.dir]!;
  const x = run.x + dx;
  const y = run.y + dy;
  const kind: Kind | undefined = inside(run.map.size, x, y) ? obstacleAt(run.map, x, y)?.kind : 'wall';
  if (!kind) {
    run.x = x;
    run.y = y;
    if (x === run.map.goal[0] && y === run.map.goal[1]) run.status = 'won';
    return null;
  }
  run.bumps++;
  if (run.bumps > run.level.bumps) run.status = 'lost';
  // Il suono di prima valeva se era stato mandato lungo la stessa linea.
  const heard = run.heard;
  const first = heard?.echoes[0];
  const same = !!first && heard!.dir === run.dir && first.x === x && first.y === y;
  return { x, y, kind, misread: same ? { said: first.distance + 1, was: first.distance } : null };
}

/** La prossima mossa sensata, per il cerchio della prova guidata. */
export function nextMove(run: Run): 'left' | 'right' | 'ping' | 'ahead' {
  const { map, dir } = run;
  const { size } = map;
  const blocked = new Set(map.obstacles.map((item) => item.y * size + item.x));
  const goal = map.goal[1] * size + map.goal[0];
  let best = dir;
  let score = Infinity;
  // Fra due vie lunghe uguali vince quella che chiede di girare meno.
  for (const by of [0, 1, 3, 2]) {
    const to = (dir + by) % 4;
    const x = run.x + STEPS[to]![0];
    const y = run.y + STEPS[to]![1];
    if (!inside(size, x, y) || blocked.has(y * size + x)) continue;
    const way = route(size, blocked, y * size + x, goal);
    if (way && way.length < score) {
      score = way.length;
      best = to;
    }
  }
  if (best !== dir) return (best - dir + 4) % 4 === 3 ? 'left' : 'right';
  const heard = run.heard;
  return heard && heard.dir === dir && heard.x === run.x && heard.y === run.y ? 'ahead' : 'ping';
}
