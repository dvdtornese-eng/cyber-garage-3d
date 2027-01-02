// Si gioca col dito: testi e disegni cambiano di conseguenza. Col mouse e la tastiera non cambia niente.

import type { Gesture } from '../content/howto';
import type { GameContext, TextKey } from '../contracts';

/** Lo dice chi disegna i comandi (`data-input`), oppure il puntatore del dispositivo. */
export const isTouch = (): boolean =>
  document.documentElement.dataset.input === 'touch' || window.matchMedia('(pointer: coarse)').matches;

/** La chiave del testo da mostrare: col dito vale `<chiave>.touch`, quando c'è. */
export function touchKey(game: GameContext, key: TextKey): TextKey {
  const variant = `${key}.touch`;
  return isTouch() && game.content.texts.has(variant) ? variant : key;
}

const FINGER: Partial<Record<Gesture, Gesture>> = {
  space: 'click',
  'key-e': 'click',
  arrows: 'drag',
  move: 'drag',
};

/** Il gesto come lo si fa qui: col dito non ci sono tasti né un puntatore da muovere. */
export const shownGesture = (gesture: Gesture): Gesture =>
  isTouch() ? (FINGER[gesture] ?? gesture) : gesture;
