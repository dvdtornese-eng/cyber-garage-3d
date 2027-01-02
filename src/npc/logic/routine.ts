import type { CharacterAnimation, NpcDefinition, Pose, RoutineStep } from '../../contracts';
import type { Navigator, Waypoint } from '../../navigation';

/** Passo di un personaggio, in metri al secondo. */
export const WALK_SPEED = 1.2;
/** Secondi per alzarsi: chi era seduto si rimette in piedi prima di partire, senza scivolare sul posto. */
export const RISE = 0.6;

export interface Walker {
  x: number;
  z: number;
  /** Radianti: 0 guarda +Z, positivo verso +X. */
  heading: number;
  animation: CharacterAnimation;
  /** Passo della routine in corso. */
  index: number;
  /** Secondi già trascorsi in una sosta. */
  elapsed: number;
  /** Secondi che mancano per essere in piedi. */
  rise: number;
  /** Passo di chi cammina, se non è quello di tutti. */
  speed?: number;
  /** Tappe del cammino in corso, se calcolate, e la prossima da raggiungere. */
  path: readonly Waypoint[] | null;
  next: number;
}

/**
 * Come arrivare da un punto a un altro. `exact`: alla meta ci si ferma a fare qualcosa (ci si siede, si
 * lavora al banco), quindi si finisce proprio lì anche se è dentro un mobile o a ridosso.
 */
export type Planner = (from: Waypoint, to: Waypoint, exact: boolean) => readonly Waypoint[];

/** Percorso vero, intorno a muri e arredi. Chi va a fermarsi in un posto fa l'ultimo passo fin lì. */
export const plannerFor =
  (navigator: Pick<Navigator, 'findPath'>): Planner =>
  (from, to, exact) => {
    const route = navigator.findPath(from, to);
    if (exact && !route.complete) route.points.push({ x: to.x, z: to.z });
    return route.points;
  };

export const headingTo = (dx: number, dz: number): number => Math.atan2(dx, dz);

export function createWalker(npc: Pick<NpcDefinition, 'start' | 'routine'>, plan?: Planner): Walker {
  const walker: Walker = {
    x: npc.start.position[0],
    z: npc.start.position[2],
    heading: npc.start.heading,
    animation: 'idle',
    index: 0,
    elapsed: 0,
    rise: 0,
    path: null,
    next: 0,
  };
  advance(walker, npc.routine, 0, plan);
  return walker;
}

/**
 * Porta avanti la routine di `seconds` secondi. Modifica `walker`; crea un percorso solo quando comincia
 * un cammino. Senza `plan` si va in linea retta.
 */
export function advance(
  walker: Walker,
  routine: readonly RoutineStep[],
  seconds: number,
  plan?: Planner,
): void {
  if (routine.length === 0) return;
  let left = seconds;
  // Il limite evita un giro senza fine con una routine fatta solo di passi lunghi zero.
  let stalled = 0;
  while (stalled <= routine.length) {
    const before = left;
    const step = routine[walker.index % routine.length]!;
    if (step.kind === 'walk') {
      if (walker.rise > 0) {
        walker.animation = 'idle';
        const up = Math.min(left, walker.rise);
        walker.rise -= up;
        left -= up;
        if (walker.rise > 0) return;
      }
      if (!walker.path) {
        const after = routine[(walker.index + 1) % routine.length]!;
        const goal = { x: step.to[0], z: step.to[2] };
        walker.path = plan?.(walker, goal, after.kind === 'stay') ?? [goal];
        walker.next = 0;
      }
      for (; walker.next < walker.path.length; walker.next++) {
        const to = walker.path[walker.next]!;
        const dx = to.x - walker.x;
        const dz = to.z - walker.z;
        const distance = Math.hypot(dx, dz);
        if (distance <= 1e-6) continue;
        walker.animation = 'walk';
        walker.heading = headingTo(dx, dz);
        const speed = walker.speed ?? WALK_SPEED;
        const reach = left * speed;
        if (reach < distance) {
          walker.x += (dx / distance) * reach;
          walker.z += (dz / distance) * reach;
          return;
        }
        walker.x = to.x;
        walker.z = to.z;
        left -= distance / (walker.speed ?? WALK_SPEED);
      }
      walker.path = null;
    } else {
      walker.animation = step.animation;
      if (step.heading !== undefined) walker.heading = step.heading;
      const remaining = step.seconds - walker.elapsed;
      if (left < remaining) {
        walker.elapsed += left;
        return;
      }
      left -= remaining;
      walker.elapsed = 0;
      if (step.animation === 'sit' && routine[(walker.index + 1) % routine.length]!.kind === 'walk')
        walker.rise = RISE;
    }
    walker.index = (walker.index + 1) % routine.length;
    stalled = left < before ? 0 : stalled + 1;
  }
}

/**
 * Il giro di chi ha mete oltre una porta ancora chiusa: quelle tappe, con le loro soste, si saltano.
 * Il giro è un cerchio, quindi si parte dalla sua prima riga (`start`) come dalla meta dell'ultimo cammino.
 */
export function openRoutine(
  { start, routine }: Pick<NpcDefinition, 'start' | 'routine'>,
  isOpen: (x: number, z: number) => boolean,
): { start: Pose; routine: readonly RoutineStep[]; locked: boolean } {
  let open = isOpen(start.position[0], start.position[2]);
  const kept = routine.filter((step) => {
    if (step.kind === 'walk') open = isOpen(step.to[0], step.to[2]);
    return open;
  });
  if (kept.length === routine.length) return { start, routine, locked: false };
  if (isOpen(start.position[0], start.position[2])) return { start, routine: kept, locked: true };
  // Si parte già arrivati alla prima meta aperta: chi vi si siede non deve prima alzarsi e rifare il giro.
  const at = kept.findIndex((step) => step.kind === 'walk');
  const first = kept[at];
  if (first?.kind !== 'walk') return { start, routine: kept, locked: true };
  return {
    start: { position: first.to, heading: start.heading },
    routine: [...kept.slice(at + 1), ...kept.slice(0, at + 1)],
    locked: true,
  };
}
