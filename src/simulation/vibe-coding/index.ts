// Vibe coding: la richiesta diventa un programma, il programma comanda un cartello.
// Le risposte sono preparate (nessuna AI), ma il cartello segue davvero la regola scelta.

import type { Id, SimAction, SimResult, Simulation } from '../../contracts';

export type Sitter = 'none' | 'person' | 'bag';
/** Che cosa il programma considera occupato. */
export type Rule = 'people' | 'people-bags' | 'always-busy';

export type VibeState = {
  asked: boolean;
  blocks: string[];
  seats: Sitter[];
  rule: Rule;
  diagnosed: boolean;
  /** Che cosa si è visto sul cartello dopo la correzione. */
  seen: { free: boolean; busy: boolean };
};

export const REQUESTS = ['vaga', 'chiara', 'enorme'] as const;
export const BLOCKS = ['conta', 'togli', 'decidi'] as const;
export const BLOCK_CHOICES = ['decidi', 'conta', 'musica', 'togli'] as const;
export const DIAGNOSES = ['spento', 'zaino', 'persone'] as const;
export const IMPROVEMENTS = ['meglio', 'zaini', 'sempre'] as const;
export const SITTERS: readonly Sitter[] = ['none', 'person', 'bag'];

export const built = (state: VibeState): boolean => state.blocks.length === BLOCKS.length;

/** Posti liberi secondo il programma, che può sbagliare. */
export function counted(state: VibeState): number {
  if (state.rule === 'always-busy') return 0;
  return state.seats.filter((who) => who === 'none' || (who === 'bag' && state.rule === 'people')).length;
}

/** Posti davvero liberi. */
export const truly = (state: VibeState): number => state.seats.filter((who) => who === 'none').length;

/** La scritta del cartello, o null se il programma non c'è ancora. */
export function sign(state: VibeState): 'free' | 'busy' | null {
  if (!built(state)) return null;
  return counted(state) > 0 ? 'free' : 'busy';
}

const look = (state: VibeState): VibeState => {
  if (state.rule !== 'people-bags') return state;
  const shown = sign(state);
  return {
    ...state,
    seen: { free: state.seen.free || shown === 'free', busy: state.seen.busy || shown === 'busy' },
  };
};

function apply(state: VibeState, action: SimAction): SimResult<VibeState> {
  const no = (feedbackKey?: string): SimResult<VibeState> => ({
    state,
    accepted: false,
    ...(feedbackKey && { feedbackKey }),
  });
  const yes = (change: Partial<VibeState>, feedbackKey?: string): SimResult<VibeState> => ({
    state: look({ ...state, ...change }),
    accepted: true,
    ...(feedbackKey && { feedbackKey }),
  });
  const card = String(action.card);

  switch (action.type) {
    case 'ask':
      if (state.asked) return no();
      if (card !== 'chiara') return no(`vibe.hint.${card}`);
      return yes({ asked: true });
    case 'place': {
      const block = String(action.block);
      if (!state.asked || built(state)) return no();
      if (block === 'musica') return no('vibe.hint.musica');
      if (block !== BLOCKS[state.blocks.length]) return no('vibe.hint.order');
      return yes({ blocks: [...state.blocks, block] });
    }
    case 'seat': {
      const seat = Number(action.seat);
      const who = String(action.who) as Sitter;
      if (!built(state) || !(seat >= 0 && seat < state.seats.length) || !SITTERS.includes(who)) return no();
      return yes({ seats: state.seats.map((old, i) => (i === seat ? who : old)) });
    }
    case 'diagnose':
      if (card !== 'zaino') return no(`vibe.hint.${card}`);
      return yes({ diagnosed: true });
    case 'improve': {
      if (!built(state)) return no();
      if (card === 'meglio') return no('vibe.hint.meglio');
      const rule: Rule = card === 'zaini' ? 'people-bags' : 'always-busy';
      return yes(
        { rule, seen: { free: false, busy: false } },
        rule === 'always-busy' ? 'vibe.hint.sempre' : undefined,
      );
    }
    default:
      return no();
  }
}

const full = (state: VibeState) => truly(state) === 0 && state.seats.includes('bag');

const GOALS: Record<string, (state: VibeState) => boolean> = {
  asked: (s) => s.asked,
  built,
  exposed: (s) => built(s) && full(s) && sign(s) === 'free',
  diagnosed: (s) => s.diagnosed,
  improved: (s) => s.rule === 'people-bags',
  verified: (s) => s.rule === 'people-bags' && s.seen.free && s.seen.busy,
};

export default {
  id: 'vibe-coding',
  version: 1,
  goalIds: Object.keys(GOALS),
  initial: (): VibeState => ({
    asked: false,
    blocks: [],
    seats: ['none', 'none', 'none', 'none'],
    rule: 'people',
    diagnosed: false,
    seen: { free: false, busy: false },
  }),
  apply,
  check(state: VibeState, goalId: Id) {
    const reached = GOALS[goalId]?.(state) ?? false;
    const wrong = !reached && goalId === 'exposed' && truly(state) > 0;
    return { reached, feedbackKeys: wrong ? ['vibe.hint.fill'] : [] };
  },
} satisfies Simulation<VibeState>;
