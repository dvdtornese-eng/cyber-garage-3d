// Banco «Decidi»: si legge ciò che c'è da sapere, si sceglie una strada e se ne vedono le conseguenze.
// Letture e scelte arrivano dall'attività (`setup`); una scelta sbagliata si può sempre cambiare.

import type { Id, Json, SimAction, SimResult, Simulation, TextKey } from '../../contracts';

export type Reading = { id: Id; nameKey: TextKey; valueKey: TextKey };
export type Choice = {
  id: Id;
  nameKey: TextKey;
  /** Che cosa succede se la si sceglie. */
  resultKey: TextKey;
  /** Come si vede la scena dopo. */
  mood: string;
  right: boolean;
};

export type DecideState = {
  /** La scena sul banco: 'plant' il vaso con il sensore, 'hook', 'plan' e 'bag' le cose dei favori. */
  look: string;
  readings: Reading[];
  choices: Choice[];
  /** Letture già fatte. */
  seen: string[];
  chosen: string;
  mood: string;
};

const GOALS = ['read', 'decided'] as const;

const no = (state: DecideState): SimResult<DecideState> => ({ state, accepted: false });

const decide: Simulation<DecideState> = {
  id: 'decide',
  version: 1,
  goalIds: GOALS,
  initial: () => ({ look: 'instrument', readings: [], choices: [], seen: [], chosen: '', mood: '' }),
  apply(state, action: SimAction) {
    if (action.type === 'read') {
      const reading = state.readings.find((item) => item.id === action.id);
      if (!reading) return no(state);
      const seen = state.seen.includes(reading.id) ? state.seen : [...state.seen, reading.id];
      return { state: { ...state, seen }, accepted: true, feedbackKey: reading.valueKey };
    }
    const choice = action.type === 'choose' && state.choices.find((item) => item.id === action.id);
    if (!choice) return no(state);
    return {
      state: { ...state, chosen: choice.id, mood: choice.mood },
      accepted: true,
      feedbackKey: choice.resultKey,
    };
  },
  check(state, goalId, params?: Json) {
    const only = (params as { id?: string } | undefined)?.id;
    const reached =
      goalId === 'read'
        ? state.readings.length > 0 &&
          state.readings.every(
            (item) => (only !== undefined && item.id !== only) || state.seen.includes(item.id),
          )
        : goalId === 'decided' && state.choices.some((item) => item.right && item.id === state.chosen);
    // Dopo una scelta sbagliata resta detto che cosa è successo: non lo si copre.
    return { reached, feedbackKeys: [] };
  },
};

export default decide;
