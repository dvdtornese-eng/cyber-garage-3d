import type { Collider } from '../contracts';

/** Punto sul piano XZ. */
export interface Waypoint {
  x: number;
  z: number;
}

/** Da punto a segmento, sul piano. */
function toSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const length = dx * dx + dz * dz;
  const t = length > 0 ? Math.min(1, Math.max(0, ((px - ax) * dx + (pz - az) * dz) / length)) : 0;
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}

/** Vero se il segmento entra nel rettangolo centrato nell'origine (metà lati hx, hz). */
function crosses(ax: number, az: number, bx: number, bz: number, hx: number, hz: number): boolean {
  let from = 0;
  let to = 1;
  for (const [start, delta, half] of [
    [ax, bx - ax, hx],
    [az, bz - az, hz],
  ] as const) {
    if (delta === 0) {
      if (Math.abs(start) > half) return false;
      continue;
    }
    const first = (-half - start) / delta;
    const second = (half - start) / delta;
    from = Math.max(from, Math.min(first, second));
    to = Math.min(to, Math.max(first, second));
  }
  return from <= to;
}

/**
 * Distanza fra il segmento a-b e l'ostacolo: 0 se lo tocca.
 * Con a = b è la distanza di un punto. Stessa convenzione di rotazione delle collisioni del giocatore.
 */
export function distanceTo(collider: Collider, a: Waypoint, b: Waypoint = a): number {
  const [cx, cz] = collider.center;
  if (collider.kind === 'circle') return Math.max(0, toSegment(cx, cz, a.x, a.z, b.x, b.z) - collider.radius);
  const cos = Math.cos(collider.rotation ?? 0);
  const sin = Math.sin(collider.rotation ?? 0);
  // Coordinate locali della scatola.
  const ax = (a.x - cx) * cos - (a.z - cz) * sin;
  const az = (a.x - cx) * sin + (a.z - cz) * cos;
  const bx = (b.x - cx) * cos - (b.z - cz) * sin;
  const bz = (b.x - cx) * sin + (b.z - cz) * cos;
  const hx = collider.size[0] / 2;
  const hz = collider.size[1] / 2;
  if (crosses(ax, az, bx, bz, hx, hz)) return 0;
  const outside = (x: number, z: number) =>
    Math.hypot(Math.max(0, Math.abs(x) - hx), Math.max(0, Math.abs(z) - hz));
  return Math.min(
    outside(ax, az),
    outside(bx, bz),
    toSegment(-hx, -hz, ax, az, bx, bz),
    toSegment(hx, -hz, ax, az, bx, bz),
    toSegment(-hx, hz, ax, az, bx, bz),
    toSegment(hx, hz, ax, az, bx, bz),
  );
}
