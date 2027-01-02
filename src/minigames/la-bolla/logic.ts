// Una livella grande come un vassoio: la bolla d'aria va sempre verso il lato più alto. Qui ci sono i suoi corridoi, gli
// sfiati che se la bevono e il modo in cui si muove nel liquido.

export const CELL = 0.18;
export const GRID = { across: 8, down: 5 };
export const WIDE = GRID.across * CELL;
export const DEEP = GRID.down * CELL;
/** Il raggio della bolla, dello sfiato e del cerchio d'arrivo. */
export const BUBBLE = 0.055;
export const VENT = 0.046;
export const RING = 0.085;
/** Mezzo spessore di una parete. */
export const WALL = 0.012;
/** Per quanto la bolla deve restare nel cerchio. */
export const HOLD = 1.1;
const PUSH = 1.7;
const DRAG = 2.3;
/** Dentro il cerchio il liquido è più denso: la bolla si ferma più volentieri. */
const CALM = 5;
const STEP = 1 / 120;

type Spot = readonly [number, number];
type Line = readonly [number, number, number, number];

export interface Level {
  /** Da quali caselle partono le bolle. */
  starts: readonly Spot[];
  target: Spot;
  /** Pareti sulle righe della griglia: da dove a dove. */
  walls: readonly Line[];
  vents: readonly Spot[];
  /** Quante bolle si possono perdere prima di ricominciare. */
  spare: number;
}

export const LEVELS: readonly Level[] = [
  { starts: [[1, 1]], target: [5, 2], walls: [], vents: [], spare: 99 },
  {
    starts: [[0, 0]],
    target: [7, 4],
    walls: [
      [3, 0, 3, 4],
      [5, 1, 5, 5],
    ],
    vents: [],
    spare: 99,
  },
  {
    starts: [[0, 0]],
    target: [5, 3],
    walls: [
      [2, 0, 2, 3],
      [4, 2, 4, 5],
      [4, 2, 6, 2],
      [6, 2, 6, 4],
    ],
    vents: [],
    spare: 99,
  },
  {
    starts: [[0, 2]],
    target: [7, 2],
    walls: [[6, 1, 6, 4]],
    vents: [
      [2, 0],
      [2, 4],
      [3, 2],
      [5, 2],
    ],
    spare: 3,
  },
  {
    starts: [
      [0, 0],
      [7, 4],
    ],
    target: [4, 2],
    walls: [
      [2, 1, 2, 4],
      [6, 1, 6, 4],
    ],
    vents: [],
    spare: 99,
  },
  {
    starts: [
      [0, 0],
      [7, 4],
    ],
    target: [4, 3],
    walls: [
      [2, 1, 2, 4],
      [6, 1, 6, 4],
      [3, 2, 5, 2],
    ],
    vents: [[4, 0]],
    spare: 4,
  },
];

/** Il centro di una casella, dal centro della livella. */
export const placeOf = ([x, y]: Spot): { x: number; z: number } => ({
  x: (x + 0.5) * CELL - WIDE / 2,
  z: (y + 0.5) * CELL - DEEP / 2,
});

export interface Bubble {
  x: number;
  z: number;
  vx: number;
  vz: number;
  r: number;
  /** Quante bolle ci sono dentro. */
  size: number;
  from: number;
}

export interface Glass {
  level: Level;
  bubbles: Bubble[];
  lost: number;
  /** Da quanto la bolla sta nel cerchio. */
  held: number;
  /** Il resto del tempo che non ha riempito un passo. */
  rest: number;
}

const born = (level: Level, from: number): Bubble => ({
  ...placeOf(level.starts[from]!),
  vx: 0,
  vz: 0,
  r: BUBBLE,
  size: 1,
  from,
});

export const fill = (level: Level): Glass => ({
  level,
  bubbles: level.starts.map((_, i) => born(level, i)),
  lost: 0,
  held: 0,
  rest: 0,
});

/** Spinge la bolla fuori da un segmento di parete. Torna la forza dell'urto. */
function bounce(one: Bubble, x1: number, z1: number, x2: number, z2: number): number {
  const [dx, dz] = [x2 - x1, z2 - z1];
  const along = Math.max(0, Math.min(1, ((one.x - x1) * dx + (one.z - z1) * dz) / (dx * dx + dz * dz || 1)));
  const [nx, nz] = [one.x - (x1 + dx * along), one.z - (z1 + dz * along)];
  const far = Math.hypot(nx, nz);
  const need = one.r + WALL;
  if (far >= need || !far) return 0;
  one.x += (nx / far) * (need - far);
  one.z += (nz / far) * (need - far);
  const hit = (one.vx * nx + one.vz * nz) / far;
  if (hit >= 0) return 0;
  one.vx -= (hit * 1.15 * nx) / far;
  one.vz -= (hit * 1.15 * nz) / far;
  return -hit;
}

export interface News {
  bump: number;
  lost: boolean;
  merged: boolean;
}

/**
 * Fa passare il tempo. `tilt`: quanto è alzato ogni lato, da -1 a 1 (x verso destra, z verso chi gioca): la bolla va da
 * quella parte.
 */
export function flow(glass: Glass, tilt: { x: number; z: number }, delta: number, news: News): void {
  const { level } = glass;
  const target = placeOf(level.target);
  news.bump = 0;
  news.lost = news.merged = false;
  glass.rest += Math.min(delta, 0.1);
  while (glass.rest >= STEP) {
    glass.rest -= STEP;
    for (const one of glass.bubbles) {
      const inside = Math.hypot(one.x - target.x, one.z - target.z) < RING;
      const slow = Math.exp(-(inside ? CALM : DRAG) * STEP);
      one.vx = (one.vx + tilt.x * PUSH * STEP) * slow;
      one.vz = (one.vz + tilt.z * PUSH * STEP) * slow;
      one.x += one.vx * STEP;
      one.z += one.vz * STEP;
      for (const [x1, y1, x2, y2] of level.walls)
        news.bump = Math.max(
          news.bump,
          bounce(one, x1 * CELL - WIDE / 2, y1 * CELL - DEEP / 2, x2 * CELL - WIDE / 2, y2 * CELL - DEEP / 2),
        );
      for (const axis of ['x', 'z'] as const) {
        const most = (axis === 'x' ? WIDE : DEEP) / 2 - one.r;
        if (Math.abs(one[axis]) <= most) continue;
        one[axis] = Math.sign(one[axis]) * most;
        const speed = axis === 'x' ? 'vx' : 'vz';
        news.bump = Math.max(news.bump, Math.abs(one[speed]));
        one[speed] *= -0.15;
      }
    }
    const [a, b] = glass.bubbles;
    if (a && b && Math.hypot(a.x - b.x, a.z - b.z) < a.r + b.r) {
      news.merged = true;
      const size = a.size + b.size;
      Object.assign(a, {
        x: (a.x * a.size + b.x * b.size) / size,
        z: (a.z * a.size + b.z * b.size) / size,
        vx: (a.vx * a.size + b.vx * b.size) / size,
        vz: (a.vz * a.size + b.vz * b.size) / size,
        r: BUBBLE * 1.24,
        size,
      });
      glass.bubbles.length = 1;
    }
    for (let i = glass.bubbles.length - 1; i >= 0; i--) {
      const one = glass.bubbles[i]!;
      const gone = level.vents.some((spot) => {
        const at = placeOf(spot);
        return Math.hypot(one.x - at.x, one.z - at.z) < VENT + 0.016;
      });
      if (!gone) continue;
      news.lost = true;
      glass.lost += 1;
      // Ne entra un'altra da dove era partita: se ne aveva due dentro, rientrano tutte e due.
      glass.bubbles.splice(
        i,
        1,
        ...(one.size > 1 ? level.starts.map((_, k) => born(level, k)) : [born(level, one.from)]),
      );
    }
    const only = glass.bubbles.length === 1 ? glass.bubbles[0]! : null;
    const home = only && Math.hypot(only.x - target.x, only.z - target.z) < RING * 0.62;
    glass.held = home ? glass.held + STEP : Math.max(0, glass.held - STEP * 3);
  }
}

export const done = (glass: Glass): boolean => glass.held >= HOLD;

/** La strada più corta fra due caselle, senza attraversare pareti né sfiati. Vuota se non c'è. */
export function route(level: Level, from: Spot, to: Spot): Spot[] {
  const name = ([x, y]: Spot) => x + y * GRID.across;
  const shut = new Set(level.vents.map(name));
  const before = new Map<number, Spot | null>([[name(from), null]]);
  const queue: Spot[] = [from];
  while (queue.length) {
    const at = queue.shift()!;
    if (name(at) === name(to)) {
      const path: Spot[] = [];
      for (let one: Spot | null = at; one; one = before.get(name(one))!) path.unshift(one);
      return path;
    }
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const next: Spot = [at[0] + dx, at[1] + dy];
      if (next[0] < 0 || next[1] < 0 || next[0] >= GRID.across || next[1] >= GRID.down) continue;
      if (before.has(name(next)) || shut.has(name(next))) continue;
      const blocked = level.walls.some(([x1, y1, x2, y2]) =>
        dx
          ? x1 === x2 && x1 === Math.max(at[0], next[0]) && y1 <= at[1] && y2 > at[1]
          : y1 === y2 && y1 === Math.max(at[1], next[1]) && x1 <= at[0] && x2 > at[0],
      );
      if (blocked) continue;
      before.set(name(next), at);
      queue.push(next);
    }
  }
  return [];
}
