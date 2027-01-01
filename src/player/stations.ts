// Vicino a una postazione lo sguardo si sposta un poco verso di lei: si capisce che lì si può fare qualcosa.

import type { InteractableDefinition, Vec3 } from '../contracts';

/** Di quanto lo sguardo va verso la postazione, al massimo. */
const LEAN = 0.24;
/** Altezza guardata: un poco sotto il cartellino. */
const HEIGHT = 1.1;

export interface Glance {
  /** 0 nessuna postazione davanti. */
  weight: number;
  /** Il punto guardato; resta quello dell'ultima anche mentre lo sguardo torna. */
  target: [number, number, number];
}

/**
 * La postazione davanti a chi sta in `at` con la camera rivolta verso `yaw`.
 * `open`: le sue condizioni valgono. Scrive in `out`: si chiama a ogni fotogramma.
 */
export function glance(
  out: Glance,
  stations: readonly InteractableDefinition[],
  at: Vec3,
  yaw: number,
  open: (station: InteractableDefinition) => boolean,
): Glance {
  out.weight = 0;
  for (const station of stations) {
    const dx = station.position[0] - at[0];
    const dz = station.position[2] - at[2];
    const distance = Math.hypot(dx, dz);
    if (distance >= station.radius || station.availability !== 'ready' || station.secret) continue;
    // Conta ciò che si ha davanti; da molto vicino, comunque.
    const facing = distance < 0.4 ? 1 : Math.max(0, (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / distance);
    const near = Math.min(1, (station.radius - distance) / (station.radius * 0.5));
    const weight = LEAN * facing * near;
    if (weight <= out.weight || !open(station)) continue;
    out.weight = weight;
    out.target[0] = station.position[0];
    out.target[1] = at[1] + Math.min(station.labelHeight ?? HEIGHT, HEIGHT);
    out.target[2] = station.position[2];
  }
  return out;
}
