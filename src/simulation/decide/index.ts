// Banco «Decidi»: si legge ciò che c'è da sapere, si sceglie una strada e se ne vedono le conseguenze.
// Letture e scelte arrivano dall'attività (`setup`); una scelta sbagliata si può sempre cambiare.
// Con `round` le decisioni sono a giri, uno dopo l'altro; senza, è un giro solo.

import type { Id, Json, SimAction, SimResult, Simulation, TextKey } from '../../contracts';

export type Reading = { id: Id; nameKey: TextKey; valueKey: TextKey; round?: number };
export type Choice = {
  id: Id;
  nameKey: TextKey;
  /** Che cosa succede se la si sceglie. */
  resultKey: TextKey;
  /** Come si vede la scena dopo. */
  mood: string;
  right: boolean;
  round?: number;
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
  /** Scelte giuste già fatte. Non sta in `initial()`: i salvataggi di prima restano validi. */
  solved?: string[];
};

/** Letture e scelte del primo giro non ancora risolto; finiti tutti, dell'ultimo. */
export function currentRound({ readings, choices, solved = [] }: DecideState) {
  const rounds = [...new Set(choices.map((item) => item.round ?? 0))].sort((a, b) => a - b);
  const round =
    rounds.find((n) => !choices.some((item) => (item.round ?? 0) === n && solved.includes(item.id))) ??
    rounds.at(-1) ??
    0;
  const here = (item: { round?: number }) => (item.round ?? 0) === round;
  return { readings: readings.filter(here), choices: choices.filter(here) };
}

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
    const solved = state.solved ?? [];
    return {
      state: {
        ...state,
        chosen: choice.id,
        mood: choice.mood,
        ...(choice.right && !solved.includes(choice.id) && { solved: [...solved, choice.id] }),
      },
      accepted: true,
      feedbackKey: choice.resultKey,
    };
  },
  check(state, goalId, params?: Json) {
    const { id: only, round } = (params ?? {}) as { id?: string; round?: number };
    const inRound = (item: { round?: number }) => round === undefined || item.round === round;
    const readings = state.readings.filter((item) => inRound(item) && (!only || item.id === only));
    const reached =
      goalId === 'read'
        ? readings.length > 0 && readings.every((item) => state.seen.includes(item.id))
        : goalId === 'decided' &&
          state.choices.some(
            (item) =>
              item.right &&
              // A giri conta ciò che si è risolto; in un giro solo, la scelta che si vede adesso.
              (round === undefined
                ? item.id === state.chosen
                : item.round === round && !!state.solved?.includes(item.id)),
          );
    // Dopo una scelta sbagliata resta detto che cosa è successo: non lo si copre.
    return { reached, feedbackKeys: [] };
  },
};

export default decide;
