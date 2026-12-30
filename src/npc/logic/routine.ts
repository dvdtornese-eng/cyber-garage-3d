import type { CharacterAnimation, NpcDefinition, RoutineStep } from '../../contracts';

/** Passo di un personaggio, in metri al secondo. */
export const WALK_SPEED = 1.2;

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
}

export const headingTo = (dx: number, dz: number): number => Math.atan2(dx, dz);

export function createWalker(npc: Pick<NpcDefinition, 'start' | 'routine'>): Walker {
  const walker: Walker = {
    x: npc.start.position[0],
    z: npc.start.position[2],
    heading: npc.start.heading,
    animation: 'idle',
    index: 0,
    elapsed: 0,
  };
  advance(walker, npc.routine, 0);
  return walker;
}

/** Porta avanti la routine di `seconds` secondi. Modifica `walker`, senza creare oggetti. */
export function advance(walker: Walker, routine: readonly RoutineStep[], seconds: number): void {
  if (routine.length === 0) return;
  let left = seconds;
  // Il limite evita un giro senza fine con una routine fatta solo di passi lunghi zero.
  let stalled = 0;
  while (stalled <= routine.length) {
    const before = left;
    const step = routine[walker.index % routine.length]!;
    if (step.kind === 'walk') {
      const dx = step.to[0] - walker.x;
      const dz = step.to[2] - walker.z;
      const distance = Math.hypot(dx, dz);
      if (distance > 1e-6) {
        walker.animation = 'walk';
        walker.heading = headingTo(dx, dz);
        const reach = left * WALK_SPEED;
        if (reach < distance) {
          walker.x += (dx / distance) * reach;
          walker.z += (dz / distance) * reach;
          return;
        }
        walker.x = step.to[0];
        walker.z = step.to[2];
        left -= distance / WALK_SPEED;
      }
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
    }
    walker.index = (walker.index + 1) % routine.length;
    stalled = left < before ? 0 : stalled + 1;
  }
}
