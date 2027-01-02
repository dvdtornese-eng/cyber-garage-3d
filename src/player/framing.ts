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
/** Quanto di ciò che si inquadra può stare davanti a chi parla. */
const CLUTTER = 0.05;
/** In quante caselle per lato si divide la parte libera dello schermo. */
const CELLS = 12;
/** Più vicini di così al viso è chi parla, o ciò che tiene in mano. */
const AROUND = 0.22;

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
  /** Quanto il riquadro copre a destra, se si è misurato. */
  panel?: number | undefined;
  /** Quanto copre in basso: sul telefono il riquadro può stare sotto. */
  below?: number | undefined;
}

/**
 * Lo spazio che il riquadro lascia a chi parla. Senza misure: a destra sul largo, sotto su uno schermo in piedi.
 * `share`: quanto ci si sposta a sinistra del centro; `eyes`: altezza degli occhi (-1..1); `seen`: metri in altezza.
 */
function room({ width, height, panel, below }: Screen) {
  const low = below ?? (width < height ? height * 0.52 : 0);
  const free = Math.max(0.25, 1 - low / height);
  return {
    low,
    share: low ? 0 : Math.min(panel ? 0.7 : 0.5, (panel ?? PANEL) / width),
    // Col riquadro sotto il viso sta a metà di ciò che resta, visto un po' più da lontano.
    eyes: low ? 1 - 1.1 * free : EYE_LINE,
    seen: low ? Math.max(SEEN, 0.85 / free) : SEEN,
  };
}

/** Scrive in `out` dove mettere la camera. `heading`: dove guarda chi parla. */
export function frameSpeaker(
  out: Framing,
  head: Vec3,
  heading: number,
  { turn, distance }: Shot,
  screen: Screen,
): Framing {
  const { width, height, wide } = screen;
  const { share, eyes, seen } = room(screen);
  // Se si è vicini si allarga l'obiettivo, così l'inquadratura resta la stessa.
  const fov = Math.min(wide, (Math.atan(seen / 2 / distance) * 360) / Math.PI);
  const halfHeight = distance * Math.tan((fov * Math.PI) / 360);
  const halfWidth = (halfHeight * width) / height;
  // Il centro della parte libera, da -1 (sinistra) a 1 (destra).
  const across = -share;
  const angle = heading + turn;
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  const pitch = Math.atan(LIFT / distance);
  const flat = Math.cos(pitch);
  const rise = Math.sin(pitch);
  // La camera guarda accanto e sotto gli occhi, così che finiscano al loro posto sullo schermo.
  const aside = across * halfWidth;
  const below = eyes * halfHeight;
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
 * Quanta parte libera dello schermo (0..1) è coperta da ciò che sta davanti a chi parla.
 * `points`: superfici vicine, tre numeri l'uno.
 */
export function clutter(
  points: ArrayLike<number>,
  { position, target, fov }: Framing,
  head: Vec3,
  screen: Screen,
): number {
  const { width, height } = screen;
  const [px, py, pz] = position;
  let [fx, fy, fz] = [target[0] - px, target[1] - py, target[2] - pz];
  const long = Math.hypot(fx, fy, fz);
  [fx, fy, fz] = [fx / long, fy / long, fz / long];
  const flat = Math.hypot(fx, fz);
  // Destra e alto della camera.
  const [rx, rz] = [-fz / flat, fx / flat];
  const [ux, uy, uz] = [-rz * fy, rz * fx - rx * fz, rx * fy];
  const front = Math.hypot(head[0] - px, head[1] - py, head[2] - pz) - AROUND;
  const half = Math.tan((fov * Math.PI) / 360);
  const { share, low } = room(screen);
  const right = 1 - 2 * share;
  const bottom = -1 + (2 * low) / height;
  const covered = new Set<number>();
  for (let i = 0; i + 2 < points.length; i += 3) {
    const [x, y, z] = [points[i]! - px, points[i + 1]! - py, points[i + 2]! - pz];
    const depth = x * fx + y * fy + z * fz;
    if (depth < 0.1 || depth > front) continue;
    const across = (x * rx + z * rz) / (depth * half * (width / height));
    const up = (x * ux + y * uy + z * uz) / (depth * half);
    if (across < -1 || across >= right || up < bottom || up >= 1) continue;
    const column = Math.floor(((across + 1) / (right + 1)) * CELLS);
    covered.add(column + CELLS * Math.floor(((up - bottom) / (1 - bottom)) * CELLS));
  }
  return covered.size / (CELLS * CELLS);
}

/**
 * La prima posizione da cui il viso si vede: dentro le pareti, con niente in mezzo e niente di grosso davanti.
 * `clear` dice se dal punto proposto si arriva al viso; `crowded` quanto è coperta l'inquadratura.
 */
export function chooseShot(
  head: Vec3,
  heading: number,
  screen: Screen,
  clear: (position: Vec3, eyes: Vec3) => boolean,
  crowded: (framing: Framing) => number = () => 0,
): Shot {
  const trial = blankFraming();
  const eyes: Vec3 = [head[0], head[1] + EYES, head[2]];
  let best: Shot | null = null;
  let least = Infinity;
  for (const distance of DISTANCES)
    for (const turn of TURNS) {
      const shot = { turn, distance };
      frameSpeaker(trial, head, heading, shot, screen);
      if (!clear(trial.position, eyes)) continue;
      const covered = crowded(trial);
      if (covered <= CLUTTER) return shot;
      if (covered < least) [best, least] = [shot, covered];
    }
  // Chiuso da ogni parte: si resta di tre quarti, vicini.
  return best ?? { turn: TURNS[0]!, distance: DISTANCES.at(-1)! };
}
