// Come si spiega ogni gioco e attività: i gesti dei passi (da cui i disegni e la prova guidata) e i tasti.
// Le parole stanno in texts/it/howto.ts: `how.<id>.goal`, `.1`, `.2`, `.3`, `.key1`, `.now`, `.stuck`, `.new<livello>`.

import type { Id } from '../contracts';

export type Gesture =
  'move' | 'click' | 'drag' | 'hold' | 'arrows' | 'space' | 'key-e' | 'walk' | 'watch' | 'wait';

export interface HowTo {
  /** Uno per passo, al massimo tre, nell'ordine in cui si fanno. */
  steps: readonly Gesture[];
  /** Per ogni riga di tasti, ciò che è scritto sopra. */
  keys: readonly (readonly string[])[];
  /** I livelli (da 1) in cui cambia una regola: si dice prima di cominciare. */
  news?: readonly number[];
}

export const HOWTO: Readonly<Record<Id, HowTo>> = {
  'byte-sequence': { steps: ['watch', 'click'], keys: [['clic'], ['←', '↑', '→', '↓']], news: [3, 4, 5, 6] },
  'l-ombra-giusta': { steps: ['drag', 'watch'], keys: [['trascina'], ['←', '→'], ['↑', '↓']], news: [3] },
  'anelli-in-volo': {
    steps: ['watch', 'move', 'move'],
    keys: [['mouse'], ['←', '↑', '→', '↓']],
    news: [2, 3, 4, 5, 6],
  },
  'canestro-di-carta': {
    steps: ['drag', 'watch', 'drag'],
    keys: [['trascina'], ['↑', '↓'], ['Spazio']],
    news: [3, 4, 5, 6],
  },
  'chi-ha-bussato': { steps: ['watch', 'click'], keys: [['→'], ['←']], news: [2, 3, 4, 5, 6] },
  'getti-a-tempo': { steps: ['watch', 'click'], keys: [['clic'], ['Spazio']], news: [4, 5, 6] },
  'il-filo-di-pixel': {
    steps: ['hold', 'drag'],
    keys: [['trascina'], ['Spazio'], ['←', '↑', '→', '↓']],
    news: [4, 6],
  },
  'il-labirinto-di-luce': {
    steps: ['watch', 'click', 'click'],
    keys: [['clic'], ['←', '↑', '→', '↓'], ['Spazio']],
  },
  'la-foto-giusta': {
    steps: ['watch', 'walk', 'key-e'],
    keys: [['W', 'A', 'S', 'D'], ['mouse'], ['E'], ['F']],
    news: [3],
  },
  'la-lampadina-colpevole': { steps: ['click', 'watch', 'click'], keys: [['clic'], ['←', '→'], ['Spazio']] },
  'la-moneta': { steps: ['watch', 'click', 'click'], keys: [['clic'], ['←', '→'], ['Spazio']], news: [3, 5] },
  'la-spinta-giusta': { steps: ['watch', 'hold'], keys: [['Spazio'], ['clic']], news: [2, 3, 4, 5, 6] },
  'non-farlo-dondolare': { steps: ['move', 'watch', 'wait'], keys: [['mouse'], ['←', '→']], news: [3, 5] },
  'la-combinazione': {
    steps: ['drag', 'click', 'watch'],
    keys: [['trascina'], ['←', '→'], ['↑', '↓'], ['Invio', 'Spazio']],
    news: [2, 3, 4, 5, 6],
  },
  'tieni-acceso-il-garage': {
    steps: ['watch', 'drag', 'click'],
    keys: [['trascina'], ['1', '2', '3', '4'], ['←', '→'], ['Invio'], ['Spazio']],
    news: [2, 3, 4, 5, 6],
  },
  'dentro-il-robottino': {
    steps: ['hold', 'drag', 'drag'],
    keys: [['trascina'], ['←', '↑', '↓'], ['Invio']],
    news: [2, 3, 4, 5, 6],
  },
  'radio-tuner': { steps: ['drag', 'watch', 'wait'], keys: [['trascina'], ['←', '→']], news: [3, 4, 5, 6] },
  'cambia-marcia': {
    steps: ['watch', 'click'],
    keys: [
      ['1', '2', '3'],
      ['←', '→'],
    ],
    news: [2, 3, 4, 5, 6],
  },
  'salta-la-canalina': { steps: ['watch', 'space', 'hold'], keys: [['Spazio'], ['clic']], news: [4, 5] },
  'soft-landing': { steps: ['watch', 'hold', 'hold'], keys: [['Spazio'], ['clic']], news: [3, 4, 5, 6] },
  'a-tempo': {
    steps: ['watch', 'click'],
    keys: [['W', 'A', 'S', 'D'], ['←', '↑', '→', '↓'], ['clic']],
    news: [2, 3, 4, 5, 6],
  },
  'denti-in-fila': {
    steps: ['drag', 'watch'],
    keys: [['trascina'], ['←', '→'], ['Invio'], ['←', '↑', '→', '↓']],
    news: [2, 3, 4, 5, 6],
  },
  'dischi-al-volo': {
    steps: ['watch', 'click', 'click'],
    keys: [['clic'], ['←', '↑', '→', '↓'], ['Invio']],
    news: [2, 3, 4, 5, 6],
  },
  'il-ponte-storto': {
    steps: ['drag', 'watch'],
    keys: [['trascina'], ['←', '→'], ['↑', '↓']],
    news: [2, 3, 4, 5, 6],
  },
  'il-ponticello': {
    steps: ['drag', 'click', 'watch'],
    keys: [['trascina'], ['←', '↑', '→', '↓'], ['Invio'], ['Spazio']],
    news: [2, 3, 4, 5, 6],
  },
  'il-robottino-non-frena': {
    steps: ['click', 'watch'],
    keys: [['clic'], ['←', '↑', '→', '↓'], ['R']],
    news: [2, 3, 4, 5, 6],
  },
  'sole-e-vento': {
    steps: ['watch', 'click', 'click'],
    keys: [['clic'], ['1', '2', '3', '4']],
    news: [2, 3, 4, 5, 6],
  },
  'il-bancone': {
    steps: ['watch', 'click', 'click'],
    keys: [['clic'], ['←', '→'], ['Spazio']],
    news: [2, 3, 4, 5, 6],
  },
  'codice-a-colori': {
    steps: ['watch', 'click'],
    keys: [['clic'], ['←', '→'], ['Spazio']],
    news: [2, 3, 4, 5, 6],
  },
  'il-flipper': {
    steps: ['click', 'watch'],
    keys: [['←', '→'], ['Spazio']],
    news: [2, 3, 4, 5, 6],
  },
  'la-pista': {
    steps: ['hold', 'watch'],
    keys: [['Spazio'], ['↑']],
    news: [2, 3, 4, 5, 6],
  },
  'la-bolla': {
    steps: ['drag', 'watch'],
    keys: [['trascina'], ['←', '↑', '→', '↓']],
    news: [2, 3, 4, 5, 6],
  },
  'l-elica-diversa': {
    steps: ['drag', 'click', 'watch'],
    keys: [['trascina'], ['←', '→'], ['Spazio'], ['Invio']],
    news: [2, 3, 4, 5, 6],
  },
  'quanti-sono': {
    steps: ['watch', 'drag', 'click'],
    keys: [['trascina'], ['←', '→'], ['↑', '↓'], ['Spazio']],
    news: [2, 3, 4, 5, 6],
  },
  'somma-le-onde': {
    steps: ['drag', 'watch'],
    keys: [['trascina'], ['←', '→'], ['↑', '↓']],
    news: [2, 3, 4, 5, 6],
  },
  'spegni-le-spie': { steps: ['click', 'click'], keys: [['clic'], ['←', '↑', '→', '↓'], ['Spazio']] },
  'strato-su-strato': { steps: ['watch', 'space'], keys: [['Spazio'], ['clic']], news: [2, 3, 4, 5, 6] },
  'table-football': { steps: ['move', 'click'], keys: [['mouse'], ['↑', '↓'], ['clic', 'Spazio']] },
  'una-linea-sola': { steps: ['click', 'click', 'click'], keys: [['clic'], ['Backspace']], news: [2, 4, 6] },
  'un-guasto-solo': {
    steps: ['watch', 'move', 'drag'],
    keys: [['trascina'], ['←', '↑', '→', '↓'], ['Invio'], ['Spazio']],
    news: [2, 3, 4, 5, 6],
  },
  untangle: { steps: ['drag', 'drag'], keys: [['trascina'], ['←', '↑', '→', '↓'], ['Invio']] },
  'senza-farti-vedere': {
    steps: ['click', 'watch', 'click'],
    keys: [['clic'], ['←', '↑', '→', '↓'], ['Spazio'], ['Z']],
    news: [2, 3, 4, 5, 6],
  },
  'i-conti-non-tornano': {
    steps: ['click', 'watch', 'drag'],
    keys: [['trascina'], ['←', '↑', '→', '↓'], ['Invio']],
    news: [3, 4, 5, 6],
  },
  'la-strada-libera': {
    steps: ['watch', 'click'],
    keys: [['clic'], ['←', '↑', '→', '↓'], ['Spazio'], ['Invio']],
    news: [2, 3, 4, 6],
  },
  'lo-specchio': {
    steps: ['watch', 'click'],
    keys: [['clic'], ['←', '↑', '→', '↓'], ['Spazio', 'Invio']],
    news: [2, 3, 4, 5, 6],
  },
  'quattro-famiglie': {
    steps: ['click', 'click', 'watch'],
    keys: [['clic'], ['←', '↑', '→', '↓'], ['Spazio', 'Invio']],
    news: [1, 2, 3, 4, 5, 6],
  },
  'lo-scambio': {
    steps: ['watch', 'click', 'click'],
    keys: [['clic'], ['←', '↑', '→', '↓'], ['Spazio'], ['Invio']],
    news: [2, 3, 4, 5, 6],
  },
  'led-circuit': { steps: ['click', 'drag', 'click'], keys: [['clic'], ['trascina'], ['Tab', 'Invio']] },
  'robot-arm': { steps: ['drag', 'click', 'click'], keys: [['clic'], ['trascina'], ['Tab', 'Invio']] },
  'network-safety': { steps: ['click', 'click', 'click'], keys: [['clic'], ['trascina'], ['Tab', 'Invio']] },
  'print-3d': { steps: ['click', 'click', 'click'], keys: [['clic'], ['trascina'], ['Tab', 'Invio']] },
  'drone-build': { steps: ['drag', 'click', 'click'], keys: [['clic'], ['trascina'], ['Tab', 'Invio']] },
  'second-brain': { steps: ['drag', 'drag', 'click'], keys: [['clic'], ['trascina'], ['Tab', 'Invio']] },
  'concept-map': { steps: ['click', 'drag', 'drag'], keys: [['clic'], ['trascina'], ['Tab', 'Invio']] },
  'vibe-coding': { steps: ['click', 'drag', 'click'], keys: [['clic'], ['trascina'], ['Tab', 'Invio']] },
  'led-drawer': { steps: ['drag', 'click'], keys: [['clic'], ['trascina'], ['Tab', 'Invio']] },
  'basil-water': { steps: ['watch', 'click'], keys: [['clic'], ['trascina'], ['Tab', 'Invio']] },
  'nothing-holder': { steps: ['watch', 'click'], keys: [['clic'], ['trascina'], ['Tab', 'Invio']] },
  'lamp-choice': { steps: ['watch', 'click'], keys: [['clic'], ['trascina'], ['Tab', 'Invio']] },
  'forgotten-bag': { steps: ['watch', 'click'], keys: [['clic'], ['trascina'], ['Tab', 'Invio']] },
  'break-turns': { steps: ['watch', 'drag'], keys: [['clic'], ['trascina'], ['Tab', 'Invio']] },
  'gino-prop': { steps: ['watch', 'drag'], keys: [['clic'], ['trascina'], ['Tab', 'Invio']] },
  keyring: { steps: ['click', 'click'], keys: [['clic'], ['Tab', 'Invio']] },
  'lock-strength': { steps: ['click', 'click', 'click'], keys: [['clic'], ['Tab', 'Invio']] },
  'night-login': { steps: ['click', 'click'], keys: [['clic'], ['Tab', 'Invio']] },
  'vera-holiday': { steps: ['click', 'click'], keys: [['clic'], ['Tab', 'Invio']] },
  'untouched-original': { steps: ['click', 'click', 'click'], keys: [['clic'], ['Tab', 'Invio']] },
  'what-vanishes-first': { steps: ['click', 'click'], keys: [['clic'], ['Tab', 'Invio']] },
  'photo-clues': { steps: ['click', 'click'], keys: [['clic'], ['Tab', 'Invio']] },
  'missing-sign': { steps: ['click', 'click'], keys: [['clic'], ['Tab', 'Invio']] },
  'il-lucchetto-di-nessuno': { steps: ['click', 'click'], keys: [['clic'], ['Tab', 'Invio']] },
  'il-cassetto-sbagliato': { steps: ['click', 'click'], keys: [['clic'], ['Tab', 'Invio']] },
  'chi-passa': {
    steps: ['watch', 'watch', 'drag'],
    keys: [['→'], ['←'], ['trascina']],
    news: [2, 3, 4, 5, 6],
  },
  'la-linea-del-tempo': {
    steps: ['watch', 'drag', 'click'],
    keys: [['trascina'], ['←', '→'], ['Spazio'], ['Invio']],
    news: [2, 3, 4, 5, 6],
  },
  'il-foglio-strappato': {
    steps: ['watch', 'drag'],
    keys: [['trascina'], ['Tab', '←', '↑', '→', '↓'], ['R', 'F', 'Invio']],
    news: [2, 3, 4, 5, 6],
  },
  'l-eco': {
    steps: ['click', 'click', 'click'],
    keys: [['←', '→'], ['Spazio'], ['↑']],
    news: [2, 3, 4, 5, 6],
  },
  'punto-e-linea': {
    steps: ['watch', 'click', 'hold'],
    keys: [['Spazio', 'clic'], ['R'], ['Invio']],
    news: [2, 3, 4, 5, 6],
  },
  'la-goccia-giusta': { steps: ['hold', 'watch'], keys: [['Spazio'], ['clic']], news: [2, 3, 4, 5, 6] },
  'caccia-al-segnale': {
    steps: ['walk', 'walk', 'key-e'],
    keys: [['W', 'A', 'S', 'D'], ['mouse'], ['E']],
    news: [3, 4, 5],
  },
  'semi-nel-vento': {
    steps: ['move', 'watch', 'wait'],
    keys: [['trascina'], ['←', '→', 'A', 'D']],
    news: [2, 3, 4, 5, 6],
  },
  'il-totem-scombinato': {
    steps: ['watch', 'click'],
    keys: [['clic'], ['←', '↑', '→', '↓']],
    news: [2, 3, 4, 5, 6],
  },
  'energy-meter': { steps: ['click', 'click', 'click'], keys: [['clic'], ['Tab', 'Invio']] },
  'radio-wave': { steps: ['click', 'click'], keys: [['clic'], ['Tab', 'Invio']] },
  'server-requests': { steps: ['click', 'click'], keys: [['clic'], ['Tab', 'Invio']] },
  'virtual-eyes': { steps: ['drag', 'click'], keys: [['trascina'], ['Tab', 'Invio']] },
  'energy-peak': { steps: ['click', 'click'], keys: [['clic'], ['Tab', 'Invio']] },
  'energy-blackout': { steps: ['click', 'click'], keys: [['clic'], ['Tab', 'Invio']] },
  'energy-sources': { steps: ['click', 'click'], keys: [['clic'], ['Tab', 'Invio']] },
  'radio-channel': { steps: ['click', 'click'], keys: [['clic'], ['Tab', 'Invio']] },
  'radio-far-voice': { steps: ['drag', 'click'], keys: [['trascina'], ['Tab', 'Invio']] },
  'radio-noise': { steps: ['click', 'click'], keys: [['clic'], ['Tab', 'Invio']] },
  'server-cooling': { steps: ['click', 'click'], keys: [['clic'], ['Tab', 'Invio']] },
  'server-night': { steps: ['click', 'click'], keys: [['clic'], ['Tab', 'Invio']] },
  'server-backup': { steps: ['click', 'click'], keys: [['clic'], ['Tab', 'Invio']] },
  'virtual-comfort': { steps: ['click', 'click'], keys: [['clic'], ['Tab', 'Invio']] },
  'virtual-room': { steps: ['click', 'click'], keys: [['clic'], ['Tab', 'Invio']] },
  'virtual-space': { steps: ['click', 'click'], keys: [['clic'], ['Tab', 'Invio']] },
};
