// La parte pura del banco delle onde: dal gesto sul banco 3D all'azione della simulazione, e le misure
// del disegno. Niente Three.js qui: si prova da sola.

import type { SimAction } from '../../contracts';
import type { WaveState } from '../../simulation/wave';

export type Notch = 1 | 2 | 3;
export type Knob = 'freq' | 'amp' | 'tune';

/** Ciò che si può toccare sul banco. */
export type WavePick = { part: 'switch' | 'receiver' } | { knob: Knob } | { notch: Notch };

export const NOTCHES: readonly Notch[] = [1, 2, 3];

export const KNOB_VALUES: Readonly<Record<Knob, readonly number[]>> = {
  freq: [2, 3, 4],
  amp: [1, 2, 3],
  tune: [2, 3, 4],
};

export const knobValue = (state: WaveState, knob: Knob): number =>
  knob === 'tune' ? state.receiver : state[knob];

/** Lo schermo è largo 18 quadretti; le tacche del binario cadono su questi. */
export const SQUARES = 18;
export const NOTCH_SQUARE: Readonly<Record<Notch, number>> = { 1: 6, 2: 11, 3: 16 };
/** Quanto è largo un quadretto nella scena, e dove sta l'antenna che trasmette. */
export const SQUARE = 0.25;
export const ORIGIN_X = -(SQUARES * SQUARE) / 2;

export const squareX = (square: number): number => ORIGIN_X + square * SQUARE;
export const notchX = (notch: Notch): number => squareX(NOTCH_SQUARE[notch]);

/** La tacca più vicina al punto in cui si è lasciato il ricevitore. */
export function nearestNotch(x: number): Notch {
  return NOTCHES.reduce((best, n) => (Math.abs(x - notchX(n)) < Math.abs(x - notchX(best)) ? n : best));
}

export const wavelength = (freq: number): number => 12 / freq;

/** Sotto questa altezza, in quadretti, il ricevitore non sente. */
export const THRESHOLD = 1;
const THIN = 0.3;

/**
 * Altezza dell'onda, in quadretti, al quadretto `square`: piena fino alla prima tacca, poi un quadretto
 * in meno a ogni tacca. Così alla tacca resta almeno la soglia proprio quando la lucina può accendersi.
 */
export function waveHeight(amp: number, square: number): number {
  const notches = Math.max(0, (square - NOTCH_SQUARE[1]) / (NOTCH_SQUARE[2] - NOTCH_SQUARE[1]));
  return Math.max(THIN, amp - notches);
}

/** L'azione di un gesto. `null`: il gesto non cambia niente. Una manopola toccata passa al numero dopo. */
export function pickAction(pick: WavePick, state: WaveState): SimAction | null {
  if ('knob' in pick) {
    const values = KNOB_VALUES[pick.knob];
    const next = values[(values.indexOf(knobValue(state, pick.knob)) + 1) % values.length]!;
    return { type: pick.knob, value: next };
  }
  if ('notch' in pick) return pick.notch === state.distance ? null : { type: 'distance', value: pick.notch };
  return pick.part === 'switch' ? { type: 'power' } : null;
}

/** Il nome del comando di un'azione: lo stesso per il tasto sotto il banco e per la dimostrazione. */
export const actionKey = (action: SimAction): string =>
  action.type === 'power' ? 'wave-power' : `wave-${action.type}-${String(action.value)}`;
