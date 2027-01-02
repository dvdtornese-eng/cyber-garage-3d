// Archivio di «Niente sparisce»: documenti con una data, copie di lavoro, fila in ordine e cose che non tornano.
// I documenti arrivano dall'attività (`setup`); qui ci sono solo le regole.

import type { Id, Json, SimAction, SimResult, Simulation, TextKey } from '../../contracts';

export type ArchiveDocument = {
  id: Id;
  kind: string;
  day: number;
  /** Ora del giorno, da 0 a 23. */
  hour: number;
  textKey: TextKey;
  /** L'originale da cui è stata fatta la copia. */
  copyOf?: Id;
  edited: boolean;
  read: boolean;
  noteKey?: TextKey;
};
export type ArchiveFlag = { a: Id; b: Id; reason?: TextKey };

export type ArchiveState = {
  documents: ArchiveDocument[];
  order: Id[];
  flags: ArchiveFlag[];
};

type Params = { ids?: Id[]; copies?: boolean; sequence?: Id[]; pairs?: [Id, Id][] };

const GOALS = ['original-safe', 'ordered', 'explained'] as const;

const no = (state: ArchiveState, feedbackKey: TextKey): SimResult<ArchiveState> => ({
  state,
  accepted: false,
  feedbackKey,
});
const yes = (state: ArchiveState): SimResult<ArchiveState> => ({ state, accepted: true });

const find = (state: ArchiveState, id: unknown) => state.documents.find((doc) => doc.id === id);

/** In fila e nei confronti una copia vale quanto il suo originale. */
const origin = (state: ArchiveState, id: Id): Id => find(state, id)?.copyOf ?? id;

const flagged = (state: ArchiveState, a: Id, b: Id): boolean => {
  const [x, y] = [origin(state, a), origin(state, b)];
  return state.flags.some((flag) => {
    const [p, q] = [origin(state, flag.a), origin(state, flag.b)];
    return (p === x && q === y) || (p === y && q === x);
  });
};

const replace = (state: ArchiveState, next: ArchiveDocument): ArchiveState => ({
  ...state,
  documents: state.documents.map((doc) => (doc.id === next.id ? next : doc)),
});

const archive: Simulation<ArchiveState> = {
  id: 'archive',
  version: 1,
  goalIds: GOALS,
  initial: () => ({ documents: [], order: [], flags: [] }),
  apply(state, action: SimAction) {
    if (action.type === 'flag') {
      const a = find(state, action.a);
      const b = find(state, action.b);
      if (!a || !b) return no(state, 'archive.pick');
      if (origin(state, a.id) === origin(state, b.id)) return no(state, 'archive.same-document');
      if (flagged(state, a.id, b.id)) return no(state, 'archive.already-flagged');
      const reason = typeof action.reason === 'string' ? { reason: action.reason } : {};
      return yes({ ...state, flags: [...state.flags, { a: a.id, b: b.id, ...reason }] });
    }

    const doc = find(state, action.id);
    if (!doc) return no(state, 'archive.pick');
    switch (action.type) {
      case 'read':
        return yes(replace(state, { ...doc, read: true }));
      case 'copy': {
        if (doc.copyOf !== undefined) return no(state, 'archive.copy-of-copy');
        const id = `${doc.id}-copy`;
        if (find(state, id)) return no(state, 'archive.already-copied');
        return yes({ ...state, documents: [...state.documents, { ...doc, id, copyOf: doc.id }] });
      }
      case 'edit': {
        if (typeof action.note !== 'string') return no(state, 'archive.pick');
        const next = replace(state, { ...doc, edited: true, noteKey: action.note });
        // Sull'originale si può sbagliare: lo si dice subito, e con `restore` si torna indietro.
        return doc.copyOf === undefined
          ? { ...yes(next), feedbackKey: 'archive.original-touched' }
          : yes(next);
      }
      case 'restore': {
        if (!doc.edited) return no(state, 'archive.nothing-to-restore');
        const clean = { ...doc, edited: false };
        delete clean.noteKey;
        return yes(replace(state, clean));
      }
      case 'place': {
        const others = state.order.filter((id) => origin(state, id) !== origin(state, doc.id));
        const slot = action.slot;
        if (typeof slot !== 'number' || !Number.isInteger(slot) || slot < 0 || slot > others.length)
          return no(state, 'archive.pick');
        return yes({ ...state, order: [...others.slice(0, slot), doc.id, ...others.slice(slot)] });
      }
      default:
        return no(state, 'archive.pick');
    }
  },
  check(state, goalId, params?: Json) {
    const { ids = [], copies = false, sequence = [], pairs = [] } = (params ?? {}) as Params;
    let missing: TextKey | undefined;
    if (goalId === 'original-safe') {
      if (ids.length === 0 || ids.some((id) => find(state, id)?.edited !== false))
        missing = 'archive.original-changed';
      else if (copies && ids.some((id) => !state.documents.some((doc) => doc.copyOf === id)))
        missing = 'archive.copy-missing';
    } else if (goalId === 'ordered') {
      const right = sequence.every((id, slot) => {
        const placed = state.order[slot];
        return placed !== undefined && origin(state, placed) === origin(state, id);
      });
      if (sequence.length === 0 || !right) missing = 'archive.order-wrong';
    } else if (goalId === 'explained') {
      if (pairs.length === 0 || !pairs.every(([a, b]) => flagged(state, a, b)))
        missing = 'archive.explain-more';
    } else missing = 'archive.pick';
    return { reached: missing === undefined, feedbackKeys: missing === undefined ? [] : [missing] };
  },
};

export default archive;
