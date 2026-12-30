import type { Waypoint } from './geometry';

export interface Mover extends Waypoint {
  /** Radianti: 0 guarda +Z, positivo verso +X. */
  heading: number;
}

export interface Travel {
  points: readonly Waypoint[];
  /** La prossima tappa. */
  index: number;
}

/**
 * Avanza di `distance` metri lungo il percorso, voltandosi dove va. Vero quando è arrivato.
 * Modifica `mover` e `travel`, senza creare oggetti: si può chiamare a ogni fotogramma.
 */
export function follow(mover: Mover, travel: Travel, distance: number): boolean {
  let left = distance;
  while (travel.index < travel.points.length) {
    const next = travel.points[travel.index]!;
    const dx = next.x - mover.x;
    const dz = next.z - mover.z;
    const length = Math.hypot(dx, dz);
    if (length > 1e-6) {
      mover.heading = Math.atan2(dx, dz);
      if (left < length) {
        mover.x += (dx / length) * left;
        mover.z += (dz / length) * left;
        return false;
      }
      mover.x = next.x;
      mover.z = next.z;
      left -= length;
    }
    travel.index++;
  }
  return true;
}
