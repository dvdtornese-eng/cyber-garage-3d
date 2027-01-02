// L'ombra si confronta con la sagoma disegnata in piccolo, non con gli angoli: un oggetto simmetrico ha
// più posizioni giuste e valgono tutte. Lampada lontana: l'ombra è la vista dell'oggetto dal davanti.

import { buildShape, type Part, type Shape } from './objects';

export interface Pose {
  /** Giro sul sostegno e inclinazione verso chi guarda, in gradi. */
  yaw: number;
  tilt: number;
}
export interface Level {
  shape: Shape;
  /** Con un asse solo il sostegno gira e non si inclina. */
  axes: 1 | 2;
  /** Errore concesso, in gradi. */
  slack: number;
  target: Pose;
  start: Pose;
}

export const LEVELS: readonly Level[] = [
  { shape: 'propeller', axes: 1, slack: 12, target: { yaw: 55, tilt: 0 }, start: { yaw: -5, tilt: 0 } },
  { shape: 'mug', axes: 1, slack: 9, target: { yaw: 40, tilt: 0 }, start: { yaw: 150, tilt: 0 } },
  { shape: 'gear', axes: 2, slack: 12, target: { yaw: 50, tilt: 30 }, start: { yaw: 0, tilt: -40 } },
  { shape: 'byte', axes: 2, slack: 9, target: { yaw: 80, tilt: 20 }, start: { yaw: -20, tilt: -30 } },
  { shape: 'seat', axes: 2, slack: 8, target: { yaw: 35, tilt: 25 }, start: { yaw: -110, tilt: -20 } },
  { shape: 'bike', axes: 2, slack: 7, target: { yaw: 65, tilt: 45 }, start: { yaw: 0, tilt: 0 } },
];

export const TILT_MAX = 80;
/** Lato del disegnino che si confronta. */
export const GRID = 64;
/** Quanto l'ombra deve restare nella sagoma, in secondi. */
export const HOLD = 0.5;

/** I triangoli di un oggetto, tre vertici per volta, e quanto sporge dal centro. */
export interface Solid {
  corners: Float32Array;
  reach: number;
}

export function solidOf(parts: readonly Part[]): Solid {
  const corners: number[] = [];
  let reach = 0;
  for (const { geometry } of parts) {
    const position = geometry.getAttribute('position');
    const index = geometry.index;
    const count = index ? index.count : position.count;
    for (let i = 0; i < count; i++) {
      const at = index ? index.getX(i) : i;
      const x = position.getX(at);
      const y = position.getY(at);
      const z = position.getZ(at);
      corners.push(x, y, z);
      reach = Math.max(reach, Math.hypot(x, y, z));
    }
  }
  return { corners: new Float32Array(corners), reach: reach * 1.03 };
}

export const solid = (shape: Shape): Solid => {
  const parts = buildShape(shape);
  const made = solidOf(parts);
  for (const { geometry } of parts) geometry.dispose();
  return made;
};

/**
 * I vertici sul muro, in caselle di un quadrato di lato `size` (x a destra, y in giù): prima il giro sul
 * sostegno, poi l'inclinazione. `flat` è lungo due terzi dei vertici e si riusa.
 */
export function project(
  { corners, reach }: Solid,
  { yaw, tilt }: Pose,
  size: number,
  flat: Float32Array,
): void {
  const a = (yaw * Math.PI) / 180;
  const b = (tilt * Math.PI) / 180;
  const sa = Math.sin(a);
  const ca = Math.cos(a);
  const sb = Math.sin(b);
  const cb = Math.cos(b);
  const scale = size / (2 * reach);
  for (let i = 0, j = 0; i < corners.length; i += 3, j += 2) {
    const x = corners[i]!;
    const y = corners[i + 1]!;
    const z = corners[i + 2]!;
    const depth = -x * sa + z * ca;
    flat[j] = size / 2 + (x * ca + z * sa) * scale;
    flat[j + 1] = size / 2 - (y * cb - depth * sb) * scale;
  }
}

/** Riempie le caselle coperte dai triangoli: 1 in ombra, 0 in luce. */
export function fill(flat: Float32Array, size: number, mask: Uint8Array): void {
  mask.fill(0);
  for (let t = 0; t + 5 < flat.length; t += 6) {
    const ax = flat[t]!;
    const ay = flat[t + 1]!;
    const bx = flat[t + 2]!;
    const by = flat[t + 3]!;
    const cx = flat[t + 4]!;
    const cy = flat[t + 5]!;
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (area === 0) continue;
    const turn = area > 0 ? 1 : -1;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
    const x1 = Math.min(size - 1, Math.ceil(Math.max(ax, bx, cx)));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy)));
    const y1 = Math.min(size - 1, Math.ceil(Math.max(ay, by, cy)));
    for (let row = y0; row <= y1; row++) {
      const y = row + 0.5;
      for (let col = x0; col <= x1; col++) {
        const x = col + 0.5;
        if (
          turn * ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) >= 0 &&
          turn * ((cx - bx) * (y - by) - (cy - by) * (x - bx)) >= 0 &&
          turn * ((ax - cx) * (y - cy) - (ay - cy) * (x - cx)) >= 0
        )
          mask[row * size + col] = 1;
      }
    }
  }
}

/** Quanto due ombre non coincidono: 0 uguali, 1 senza niente in comune. */
export function mismatch(a: Uint8Array, b: Uint8Array): number {
  let apart = 0;
  let any = 0;
  for (let i = 0; i < a.length; i++) {
    apart += a[i]! ^ b[i]!;
    any += a[i]! | b[i]!;
  }
  return any ? apart / any : 0;
}

/** La sagoma di un livello e il modo di dire quanto ci si è vicini. «Senza fretta» raddoppia l'errore concesso. */
export function createJudge(level: Level, calm: boolean, shape: Solid = solid(level.shape)) {
  const flat = new Float32Array((shape.corners.length / 3) * 2);
  const mask = new Uint8Array(GRID * GRID);
  const draw = (pose: Pose, into: Uint8Array) => {
    project(shape, pose, GRID, flat);
    fill(flat, GRID, into);
  };
  const goal = new Uint8Array(GRID * GRID);
  draw(level.target, goal);
  const off = (pose: Pose) => {
    draw(pose, mask);
    return mismatch(mask, goal);
  };
  // Il limite è quanto cambia l'ombra di quell'oggetto sbagliando dell'errore concesso.
  const slack = level.slack * (calm ? 2 : 1);
  const { yaw, tilt } = level.target;
  const near: Pose[] = [
    { yaw: yaw - slack, tilt },
    { yaw: yaw + slack, tilt },
  ];
  if (level.axes === 2) near.push({ yaw, tilt: tilt - slack }, { yaw, tilt: tilt + slack });
  const limit = near.reduce((sum, pose) => sum + off(pose), 0) / near.length;
  return { limit, off, fits: (pose: Pose) => off(pose) <= limit };
}

/** Da -180 (escluso) a 180. */
export const wrap = (degrees: number): number => 180 - ((((180 - degrees) % 360) + 360) % 360);

/** L'asse da girare per primo: quello più lontano dalla posa pensata. */
export const worstAxis = ({ target, axes }: Level, pose: Pose): 'yaw' | 'tilt' =>
  axes === 2 && Math.abs(pose.tilt - target.tilt) > Math.abs(wrap(pose.yaw - target.yaw)) ? 'tilt' : 'yaw';

/**
 * Dove scivola l'oggetto a livello vinto, perché l'ombra riempia la sagoma: la posa pensata, o la gemella
 * più vicina di un oggetto simmetrico, cercata a passi sempre più corti.
 */
export function settle({ target, slack, axes }: Level, pose: Pose, off: (pose: Pose) => number): Pose {
  const close = slack * 3;
  if (Math.abs(wrap(pose.yaw - target.yaw)) <= close && Math.abs(pose.tilt - target.tilt) <= close)
    return { ...target };
  let best = { ...pose };
  let least = off(best);
  for (const step of [8, 4, 2, 1]) {
    let moved = true;
    while (moved && least > 0) {
      moved = false;
      for (const [yaw, tilt] of [
        [step, 0],
        [-step, 0],
        [0, step],
        [0, -step],
      ] as const) {
        if (tilt && axes === 1) continue;
        const next = { yaw: wrap(best.yaw + yaw), tilt: best.tilt + tilt };
        const value = off(next);
        if (value >= least) continue;
        best = next;
        least = value;
        moved = true;
      }
    }
  }
  return best;
}
