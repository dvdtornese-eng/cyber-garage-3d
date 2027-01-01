// I movimenti si passano il peso un poco alla volta, anche se si cambia idea a metà: niente scatti.

import type { AnimationAction } from 'three';

/** Fa partire `next`: chi stava ancora sfumando riprende da dov'è, il primo di tutti parte intero. */
export function takeOver(next: AnimationAction, first: boolean): void {
  if (!next.isRunning())
    next
      .reset()
      .setEffectiveWeight(first ? 1 : 0)
      .play();
}

/** Un passo della dissolvenza: `playing` sale, gli altri scendono e, a zero, si fermano. */
export function crossfade(
  actions: Iterable<AnimationAction>,
  playing: AnimationAction | null,
  delta: number,
  seconds: number,
): void {
  for (const action of actions) {
    if (!action.isRunning()) continue;
    const weight = action.getEffectiveWeight();
    const next = action === playing ? Math.min(1, weight + delta / seconds) : weight - delta / seconds;
    if (next <= 0) action.stop();
    else action.setEffectiveWeight(next);
  }
}
