/**
 * Camminare in mezzo agli altri: nessuno passa dentro un altro. Chi ha davanti qualcuno gli gira
 * attorno tenendo la destra; se non c'è posto aspetta, e dopo un po' cerca un'altra strada o si tira
 * indietro. Logica pura, senza grafica: le posizioni si modificano sul posto.
 */
import type { RoutineStep } from '../../contracts';
import { advance, headingTo, type Planner, type Walker } from './routine';

/** Distanza minima fra i centri di due persone, e fra una persona e il giocatore. */
export const NPC_GAP = 0.62;
export const PLAYER_GAP = 0.68;
/** Quanto avanti si guarda per scansarsi prima di arrivare addosso. */
const LOOK_AHEAD = 0.9;
/** Passo più lungo calcolato in un colpo: chi è fuori vista si aggiorna di rado. */
const SUBSTEP = 0.1;
/** Dopo quanto, fermi, si cerca un'altra strada e dopo quanto ci si tira indietro. */
const REPLAN = 0.9;
const GIVE_WAY = 2.2;
const RETREAT = 1.1;

/** Un corpo da non attraversare. */
export interface Body {
  x: number;
  z: number;
  gap: number;
}

export interface Steps {
  /** Secondi passati fermi davanti a qualcuno. */
  blocked: number;
  /** Secondi che restano da passare a tirarsi indietro. */
  retreat: number;
  /** Ci si è scostati dalla strada calcolata. */
  strayed: boolean;
}

export const newSteps = (): Steps => ({ blocked: 0, retreat: 0, strayed: false });

/** Come si sta nel mondo: ciò che è libero da muri e arredi, e le strade. */
export interface Ground {
  isFree(point: { x: number; z: number }): boolean;
  plan: Planner;
  /** Una strada che gira attorno a chi è fermo, se c'è. */
  around?(walker: Walker, to: { x: number; z: number }, people: readonly Body[]): Walker['path'];
}

const rad = (degrees: number) => (degrees * Math.PI) / 180;
/** Angoli da provare, positivi a destra. Con la via libera si va dritti. */
const CLEAR_WAY = [0, 30, 60, -30, 90, -60, -90].map(rad);
const SOMEONE_AHEAD = [35, 60, 90, -35, -60, -90, 0].map(rad);
const AWAY = [0, 45, -45, 90, -90].map(rad);

/** Si può fare il passo: nessuno più vicino del dovuto, a meno che ci si stia allontanando. */
export function clearOf(
  fromX: number,
  fromZ: number,
  x: number,
  z: number,
  people: readonly Body[],
): boolean {
  for (const other of people) {
    const next = Math.hypot(x - other.x, z - other.z);
    if (next < other.gap && next < Math.hypot(fromX - other.x, fromZ - other.z) - 1e-6) return false;
  }
  return true;
}

/** Chi sta sulla strada, entro `LOOK_AHEAD` metri nella direzione (dx, dz). */
function ahead(x: number, z: number, dx: number, dz: number, people: readonly Body[]): Body | null {
  for (const other of people) {
    const along = (other.x - x) * dx + (other.z - z) * dz;
    if (along <= 0 || along > LOOK_AHEAD) continue;
    if (Math.abs((other.x - x) * dz - (other.z - z) * dx) < other.gap * 0.9) return other;
  }
  return null;
}

/** Un passo lungo `length` verso `heading`, girando di lato se serve. Vero se ci si è mossi. */
function move(
  walker: Walker,
  heading: number,
  length: number,
  angles: readonly number[],
  people: readonly Body[],
  ground: Ground,
  trusted: boolean,
): boolean {
  // Chi parte da dentro un mobile (il posto a sedere) deve poterne uscire.
  const inFurniture = !ground.isFree(walker);
  for (const angle of angles) {
    const way = heading - angle;
    const point = { x: walker.x + Math.sin(way) * length, z: walker.z + Math.cos(way) * length };
    if (!clearOf(walker.x, walker.z, point.x, point.z, people)) continue;
    // La strada calcolata passa anche dove l'ultimo passo entra in un mobile.
    if (!inFurniture && !(trusted && angle === 0) && !ground.isFree(point)) continue;
    walker.x = point.x;
    walker.z = point.z;
    walker.heading = way;
    return true;
  }
  return false;
}

const before: Pick<Walker, 'x' | 'z' | 'heading' | 'animation' | 'index' | 'elapsed' | 'rise' | 'next'> & {
  path: Walker['path'];
} = { x: 0, z: 0, heading: 0, animation: 'idle', index: 0, elapsed: 0, rise: 0, next: 0, path: null };

const copy = (to: typeof before, from: typeof before) => {
  to.x = from.x;
  to.z = from.z;
  to.heading = from.heading;
  to.animation = from.animation;
  to.index = from.index;
  to.elapsed = from.elapsed;
  to.rise = from.rise;
  to.next = from.next;
  to.path = from.path;
};

/** Fra i due punti non c'è niente. */
function straight(from: { x: number; z: number }, to: { x: number; z: number }, ground: Ground): boolean {
  const parts = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 0.2);
  for (let i = 1; i <= parts; i++) {
    const t = i / parts;
    if (!ground.isFree({ x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t })) return false;
  }
  return true;
}

function substep(
  walker: Walker,
  state: Steps,
  routine: readonly RoutineStep[],
  seconds: number,
  people: readonly Body[],
  ground: Ground,
): void {
  // Dopo essersi scostati, se la tappa non è più in linea d'aria la strada si ricalcola da qui.
  if (state.strayed) {
    const to = walker.path?.[walker.next];
    if (to && !straight(walker, to, ground)) walker.path = null;
    state.strayed = false;
  }
  copy(before, walker);
  advance(walker, routine, seconds, ground.plan);
  const dx = walker.x - before.x;
  const dz = walker.z - before.z;
  const length = Math.hypot(dx, dz);
  if (length < 1e-6) {
    state.blocked = 0;
    return;
  }
  const blocker = ahead(before.x, before.z, dx / length, dz / length, people);
  if (!blocker && clearOf(before.x, before.z, walker.x, walker.z, people)) {
    state.blocked = 0;
    return;
  }
  // La routine torna dov'era: ci si muove a mano, e le tappe restano quelle.
  copy(walker, before);
  const path = walker.path;
  const to = path?.[walker.next];
  // Una tappa intermedia occupata da qualcuno si salta, se si può tirare dritto alla successiva.
  if (
    to &&
    walker.next < path!.length - 1 &&
    straight(walker, path![walker.next + 1]!, ground) &&
    people.some((other) => Math.hypot(to.x - other.x, to.z - other.z) < other.gap)
  )
    walker.next++;
  walker.animation = 'walk';
  const heading = headingTo(dx, dz);
  if (move(walker, heading, length, blocker ? SOMEONE_AHEAD : CLEAR_WAY, people, ground, true)) {
    state.strayed = true;
    // Girare in tondo attorno a chi è fermo sulla meta non è avanzare.
    state.blocked = Math.max(0, state.blocked - seconds / 2);
    return;
  }
  walker.animation = 'idle';
  const waited = state.blocked;
  state.blocked += seconds;
  const goal = walker.path?.at(-1);
  if (goal && waited < REPLAN && state.blocked >= REPLAN) {
    const route = ground.around?.(walker, goal, people);
    if (route) {
      walker.path = route;
      walker.next = 0;
    }
  }
  if (state.blocked >= GIVE_WAY) {
    state.blocked = 0;
    state.retreat = RETREAT;
  }
}

/** Il più vicino: è da lui che ci si allontana. */
export function nearest(x: number, z: number, people: readonly Body[]): Body | null {
  let best: Body | null = null;
  for (const other of people)
    if (!best || Math.hypot(x - other.x, z - other.z) < Math.hypot(x - best.x, z - best.z)) best = other;
  return best;
}

/** Un passo via da `from`, restando fuori da muri, arredi e altre persone. */
export function stepAway(
  walker: Walker,
  from: { x: number; z: number },
  length: number,
  people: readonly Body[],
  ground: Ground,
): boolean {
  const heading = headingTo(walker.x - from.x, walker.z - from.z);
  return move(walker, heading, length, AWAY, people, ground, false);
}

/** Porta avanti la routine di chi sta camminando, o aspettando di farlo, fra le altre persone. */
export function walkAmong(
  walker: Walker,
  state: Steps,
  routine: readonly RoutineStep[],
  seconds: number,
  people: readonly Body[],
  ground: Ground,
): void {
  for (let left = seconds; left > 1e-9; left -= SUBSTEP) {
    const time = Math.min(SUBSTEP, left);
    if (state.retreat <= 0) {
      substep(walker, state, routine, time, people, ground);
      continue;
    }
    state.retreat -= time;
    const other = nearest(walker.x, walker.z, people);
    const facing = walker.heading;
    const moved = !!other && stepAway(walker, other, time * 0.7, people, ground);
    walker.animation = moved ? 'walk' : 'idle';
    // Si indietreggia guardando chi passa.
    if (moved) walker.heading = facing;
    // Finito, la strada si ricalcola da qui.
    if (state.retreat <= 0) walker.path = null;
  }
}
