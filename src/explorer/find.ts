// «Trova il pezzo»: chiede una parte alla volta e controlla la risposta. Niente HTML né 3D.

import type { Id } from '../contracts';

export const ROUND = 5;

export interface FindGame {
  /** La parte da trovare, o null quando il giro è finito. */
  target(): Id | null;
  answer(id: Id): 'right' | 'wrong';
  found(): number;
  total: number;
  /** Errori sulla parte chiesta adesso: dopo due arriva l'indizio. */
  misses(): number;
}

export function createFindGame(ids: readonly Id[], random: () => number = Math.random): FindGame {
  const bag = [...ids];
  const order: Id[] = [];
  while (bag.length > 0 && order.length < ROUND) {
    order.push(...bag.splice(Math.floor(random() * bag.length), 1));
  }
  let found = 0;
  let misses = 0;
  return {
    total: order.length,
    target: () => order[found] ?? null,
    found: () => found,
    misses: () => misses,
    answer(id) {
      if (id !== order[found]) {
        misses++;
        return 'wrong';
      }
      found++;
      misses = 0;
      return 'right';
    },
  };
}
