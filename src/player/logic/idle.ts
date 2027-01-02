// Chi aspetta non sta di marmo: dopo qualche secondo fermo il personaggio si guarda intorno, raddrizza la
// schiena, scioglie il collo, guarda l'ora. Un gesto alla volta, con pause in mezzo, sempre in un altro ordine.

import type { GestureName } from '../../animation/gesture';

export const IDLE_ORDER: readonly GestureName[] = ['glance', 'straighten', 'watch', 'neck', 'glance', 'feet'];
/** Secondi fermo prima del primo gesto, durata di un gesto, pausa fra due. */
export const IDLE_PACE = { first: 3.5, hold: 3.4, rest: 3.6 };

export interface IdleLife {
  /** Il gesto da fare adesso; `calm` falso (si cammina, si fa altro) lo interrompe e fa ripartire l'attesa. */
  next(delta: number, calm: boolean): GestureName | null;
}

export function createIdleLife(): IdleLife {
  let still = 0;
  /** Quanti gesti sono già stati cominciati: dopo una camminata si riprende dal successivo. */
  let done = 0;
  let current = -1;
  return {
    next(delta, calm) {
      if (!calm) {
        if (current >= 0) done += current + 1;
        still = 0;
        current = -1;
        return null;
      }
      still += delta;
      const since = still - IDLE_PACE.first;
      if (since < 0) return null;
      const turn = IDLE_PACE.hold + IDLE_PACE.rest;
      current = Math.floor(since / turn);
      return since - current * turn < IDLE_PACE.hold
        ? IDLE_ORDER[(done + current) % IDLE_ORDER.length]!
        : null;
    },
  };
}
