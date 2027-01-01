// I movimenti si passano il peso un poco alla volta, anche se si cambia idea a metà: niente scatti.

import type { AnimationAction } from 'three';

/** Fa partire `next`: chi stava ancora sfumando riprende da dov'è, il primo di tutti parte intero. */
export function takeOver(next: AnimationAction, first: boolean): void {
  if (!next.isScheduled())
    next
      .reset()
      .setEffectiveWeight(first ? 1 : 0)
      .play();
}

/**
 * Un passo della dissolvenza: `playing` sale, gli altri scendono insieme e, a zero, si fermano. I pesi fanno
 * sempre uno: con meno, three.js completa con la posa di partenza del modello (le braccia aperte).
 */
export function crossfade(
  actions: { values(): Iterable<AnimationAction> },
  playing: AnimationAction,
  delta: number,
  seconds: number,
): void {
  let rest = 0;
  for (const action of actions.values())
    if (action !== playing && action.isScheduled()) rest += action.getEffectiveWeight();
  const weight = rest > 0 ? Math.min(1, playing.getEffectiveWeight() + delta / seconds) : 1;
  playing.setEffectiveWeight(weight);
  for (const action of actions.values()) {
    if (action === playing || !action.isScheduled()) continue;
    const share = weight < 1 ? (action.getEffectiveWeight() / rest) * (1 - weight) : 0;
    if (share <= 0) action.stop();
    else action.setEffectiveWeight(share);
  }
}
