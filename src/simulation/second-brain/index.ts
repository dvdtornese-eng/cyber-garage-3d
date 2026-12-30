// Second brain: appunti sparsi sull'area pausa diventano note brevi, collegate, da cui ritrovare una risposta.

import type { Id, SimAction, SimResult, Simulation } from '../../contracts';

export type BrainState = {
  /** Note sulla bacheca, nell'ordine in cui sono arrivate. */
  board: string[];
  /** Tagli fatti sulla nota lunga (1 e 2). */
  cuts: number[];
  /** Fili fra due note, come «a+b» in ordine alfabetico. */
  links: string[];
  /** Note toccate seguendo i fili, dalla partenza. */
  path: string[];
  /** Risposta data: quanti posti restano. */
  seats: number | null;
};

export const USEFUL_NOTES = ['orari', 'posti', 'abitudini'] as const;
/** Il disturbo nel cassetto: vero, ma non dice se c'è posto. */
export const USELESS_NOTES = ['rumore'] as const;
export const TRAY = ['orari', 'rumore', 'posti', 'abitudini'] as const;
/** La nota con tre idee e le note che ne escono. */
export const LONG_NOTE = 'lunga';
export const PIECES = ['zaino', 'cartello', 'rocco'] as const;
export const CUTS = [1, 2] as const;
export const SEAT_CHOICES = [2, 3, 4] as const;
export const FREE_SEATS = 3;

export const linkId = (a: string, b: string): string => [a, b].sort().join('+');

/** Le coppie che parlano davvero della stessa cosa. */
export const GOOD_LINKS = [linkId('abitudini', 'rocco'), linkId('posti', 'zaino')];
/** La strada da seguire per rispondere. */
export const ROUTE = ['posti', 'zaino'];

const has = (list: readonly string[], value: string) => list.includes(value);

/** Le note presenti sulla bacheca: la lunga resta finché non è tagliata del tutto. */
export function onBoard(state: BrainState): string[] {
  if (state.board.length < USEFUL_NOTES.length) return state.board;
  return [...state.board, ...(state.cuts.length === CUTS.length ? PIECES : [LONG_NOTE])];
}

function apply(state: BrainState, action: SimAction): SimResult<BrainState> {
  const no = (feedbackKey?: string): SimResult<BrainState> => ({
    state,
    accepted: false,
    ...(feedbackKey && { feedbackKey }),
  });
  const yes = (change: Partial<BrainState>, feedbackKey?: string): SimResult<BrainState> => ({
    state: { ...state, ...change },
    accepted: true,
    ...(feedbackKey && { feedbackKey }),
  });
  const present = (id: Id) => has(onBoard(state), id);

  switch (action.type) {
    case 'collect': {
      const note = String(action.note);
      if (has(USELESS_NOTES, note)) return no('brain.hint.not-useful');
      if (!has(USEFUL_NOTES, note) || has(state.board, note)) return no();
      return yes({ board: [...state.board, note] }, 'brain.hint.collected');
    }
    case 'cut': {
      const at = Number(action.at);
      if (!(CUTS as readonly number[]).includes(at) || state.cuts.includes(at) || !present(LONG_NOTE))
        return no();
      return yes({ cuts: [...state.cuts, at] }, state.cuts.length === 0 ? 'brain.hint.cut' : undefined);
    }
    case 'link': {
      const a = String(action.a);
      const b = String(action.b);
      if (a === b || !present(a) || !present(b)) return no();
      const id = linkId(a, b);
      if (has(state.links, id)) return no('brain.hint.linked');
      if (!has(GOOD_LINKS, id)) return no('brain.hint.different');
      return yes({ links: [...state.links, id] });
    }
    case 'follow': {
      const note = String(action.note);
      if (!present(note)) return no();
      const last = state.path.at(-1);
      // Dalla partenza, o ricominciando: la prima nota è quella dei posti.
      if (note === ROUTE[0]) return yes({ path: [note] }, 'brain.hint.follow-thread');
      if (!last) return no('brain.hint.wrong-start');
      if (!has(state.links, linkId(last, note))) return no('brain.hint.no-thread');
      return yes({ path: [...state.path, note] });
    }
    case 'answer': {
      const seats = Number(action.seats);
      if (seats !== FREE_SEATS) return no('brain.hint.count');
      return yes({ seats });
    }
    default:
      return no();
  }
}

const GOALS: Record<string, (state: BrainState) => boolean> = {
  collected: (s) => USEFUL_NOTES.every((note) => has(s.board, note)),
  split: (s) => CUTS.every((at) => s.cuts.includes(at)),
  'linked-time': (s) => has(s.links, linkId('abitudini', 'rocco')),
  'linked-seats': (s) => has(s.links, linkId('posti', 'zaino')),
  followed: (s) => ROUTE.every((note, i) => s.path[i] === note),
  answered: (s) => s.seats === FREE_SEATS,
};

export default {
  id: 'second-brain',
  version: 1,
  goalIds: Object.keys(GOALS),
  initial: (): BrainState => ({ board: [], cuts: [], links: [], path: [], seats: null }),
  apply,
  check(state: BrainState, goalId: Id) {
    const reached = GOALS[goalId]?.(state) ?? false;
    return { reached, feedbackKeys: [] };
  },
} satisfies Simulation<BrainState>;
