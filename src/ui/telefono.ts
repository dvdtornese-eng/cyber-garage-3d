// Il telefono: lo stesso gioco, con lo schermo piccolo e il dito al posto del mouse.
// Si riconosce dal puntatore al tocco (`pointer: coarse`), non dalla larghezza dello schermo.
import type { TextKey } from '../contracts/common';
import { el } from './dom';

const TOUCH = '(pointer: coarse)';

/** Vero sullo schermo al tocco, falso sul computer e nelle prove senza browser. */
export const isTouchScreen = (): boolean =>
  typeof window !== 'undefined' && window.matchMedia?.(TOUCH).matches === true;

/** Le scritte del computer che sul telefono dicono altro: il tasto M diventa un tocco. */
const TOUCH_TEXTS: Partial<Record<string, TextKey>> = {
  'ui.map.open': 'telefono.map.open',
  'ui.map.close': 'telefono.map.close',
  'ui.overview.open': 'telefono.overview.open',
  'ui.overview.hint': 'telefono.overview.hint',
  'ui.overview.back': 'telefono.overview.back',
};

/**
 * La scritta giusta per il dispositivo: sul telefono si tocca, sul computer resta com'è.
 * Il cartellino «Premi E» diventa «Tocca per…»; il locked non ha azione e resta uguale.
 */
export function touchKey(key: TextKey, touch: boolean): TextKey {
  if (!touch) return key;
  if (TOUCH_TEXTS[key]) return TOUCH_TEXTS[key]!;
  if (key.startsWith('ui.prompt.') && key !== 'ui.prompt.locked')
    return key.replace('ui.prompt.', 'telefono.tocca.') as TextKey;
  return key;
}

/**
 * Il nome di una stanza sulla mappa dall'alto: sul telefono c'è spazio per una parola sola, quindi ha una scritta corta.
 * Sul computer resta il nome intero.
 */
export function touchRoom(nameKey: string, touch: boolean): TextKey {
  return touch && nameKey.startsWith('room.') ? (`telefono.${nameKey}` as TextKey) : nameKey;
}

/** L'avviso per il telefono in verticale: si vede solo con lo schermo al tocco girato in ritratto (CSS). */
export function turnHint(message: string): HTMLElement {
  const hint = el('div', 'cg-turn');
  hint.setAttribute('role', 'status');
  hint.append(el('strong', '', message));
  return hint;
}
