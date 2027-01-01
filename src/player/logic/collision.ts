import type { AreaDefinition, Collider } from '../../contracts';

export const PLAYER_RADIUS = 0.35;
/** L'ingombro di una persona del posto. */
export const PERSON_RADIUS = 0.28;

/** Punto sul piano XZ, modificato sul posto: niente oggetti nuovi a ogni fotogramma. */
export interface Point {
  x: number;
  z: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function pushOut(point: Point, collider: Collider, radius: number): boolean {
  const dx = point.x - collider.center[0];
  const dz = point.z - collider.center[1];
  if (collider.kind === 'circle') {
    const distance = Math.hypot(dx, dz);
    const min = collider.radius + radius;
    if (distance >= min - 1e-6) return false;
    // Al centro esatto non c'è una direzione: si esce verso +Z.
    const nx = distance > 0 ? dx / distance : 0;
    const nz = distance > 0 ? dz / distance : 1;
    point.x = collider.center[0] + nx * min;
    point.z = collider.center[1] + nz * min;
    return true;
  }
  // Coordinate locali della scatola (stessa convenzione di rotation.y in three.js).
  const cos = Math.cos(collider.rotation ?? 0);
  const sin = Math.sin(collider.rotation ?? 0);
  const x = dx * cos - dz * sin;
  const z = dx * sin + dz * cos;
  const hx = collider.size[0] / 2;
  const hz = collider.size[1] / 2;
  let ox = x - clamp(x, -hx, hx);
  let oz = z - clamp(z, -hz, hz);
  const distance = Math.hypot(ox, oz);
  if (distance >= radius - 1e-6) return false;
  let px = x;
  let pz = z;
  if (distance > 0) {
    ox /= distance;
    oz /= distance;
    px += ox * (radius - distance);
    pz += oz * (radius - distance);
  } else if (hx - Math.abs(x) < hz - Math.abs(z)) px = (x < 0 ? -1 : 1) * (hx + radius);
  else pz = (z < 0 ? -1 : 1) * (hz + radius);
  point.x = collider.center[0] + px * cos + pz * sin;
  point.z = collider.center[1] - px * sin + pz * cos;
  return true;
}

/**
 * Sposta il cerchio fuori dagli ostacoli e dentro i confini; spingendo lungo la normale si scivola.
 * Non si attraversa nulla finché un passo è più corto del raggio (5,5 m/s × 0,05 s = 0,28 m).
 */
export function resolve(
  point: Point,
  area: Pick<AreaDefinition, 'bounds' | 'colliders'>,
  radius = PLAYER_RADIUS,
  /** Ostacoli che in questo momento si scavalcano o si passano sotto. */
  passable?: (collider: Collider) => boolean,
): void {
  const { min, max } = area.bounds;
  // Più passate: negli angoli uscire da un ostacolo può far entrare in un altro.
  for (let pass = 0; pass < 6; pass++) {
    let moved = false;
    for (const collider of area.colliders)
      if (!passable?.(collider)) moved = pushOut(point, collider, radius) || moved;
    point.x = clamp(point.x, min[0] + radius, max[0] - radius);
    point.z = clamp(point.z, min[1] + radius, max[1] - radius);
    if (!moved) return;
  }
}

/**
 * Nessuno si attraversa: il giocatore resta fuori dalle persone, scivolando loro attorno.
 * `people`: le posizioni (x, altezza, z); chi non c'è vale `null`.
 */
export function keepApart(
  point: Point,
  people: readonly (readonly [number, number, number] | null)[],
): boolean {
  const gap = PLAYER_RADIUS + PERSON_RADIUS;
  let moved = false;
  for (const person of people) {
    if (!person) continue;
    const dx = point.x - person[0];
    const dz = point.z - person[2];
    const distance = Math.hypot(dx, dz);
    if (distance >= gap) continue;
    point.x = person[0] + (distance > 0 ? dx / distance : 0) * gap;
    point.z = person[2] + (distance > 0 ? dz / distance : 1) * gap;
    moved = true;
  }
  return moved;
}
