// Banco delle onde: un trasmettitore, un ricevitore e tre manopole. La lucina si accende
// solo se il trasmettitore è acceso, i numeri coincidono e l'onda arriva abbastanza forte.

import type { SimAction, SimResult, Simulation, TextKey } from '../../contracts';

export type WaveState = {
  on: boolean;
  /** Onde al secondo: numeri del disegno, non hertz veri. */
  freq: number;
  /** Altezza dell'onda. */
  amp: number;
  /** Tacca su cui sta il ricevitore. */
  distance: number;
  /** Numero su cui è regolato il ricevitore. */
  receiver: number;
};

type Setting = 'freq' | 'amp' | 'distance' | 'receiver';

/** Per ogni manopola: la voce dello stato che cambia e i valori ammessi. */
const KNOBS: Readonly<Record<string, { key: Setting; values: readonly number[] }>> = {
  freq: { key: 'freq', values: [2, 3, 4] },
  amp: { key: 'amp', values: [1, 2, 3] },
  tune: { key: 'receiver', values: [2, 3, 4] },
  distance: { key: 'distance', values: [1, 2, 3] },
};

/** Cosa succede alla lucina: `sim.wave.on` vuol dire accesa, le altre chiavi dicono perché è spenta. */
const signal = (state: WaveState): TextKey => {
  if (!state.on) return 'sim.wave.off';
  if (state.receiver !== state.freq) return 'sim.wave.untuned';
  return state.amp >= state.distance ? 'sim.wave.on' : 'sim.wave.weak';
};

export const lit = (state: WaveState): boolean => signal(state) === 'sim.wave.on';

const done = (state: WaveState): SimResult<WaveState> => ({
  state,
  accepted: true,
  feedbackKey: signal(state),
});

/** Cosa manca per un traguardo: nessuna chiave se è raggiunto, `null` se il traguardo non esiste. */
const missing = (state: WaveState, goalId: string): TextKey[] | null => {
  const off: TextKey[] = state.on ? [] : ['sim.wave.off'];
  const slow: TextKey[] = state.freq === 4 ? [] : ['sim.wave.slow'];
  const near: TextKey[] = state.distance === 3 ? [] : ['sim.wave.near'];
  switch (goalId) {
    case 'on':
      return off;
    case 'freq':
      return [...off, ...slow];
    case 'tuned':
      return [...(state.receiver === state.freq ? [] : ['sim.wave.untuned']), ...slow];
    case 'away':
      return near;
    case 'heard':
      return [...near, ...(lit(state) ? [] : [signal(state)])];
    default:
      return null;
  }
};

const wave: Simulation<WaveState> = {
  id: 'wave',
  version: 1,
  goalIds: ['on', 'freq', 'tuned', 'away', 'heard'],
  initial: () => ({ on: false, freq: 2, amp: 1, distance: 1, receiver: 2 }),
  apply(state, action: SimAction) {
    if (action.type === 'power') return done({ ...state, on: !state.on });
    const knob = Object.hasOwn(KNOBS, action.type) ? KNOBS[action.type] : undefined;
    const { value } = action;
    if (!knob || typeof value !== 'number' || !knob.values.includes(value))
      return { state, accepted: false, feedbackKey: 'sim.wave.invalid' };
    return done({ ...state, [knob.key]: value });
  },
  check(state, goalId) {
    const feedbackKeys = missing(state, goalId);
    if (!feedbackKeys) return { reached: false, feedbackKeys: ['sim.wave.invalid'] };
    return { reached: feedbackKeys.length === 0, feedbackKeys };
  },
};

export default wave;
