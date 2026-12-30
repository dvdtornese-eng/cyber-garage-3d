// Volo del drone nella gabbia: un giro chiuso che passa dentro i quattro anelli.

import { CatmullRomCurve3, Vector3 } from 'three';

/** Anelli di scripts/stanze/droni.py: centro e direzione in cui si attraversano, da x verso -z. */
export const HOOPS = [
  { at: [3, 1.75, 1.7], turn: 0.35 },
  { at: [5.5, 2.5, 1.2], turn: 1.35 },
  { at: [4.9, 1.6, -1.7], turn: 2.75 },
  { at: [2.4, 2.75, -1.5], turn: 3.75 },
] as const;
export const HOOP_RADIUS = 0.62;
/** Secondi per un giro. */
export const LAP = 17;

/** Prima, dentro e dopo ogni anello: così lo si attraversa dritti. */
export const route = new CatmullRomCurve3(
  HOOPS.flatMap(({ at: [x, y, z], turn }) =>
    [-0.55, 0, 0.55].map((d) => new Vector3(x + d * Math.cos(turn), y, z - d * Math.sin(turn))),
  ),
  true,
  'centripetal',
);

export interface Flight {
  readonly position: Vector3;
  heading: number;
  /** Inclinazione in curva e in avanti. */
  roll: number;
  pitch: number;
}
export const createFlight = (): Flight => ({ position: new Vector3(), heading: 0, roll: 0, pitch: 0 });

const before = new Vector3();
const after = new Vector3();

export function flyAt(time: number, flight: Flight): Flight {
  const u = (time / LAP) % 1;
  const step = 0.012;
  route.getPointAt(u, flight.position);
  route.getPointAt((u + 1 - step) % 1, before);
  route.getPointAt((u + step) % 1, after);
  // Il davanti del drone guarda verso -z.
  flight.heading = Math.atan2(before.x - after.x, before.z - after.z);
  const first = Math.atan2(before.x - flight.position.x, before.z - flight.position.z);
  const second = Math.atan2(flight.position.x - after.x, flight.position.z - after.z);
  const bend = Math.atan2(Math.sin(second - first), Math.cos(second - first));
  flight.roll = Math.max(-0.45, Math.min(0.45, bend * 1.6));
  flight.pitch = -0.14;
  return flight;
}
