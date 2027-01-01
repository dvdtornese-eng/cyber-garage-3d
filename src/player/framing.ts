// Chi parla, inquadrato dal petto in su, di tre quarti: testa intera, occhi al terzo alto,
// persona al centro della parte di schermo che il riquadro del dialogo (a destra) lascia libera.

import type { Vec3 } from '../contracts';

/** Obiettivo stretto, da ritratto: il grandangolo deforma i visi. */
const PORTRAIT_FOV = 35;
/** Metri inquadrati in altezza. */
const SEEN = 1.1;
/** Dall'osso della testa agli occhi. */
const EYES = 0.12;
/** Di quanto la camera sta sopra il punto che guarda. */
const LIFT = 0.08;
/** Altezza degli occhi sullo schermo, da -1 (basso) a 1 (alto). */
const EYE_LINE = 1 / 3;
/** Quanto prende il riquadro a destra, margine compreso, in pixel. */
const PANEL = 451;
const FAR = SEEN / (2 * Math.tan((PORTRAIT_FOV * Math.PI) / 360));
/** Di quanto la camera può stare di lato rispetto al viso: prima il tre quarti, poi il resto. */
const TURNS = [0.45, -0.45, 0.75, -0.75, 0.15, -0.15, 1.1, -1.1, 1.45, -1.45];
const DISTANCES = [FAR, 1.25, 0.95, 0.75];

export interface Framing {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

/** Da che parte, rispetto a dove guarda chi parla, e da quanto lontano. */
export interface Shot {
  turn: number;
  distance: number;
}

export const blankFraming = (): Framing => ({ position: [0, 0, 0], target: [0, 0, 0], fov: PORTRAIT_FOV });

/** Larghezza e altezza dello schermo in pixel; `wide` è l'obiettivo di quando si cammina. */
export interface Screen {
  width: number;
  height: number;
  wide: number;
}

/** Scrive in `out` dove mettere la camera. `heading`: dove guarda chi parla. */
export function frameSpeaker(
  out: Framing,
  head: Vec3,
  heading: number,
  { turn, distance }: Shot,
  { width, height, wide }: Screen,
): Framing {
  // Se si è vicini si allarga l'obiettivo, così l'inquadratura resta la stessa.
  const fov = Math.min(wide, (Math.atan(SEEN / 2 / distance) * 360) / Math.PI);
  const halfHeight = distance * Math.tan((fov * Math.PI) / 360);
  const halfWidth = (halfHeight * width) / height;
  // Il centro della parte libera, da -1 (sinistra) a 1 (destra).
  const across = -Math.min(0.5, PANEL / width);
  const angle = heading + turn;
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  const pitch = Math.atan(LIFT / distance);
  const flat = Math.cos(pitch);
  const rise = Math.sin(pitch);
  // La camera guarda accanto e sotto gli occhi, così che finiscano al loro posto sullo schermo.
  const aside = across * halfWidth;
  const below = EYE_LINE * halfHeight;
  const x = head[0] - cos * aside + sin * rise * below;
  const y = head[1] + EYES - flat * below;
  const z = head[2] + sin * aside + cos * rise * below;
  out.target[0] = x;
  out.target[1] = y;
  out.target[2] = z;
  out.position[0] = x + sin * flat * distance;
  out.position[1] = y + rise * distance;
  out.position[2] = z + cos * flat * distance;
  out.fov = fov;
  return out;
}

/**
 * La prima posizione da cui il viso si vede: dentro le pareti e con niente in mezzo.
 * `clear` dice se dal punto proposto si arriva al viso.
 */
export function chooseShot(
  head: Vec3,
  heading: number,
  screen: Screen,
  clear: (position: Vec3, eyes: Vec3) => boolean,
): Shot {
  const trial = blankFraming();
  const eyes: Vec3 = [head[0], head[1] + EYES, head[2]];
  for (const distance of DISTANCES)
    for (const turn of TURNS) {
      const shot = { turn, distance };
      if (clear(frameSpeaker(trial, head, heading, shot, screen).position, eyes)) return shot;
    }
  // Chiuso da ogni parte: si resta di tre quarti, vicini.
  return { turn: TURNS[0]!, distance: DISTANCES.at(-1)! };
}
