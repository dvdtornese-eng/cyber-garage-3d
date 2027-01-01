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
 * `walls`: al chiuso non si esce dalle pareti. `margin`: quanto prima degli arredi ci si ferma.
 */
export function clearance(
  x: number,
  z: number,
  dx: number,
  dz: number,
  area: Pick<AreaDefinition, 'bounds' | 'colliders'>,
  walls: boolean,
  margin = MARGIN,
): number {
  let best = Infinity;
  for (const c of area.colliders) best = Math.min(best, hit(x, z, dx, dz, c) - (c.wall ? 0 : margin));
  if (walls) {
    const { min, max } = area.bounds;
    if (dx !== 0) best = Math.min(best, ((dx > 0 ? max[0] + WALL : min[0] - WALL) - x) / dx);
    if (dz !== 0) best = Math.min(best, ((dz > 0 ? max[1] + WALL : min[1] - WALL) - z) / dz);
  }
  // Mai del tutto sopra la testa: guardando a piombo l'inquadratura ruoterebbe a caso.
  return Math.max(0.3, best);
}

/** Raggi di lato con cui la camera si accorge di un ostacolo prima di trovarselo davanti, in radianti. */
const WHISKERS = [-0.55, -0.4, -0.27, -0.14, 0.14, 0.27, 0.4, 0.55];
const WIDEST = 0.68;
/** Il poco che resta fra la camera e un arredo quando proprio lo sfiora. */
const SKIN = 0.12;
/** Sotto questa distanza del giocatore si vede solo la testa: pur di arrivarci gli arredi si sfiorano. */
const ROOM = 1;

export interface Arm {
  /** Distanza a cui conviene andare. */
  soft: number;
  /** Oltre, la camera entrerebbe in qualcosa. */
  hard: number;
}

/** Quanto può stare lontana la camera che guarda verso `yaw`. Scrive in `out`: si chiama a ogni fotogramma. */
export function armLength(
  out: Arm,
  x: number,
  z: number,
  yaw: number,
  wanted: number,
  area: Pick<AreaDefinition, 'bounds' | 'colliders'>,
  walls: boolean,
): Arm {
  const dx = -Math.sin(yaw);
  const dz = -Math.cos(yaw);
  out.hard = Math.min(wanted, clearance(x, z, dx, dz, area, walls, SKIN));
  let soft = Math.min(wanted, clearance(x, z, dx, dz, area, walls));
  for (const offset of WHISKERS) {
    const free = clearance(x, z, -Math.sin(yaw + offset), -Math.cos(yaw + offset), area, walls);
    // Più il raggio è di lato, meno pesa: l'avvicinamento comincia piano e cresce.
    if (free < wanted) soft = Math.min(soft, free + ((wanted - free) * Math.abs(offset)) / WIDEST);
  }
  out.soft = Math.max(soft, Math.min(out.hard, ROOM));
  return out;
}

/** Un passo verso `arm.soft`: svelto a stringere, calmo ad allargare, mai oltre `arm.hard`. */
export const approach = (reach: number, arm: Arm, delta: number): number =>
  Math.min(arm.hard, reach + (arm.soft - reach) * damp(arm.soft < reach ? 12 : 3, delta));

export interface CloseUp {
  /** Altezza della camera sopra lo sguardo. */
  lift: number;
  /** Di quanto il punto guardato va avanti e giù. */
  push: number;
  drop: number;
  /** Di quanto camera e punto guardato si spostano di lato: si guarda da sopra la spalla. */
  side: number;
  /** Gradi in più di obiettivo. */
  widen: number;
}

/** Sotto questa distanza, se è un ostacolo a imporla, l'inquadratura cambia. */
const SNUG = 1.9;
const SNUGGEST = 0.4;
const PRESSED = { lift: 1, push: 1.9, drop: 0.45, side: 0.24, widen: 16 };

/**
 * Con le spalle al muro non c'è spazio per stare dietro: salire soltanto porta a guardare il giocatore a piombo.
 * La camera allora si abbassa, si sposta sopra la spalla e guarda avanti nella stanza.
 * `reach` e `free`: dove la camera è arrivata e dove sarebbe senza ostacoli. Scrive in `out`.
 */
export function closeUp(out: CloseUp, reach: number, free: number, lift: number): CloseUp {
  const tight = Math.min(1, Math.max(0, (Math.min(free, SNUG) - reach) / (SNUG - SNUGGEST)));
  // Comincia piano, così lo sfiorare un arredo non si nota.
  const t = tight * tight * (3 - 2 * tight);
  out.lift = lift + (Math.min(lift, PRESSED.lift) - lift) * t;
  out.push = PRESSED.push * t;
  out.drop = PRESSED.drop * t;
  out.side = PRESSED.side * t;
  out.widen = PRESSED.widen * t;
  return out;
}

/** Quanto si resta davanti a una parete. */
const FACE = 0.12;

/**
 * Quale parte del segmento dal giocatore (x, z) alla camera (tx, tz) si può percorrere senza attraversare
 * una parete, da 0 a 1. Vale per ogni parete, anche quella che non si vede o che è più bassa dello sguardo.
 */
export function insideWalls(
  x: number,
  z: number,
  tx: number,
  tz: number,
  walls: readonly Collider[],
): number {
  const length = Math.hypot(tx - x, tz - z);
  if (length < 1e-3) return 1;
  let free = length;
  for (const wall of walls)
    free = Math.min(free, hit(x, z, (tx - x) / length, (tz - z) / length, wall) - FACE);
  return Math.max(0, free) / length;
}
