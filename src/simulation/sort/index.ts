// Banco «Smista»: pezzi da mettere ognuno al suo posto, e se serve da girare dalla parte giusta.
// Pezzi e cassetti arrivano dall'attività (`setup`); qui ci sono solo le regole.

import type { Id, Json, SimAction, SimResult, Simulation, TextKey } from '../../contracts';

export type SortItem = {
  id: Id;
  nameKey: TextKey;
  /** Il cassetto giusto. */
  bin: Id;
  look: 'led' | 'card';
  /** Colore del pezzo, come `#rrggbb`. */
  color: string;
  /** Il disegno sul biglietto: un nome di `src/activities/icons.ts`, con il colore se serve. */
  picture?: string;
  /** Detto quando lo si mette nel cassetto sbagliato. */
  whyKey: TextKey;
};
export type SortBin = { id: Id; nameKey: TextKey; picture?: string };

export type SortState = {
  items: SortItem[];
  bins: SortBin[];
  /** Pezzo → cassetto in cui sta. */
  placed: { [item: string]: string };
  /** Pezzi girati al contrario. */
  turned: { [item: string]: boolean };
};

const GOALS = ['sorted', 'upright'] as const;

const no = (state: SortState, feedbackKey: TextKey): SimResult<SortState> => ({
  state,
  accepted: false,
  feedbackKey,
});

const sort: Simulation<SortState> = {
  id: 'sort',
  version: 1,
  goalIds: GOALS,
  initial: () => ({ items: [], bins: [], placed: {}, turned: {} }),
  apply(state, action: SimAction) {
    const item = state.items.find((candidate) => candidate.id === action.item);
    if (!item) return no(state, 'sort.pick');
    if (action.type === 'turn')
      return {
        state: { ...state, turned: { ...state.turned, [item.id]: !state.turned[item.id] } },
        accepted: true,
      };
    if (action.type !== 'put' || !state.bins.some((bin) => bin.id === action.bin))
      return no(state, 'sort.pick');
    // Nel cassetto sbagliato il pezzo non entra: si spiega perché e si riprova, senza niente da disfare.
    if (action.bin !== item.bin) return no(state, item.whyKey);
    return { state: { ...state, placed: { ...state.placed, [item.id]: item.bin } }, accepted: true };
  },
  check(state, goalId, params?: Json) {
    const only = (params as { bin?: string } | undefined)?.bin;
    const items = state.items.filter((item) => only === undefined || item.bin === only);
    const reached =
      goalId === 'sorted'
        ? items.length > 0 && items.every((item) => state.placed[item.id] === item.bin)
        : goalId === 'upright' && items.length > 0 && items.every((item) => !state.turned[item.id]);
    return { reached, feedbackKeys: reached ? [] : [goalId === 'sorted' ? 'sort.more' : 'sort.turn-more'] };
  },
};

export default sort;
