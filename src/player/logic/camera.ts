import type { AreaDefinition, Collider } from '../../contracts';

/** Frazione di avvicinamento a un bersaglio, uguale a qualunque numero di fotogrammi. */
export const damp = (rate: number, delta: number) => 1 - Math.exp(-rate * delta);

/** Differenza fra due angoli per la via più breve, in (-π, π]. */
export const angleDiff = (to: number, from: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/**
 * Molla senza rimbalzo verso un angolo: parte piano, arriva piano ed è uguale a ogni numero di fotogrammi.
 * Restituisce il nuovo angolo e la sua velocità.
 */
export function swing(
  angle: number,
  speed: number,
  to: number,
  rate: number,
  delta: number,
): [number, number] {
  const offset = angleDiff(angle, to);
  const push = speed + rate * offset;
  const decay = Math.exp(-rate * delta);
  return [to + (offset + push * delta) * decay, (speed - rate * push * delta) * decay];
}

/** Quanto prima dell'ostacolo si ferma la camera: porte e vetri sporgono dalla pianta. */
const MARGIN = 0.45;
/** Le pareti delle stanze stanno poco oltre i confini. */
const WALL = 0.05;

/** Distanza lungo il raggio (dx, dz unitario) fino all'ostacolo; Infinity se non lo tocca o si parte dentro. */
function hit(x: number, z: number, dx: number, dz: number, c: Collider): number {
  let ox = x - c.center[0];
  let oz = z - c.center[1];
  if (c.kind === 'circle') {
    const r = c.radius;
    const along = ox * dx + oz * dz;
    const d = along * along - (ox * ox + oz * oz - r * r);
    if (d < 0) return Infinity;
    const t = -along - Math.sqrt(d);
    return t >= 0 ? t : Infinity;
  }
  const cos = Math.cos(c.rotation ?? 0);
  const sin = Math.sin(c.rotation ?? 0);
  [ox, oz] = [ox * cos - oz * sin, ox * sin + oz * cos];
  [dx, dz] = [dx * cos - dz * sin, dx * sin + dz * cos];
  const hx = c.size[0] / 2;
  const hz = c.size[1] / 2;
  // Metodo delle lastre; dividere per zero dà ±Infinity, che qui va bene.
  const tx1 = (-hx - ox) / dx;
  const tx2 = (hx - ox) / dx;
  const tz1 = (-hz - oz) / dz;
  const tz2 = (hz - oz) / dz;
  const near = Math.max(Math.min(tx1, tx2), Math.min(tz1, tz2));
  const far = Math.min(Math.max(tx1, tx2), Math.max(tz1, tz2));
  return near >= 0 && near <= far ? near : Infinity;
}

/**
 * Quanto la camera può allontanarsi in orizzontale dal giocatore, nella direzione (dx, dz).
 * `area.colliders`: solo gli ostacoli alti.
 * `walls`: al chiuso non si esce dalle pareti.
 */
export function clearance(
  x: number,
  z: number,
  dx: number,
  dz: number,
  area: Pick<AreaDefinition, 'bounds' | 'colliders'>,
  walls: boolean,
): number {
  let best = Infinity;
  for (const c of area.colliders) best = Math.min(best, hit(x, z, dx, dz, c) - (c.wall ? 0 : MARGIN));
  if (walls) {
    const { min, max } = area.bounds;
    if (dx !== 0) best = Math.min(best, ((dx > 0 ? max[0] + WALL : min[0] - WALL) - x) / dx);
    if (dz !== 0) best = Math.min(best, ((dz > 0 ? max[1] + WALL : min[1] - WALL) - z) / dz);
  }
  // Mai del tutto sopra la testa: guardando a piombo l'inquadratura ruoterebbe a caso.
  return Math.max(0.3, best);
}
