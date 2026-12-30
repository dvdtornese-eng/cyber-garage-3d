// Chi parla, inquadrato dal petto in su, di tre quarti. Il riquadro del dialogo sta a destra,
// quindi il viso resta un poco a sinistra del centro.

import type { Vec3 } from '../contracts';

/** Obiettivo stretto, da ritratto: il grandangolo deforma i visi. */
const PORTRAIT_FOV = 35;
/** Metri inquadrati in altezza. */
const SEEN = 1.05;
/** Di quanto la camera sta di lato rispetto al viso, in radianti. */
const TURN = 0.45;
/** Dall'osso della testa agli occhi. */
const EYES = 0.12;
const ASIDE = 0.2;
const CLOSEST = 0.7;

export interface Framing {
  position: Vec3;
  target: Vec3;
  fov: number;
}

/**
 * `head` e `heading`: la testa di chi parla e dove guarda.
 * `room`: quanto ci si può allontanare da lì in una direzione senza finire in un muro.
 */
export function frameSpeaker(
  head: Vec3,
  heading: number,
  room: (dx: number, dz: number) => number,
  wide: number,
): Framing {
  const [left, right] = [heading - TURN, heading + TURN].map((angle) => ({
    angle,
    free: room(Math.sin(angle), Math.cos(angle)),
  }));
  const { angle, free } = right!.free >= left!.free ? right! : left!;
  const wanted = SEEN / (2 * Math.tan((PORTRAIT_FOV * Math.PI) / 360));
  const distance = Math.max(CLOSEST, Math.min(wanted, free));
  // Se c'è poco spazio si allarga l'obiettivo, così l'inquadratura resta la stessa.
  const fov = Math.min(wide, (Math.atan(SEEN / 2 / distance) * 360) / Math.PI);
  const x = head[0] + Math.cos(angle) * ASIDE;
  const z = head[2] - Math.sin(angle) * ASIDE;
  const y = head[1] + EYES - SEEN * 0.14;
  return {
    position: [x + Math.sin(angle) * distance, y + 0.08, z + Math.cos(angle) * distance],
    target: [x, y, z],
    fov,
  };
}
