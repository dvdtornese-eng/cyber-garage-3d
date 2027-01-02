// Banco «Copia»: si blocca l'originale, si copia, si confrontano le impronte.
// L'originale non si modifica mai: le prove si fanno sulla copia.

import type { SimAction, SimResult, Simulation, TextKey } from '../../contracts';

export type CopyState = {
  original: string;
  /** Vuota: la copia non c'è ancora. */
  copy: string;
  blocked: boolean;
  /** Impronte calcolate; vuote se non ci sono ancora. */
  prints: { original: string; copy: string };
  compared: '' | 'same' | 'different';
};

const GOALS = ['blocked', 'copied', 'printed', 'matched', 'changed'] as const;

/**
 * Impronta **illustrativa**, non crittografica: FNV-1a a 32 bit e un rimescolamento, perché un solo
 * segno diverso cambi a vista tutto il codice. Non serve a proteggere niente.
 */
export function fingerprint(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** Il testo con l'ultimo segno cambiato: da «5» a «6». */
const altered = (text: string): string => text.slice(0, -1) + (text.endsWith('6') ? '5' : '6');

const yes = (state: CopyState): SimResult<CopyState> => ({ state, accepted: true });
const no = (state: CopyState, feedbackKey?: TextKey): SimResult<CopyState> => ({
  state,
  accepted: false,
  ...(feedbackKey && { feedbackKey }),
});

const copy: Simulation<CopyState> = {
  id: 'copy',
  version: 1,
  goalIds: GOALS,
  initial: () => ({
    original: '',
    copy: '',
    blocked: false,
    prints: { original: '', copy: '' },
    compared: '',
  }),
  apply(state, action: SimAction) {
    switch (action.type) {
      case 'block':
        return yes({ ...state, blocked: !state.blocked });
      case 'copy':
        if (!state.blocked) return no(state, 'copy.why.unblocked');
        if (state.copy) return no(state, 'copy.why.copied');
        return yes({ ...state, copy: state.original });
      case 'print': {
        const { on } = action;
        if (on !== 'original' && on !== 'copy') return no(state);
        if (!state[on]) return no(state, 'copy.why.nocopy');
        return yes({ ...state, prints: { ...state.prints, [on]: fingerprint(state[on]) } });
      }
      case 'compare': {
        const { original, copy: copied } = state.prints;
        if (!original || !copied) return no(state, 'copy.why.noprints');
        return yes({ ...state, compared: original === copied ? 'same' : 'different' });
      }
      case 'change':
        if (!state.copy) return no(state, 'copy.why.nocopy');
        return yes({
          ...state,
          // Un secondo cambio rimette la copia com'era.
          copy: state.copy === state.original ? altered(state.original) : state.original,
          prints: { ...state.prints, copy: '' },
          compared: '',
        });
      case 'edit-original':
        return no(state, 'copy.why.original');
      default:
        return no(state);
    }
  },
  check(state, goalId) {
    const reached =
      goalId === 'blocked'
        ? state.blocked
        : goalId === 'copied'
          ? state.copy !== ''
          : goalId === 'printed'
            ? state.prints.original !== '' && state.prints.copy !== ''
            : goalId === 'matched'
              ? state.compared === 'same'
              : goalId === 'changed' && state.compared === 'different';
    return { reached, feedbackKeys: [] };
  },
};

export default copy;
