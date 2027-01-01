// Arrivando dove sta già qualcuno (il banco di chi ci sta lavorando) ci si mette di fianco, non addosso.

import type { Point } from './collision';

/** Più vicino di così, ci si sta addosso. */
export const ELBOW = 0.6;

/** Dove provare, in ordine: di lato, un po' più in là, poi indietro. Ogni voce è [lato, avanti]. */
const SPOTS = [
  [0.7, 0],
  [-0.7, 0],
  [1.1, 0],
  [-1.1, 0],
  [0, -0.8],
  [0.7, -0.6],
  [-0.7, -0.6],
] as const;

/** Sposta `point` accanto a chi c'è già, se trova posto. Dice se l'ha spostato. */
export function aside(
  point: Point,
  heading: number,
  people: readonly (readonly [number, number, number])[],
  free: (x: number, z: number) => boolean,
): boolean {
  const crowded = (x: number, z: number) => people.some(([px, , pz]) => Math.hypot(px - x, pz - z) < ELBOW);
  if (!crowded(point.x, point.z)) return false;
  const sin = Math.sin(heading);
  const cos = Math.cos(heading);
  for (const [side, ahead] of SPOTS) {
    const x = point.x + side * cos + ahead * sin;
    const z = point.z - side * sin + ahead * cos;
    if (crowded(x, z) || !free(x, z)) continue;
    point.x = x;
    point.z = z;
    return true;
  }
  return false;
}
