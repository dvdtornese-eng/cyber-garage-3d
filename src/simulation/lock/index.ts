// Banco «Serratura»: rotelle, simboli, freno. Si conta quante combinazioni ci sono e quanto reggono.
// I ritmi dei tentativi sono di esempio: servono a confrontare, non a misurare il mondo vero.

import type { Json, SimAction, SimResult, Simulation, TextKey } from '../../contracts';

export type LockState = {
  /** Quante rotelle, da 3 a 15. */
  wheels: number;
  symbols: 'digits' | 'letters';
  /** 'common' è una parola famosa: si prova per prima. */
  pick: 'random' | 'common';
  brake: boolean;
  tried: boolean;
};

const GOALS = ['tried', 'length', 'grade', 'picked', 'safe'] as const;
const YEAR = 31_536_000;

export const combos = ({ symbols, wheels }: LockState): number => (symbols === 'digits' ? 10 : 26) ** wheels;

/** Tempo per provarle tutte: un computer veloce, oppure un tentativo al minuto col freno. */
export const seconds = (state: LockState): number => combos(state) / (state.brake ? 1 / 60 : 1e9);

/** 0 un attimo, 1 meno di un anno, 2 qualche anno, 3 più di una vita. */
export function grade(state: LockState): number {
  const time = seconds(state);
  if (state.pick === 'common' || time < 60) return 0;
  return time < YEAR ? 1 : time < 100 * YEAR ? 2 : 3;
}

const yes = (state: LockState): SimResult<LockState> => ({ state, accepted: true });
const no = (state: LockState, feedbackKey?: TextKey): SimResult<LockState> => ({
  state,
  accepted: false,
  ...(feedbackKey && { feedbackKey }),
});

const lock: Simulation<LockState> = {
  id: 'lock',
  version: 1,
  goalIds: GOALS,
  initial: () => ({ wheels: 3, symbols: 'digits', pick: 'random', brake: false, tried: false }),
  apply(state, action: SimAction) {
    switch (action.type) {
      case 'try':
        return yes({ ...state, tried: true });
      case 'brake':
        return yes({ ...state, brake: !state.brake });
      case 'wheel': {
        if (action.by !== 3 && action.by !== -3) return no(state);
        const wheels = state.wheels + action.by;
        if (wheels > 15) return no(state, 'lock.max');
        if (wheels < 3) return no(state, 'lock.min');
        return yes({ ...state, wheels });
      }
      case 'symbols':
        return action.id === 'digits' || action.id === 'letters'
          ? yes({ ...state, symbols: action.id })
          : no(state);
      case 'pick':
        return action.id === 'random' || action.id === 'common'
          ? yes({ ...state, pick: action.id })
          : no(state);
      default:
        return no(state);
    }
  },
  check(state, goalId, params?: Json) {
    const want = (params ?? {}) as { wheels?: number; min?: number; pick?: string };
    const reached =
      goalId === 'tried'
        ? state.tried
        : goalId === 'length'
          ? state.wheels >= (want.wheels ?? Infinity)
          : goalId === 'grade'
            ? grade(state) >= (want.min ?? Infinity)
            : goalId === 'picked'
              ? state.pick === want.pick
              : goalId === 'safe' && state.pick === 'random' && state.brake && grade(state) === 3;
    return { reached, feedbackKeys: [] };
  },
};

export default lock;
