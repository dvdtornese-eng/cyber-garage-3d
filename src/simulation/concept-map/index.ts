// Mappa concettuale: una domanda al centro, i concetti presi dalle note e le parole che li legano.

import type { Id, SimAction, SimResult, Simulation } from '../../contracts';

export type MapState = {
  /** La domanda è stata appesa. */
  asked: boolean;
  concepts: string[];
  /** Frasi scritte sui fili, come «a>parola>b». */
  relations: string[];
  /** Il filo sbagliato è stato tagliato. */
  cut: boolean;
};

export const QUESTION = 'domanda';
export const QUESTIONS = ['garage', QUESTION, 'preferito'] as const;
export const CONCEPTS = ['posti', 'occupati', 'liberi', 'cartello'] as const;
/** Nel cassetto insieme ai concetti, ma non risponde alla domanda. */
export const DISTRACTOR = 'caffe';
/** Entra in scena a mappa fatta, legato nel modo sbagliato. */
export const EXTRA = 'zaino';
export const WORDS = ['meno', 'da', 'mostra', 'fra'] as const;

export const relationId = (a: string, word: string, b: string): string => `${a}>${word}>${b}`;

export const MAIN = [
  relationId('posti', 'meno', 'occupati'),
  relationId('occupati', 'da', 'liberi'),
  relationId('cartello', 'mostra', 'liberi'),
] as const;
export const WRONG = relationId(EXTRA, 'fra', 'liberi');
export const RIGHT = relationId(EXTRA, 'fra', 'occupati');

const ALL = [...MAIN, RIGHT];
const has = (list: readonly string[], value: string) => list.includes(value);
const built = (state: MapState) => MAIN.every((id) => state.relations.includes(id));

export function onBoard(state: MapState): string[] {
  return [...(state.asked ? [QUESTION] : []), ...state.concepts, ...(built(state) ? [EXTRA] : [])];
}

export function inTray(state: MapState): string[] {
  if (!state.asked) return [...QUESTIONS];
  return ['posti', 'occupati', DISTRACTOR, 'liberi', 'cartello'].filter((id) => !has(state.concepts, id));
}

/** I fili in vista, compreso quello sbagliato finché non si taglia. */
export function threads(state: MapState): string[] {
  return [...state.relations, ...(built(state) && !state.cut ? [WRONG] : [])];
}

function apply(state: MapState, action: SimAction): SimResult<MapState> {
  const no = (feedbackKey?: string): SimResult<MapState> => ({
    state,
    accepted: false,
    ...(feedbackKey && { feedbackKey }),
  });
  const yes = (change: Partial<MapState>): SimResult<MapState> => ({
    state: { ...state, ...change },
    accepted: true,
  });

  switch (action.type) {
    case 'choose': {
      if (state.asked) return no();
      if (action.card !== QUESTION) return no(`cmap.hint.${String(action.card)}`);
      return yes({ asked: true });
    }
    case 'collect': {
      const note = String(action.note);
      if (note === DISTRACTOR) return no('cmap.hint.caffe');
      if (!state.asked || !has(CONCEPTS, note) || has(state.concepts, note)) return no();
      return yes({ concepts: [...state.concepts, note] });
    }
    case 'relate': {
      const a = String(action.a);
      const b = String(action.b);
      const word = String(action.word);
      const up = onBoard(state);
      if (a === b || !up.includes(a) || !up.includes(b)) return no();
      // Contano la coppia e la parola: chi parte dall'altro capo ha capito lo stesso.
      const match = ALL.find((id) => id === relationId(a, word, b) || id === relationId(b, word, a));
      if (!match) {
        const pair = ALL.some((id) => {
          const [x, , y] = id.split('>');
          return (x === a && y === b) || (x === b && y === a);
        });
        return no(pair ? 'cmap.hint.word' : 'cmap.hint.pair');
      }
      if (has(state.relations, match)) return no('cmap.hint.linked');
      // Il legame giusto per lo zaino vale solo dopo aver tolto quello sbagliato.
      if (match === RIGHT && !state.cut) return no('cmap.hint.cut-first');
      return yes({ relations: [...state.relations, match] });
    }
    case 'unlink': {
      const id = String(action.wire);
      if (!threads(state).includes(id)) return no();
      if (id !== WRONG) return no('cmap.hint.true-wire');
      return yes({ cut: true });
    }
    default:
      return no();
  }
}

const GOALS: Record<string, (state: MapState) => boolean> = {
  asked: (s) => s.asked,
  concepts: (s) => CONCEPTS.every((id) => has(s.concepts, id)),
  minus: (s) => has(s.relations, MAIN[0]),
  result: (s) => has(s.relations, MAIN[1]),
  shows: (s) => has(s.relations, MAIN[2]),
  cut: (s) => s.cut,
  fixed: (s) => has(s.relations, RIGHT),
};

export default {
  id: 'concept-map',
  version: 1,
  goalIds: Object.keys(GOALS),
  initial: (): MapState => ({ asked: false, concepts: [], relations: [], cut: false }),
  apply,
  check(state: MapState, goalId: Id) {
    return { reached: GOALS[goalId]?.(state) ?? false, feedbackKeys: [] };
  },
} satisfies Simulation<MapState>;
