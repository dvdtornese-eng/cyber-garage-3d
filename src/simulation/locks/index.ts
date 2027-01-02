// «Chiavi e segreti»: una serratura a cifre, un mazzo di chiavi e il registro degli accessi.
// Codice, chiavi e voci possono arrivare dall'attività (`setup`); qui ci sono solo le regole.

import type { Json, SimAction, SimResult, Simulation, TextKey } from '../../contracts';

export type LockKey = {
  id: string;
  /** Una chiave è a posto con una persona sola e una porta sola: due nomi vuol dire copiata. */
  holders: string[];
  doors: string[];
};

export type LogEntry = {
  id: string;
  who: string;
  /** Ora, da 0 a 23. */
  at: number;
  door: string;
  key: string;
  /** La chiave usata era valida. */
  ok: boolean;
};

/** `none`: voce regolare; `key` e `hour`: sospetta, con il motivo. */
export type LockMark = 'none' | 'key' | 'hour';

export type LockState = {
  code: number[];
  /** Tentativi concessi prima del blocco, e quelli già fatti. */
  tries: number;
  used: number;
  open: boolean;
  keys: LockKey[];
  log: LogEntry[];
  /** Voce del registro → come è stata segnata. */
  marks: { [entry: string]: string };
};

const GOALS = ['strong', 'keyed', 'explained'] as const;
// Le cifre del codice sono fisse: a parità di azioni, stesso risultato.
const CODE = [4, 7, 1, 9, 2, 6];
const MAX_TRIES = 1000;
// Si considera normale l'orario dalle 7 alle 20 comprese.
const FIRST_HOUR = 7;
const LAST_HOUR = 20;

const whole = (value: unknown, min: number, max: number): value is number =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max;

const reasons = (entry: LogEntry): LockMark[] => {
  const found: LockMark[] = [];
  if (!entry.ok) found.push('key');
  if (entry.at < FIRST_HOUR || entry.at > LAST_HOUR) found.push('hour');
  return found.length ? found : ['none'];
};

const yes = (state: LockState, feedbackKey?: TextKey): SimResult<LockState> => ({
  state,
  accepted: true,
  ...(feedbackKey && { feedbackKey }),
});

const no = (state: LockState, feedbackKey: TextKey = 'locks.invalid'): SimResult<LockState> => ({
  state,
  accepted: false,
  feedbackKey,
});

// Cambiare la serratura la richiude e azzera i tentativi.
function setLock(state: LockState, { digits, tries }: SimAction): SimResult<LockState> {
  if (digits === undefined && tries === undefined) return no(state);
  if (digits !== undefined && !whole(digits, 1, CODE.length)) return no(state);
  if (tries !== undefined && !whole(tries, 1, MAX_TRIES)) return no(state);
  return yes({
    ...state,
    code: digits === undefined ? state.code : CODE.slice(0, digits),
    tries: tries ?? state.tries,
    used: 0,
    open: false,
  });
}

function guess(state: LockState, { digits }: SimAction): SimResult<LockState> {
  if (state.open) return no(state, 'locks.open');
  if (state.used >= state.tries) return no(state, 'locks.blocked');
  if (typeof digits !== 'string' || digits.length !== state.code.length || !/^\d+$/.test(digits))
    return no(state);
  const open = digits === state.code.join('');
  const used = state.used + 1;
  const key = open ? 'locks.open' : used >= state.tries ? 'locks.blocked' : 'locks.wrong';
  return yes({ ...state, used, open }, key);
}

// Consegnare una chiave la scrive sul registro: da lì in poi ha solo quella persona e quella porta.
function hand(state: LockState, { key, to, door }: SimAction): SimResult<LockState> {
  if (!state.keys.some((k) => k.id === key) || typeof to !== 'string' || !to) return no(state);
  if (typeof door !== 'string' || !door) return no(state);
  return yes({
    ...state,
    keys: state.keys.map((k) => (k.id === key ? { ...k, holders: [to], doors: [door] } : k)),
  });
}

function mark(state: LockState, action: SimAction): SimResult<LockState> {
  const entry = state.log.find((e) => e.id === action.entry);
  const as = action.as;
  if (!entry || (as !== 'none' && as !== 'key' && as !== 'hour')) return no(state);
  const right = reasons(entry);
  if (!right.includes(as)) {
    if (right.includes('none')) return no(state, 'locks.not-suspicious');
    return no(state, as === 'none' ? 'locks.suspicious' : 'locks.wrong-reason');
  }
  return yes({ ...state, marks: { ...state.marks, [entry.id]: as } });
}

const locks: Simulation<LockState> = {
  id: 'locks',
  version: 1,
  goalIds: GOALS,
  initial: () => ({
    code: CODE.slice(0, 1),
    tries: 3,
    used: 0,
    open: false,
    keys: [],
    log: [],
    marks: {},
  }),
  apply(state, action) {
    if (action.type === 'setLock') return setLock(state, action);
    if (action.type === 'guess') return guess(state, action);
    if (action.type === 'hand') return hand(state, action);
    if (action.type === 'mark') return mark(state, action);
    return no(state);
  },
  check(state, goalId, params?: Json) {
    const missing: TextKey[] = [];
    if (goalId === 'strong') {
      const { minDigits = 4, maxTries } = (params ?? {}) as {
        minDigits?: number;
        maxTries?: number;
      };
      if (state.code.length < minDigits) missing.push('locks.short');
      if (maxTries !== undefined && state.tries > maxTries) missing.push('locks.many-tries');
    } else if (goalId === 'keyed') {
      const done = state.keys.every((k) => k.holders.length === 1 && k.doors.length === 1);
      if (!state.keys.length || !done) missing.push('locks.keys-more');
    } else if (goalId === 'explained') {
      const done = state.log.every((e) => reasons(e).some((r) => r === state.marks[e.id]));
      if (!state.log.length || !done) missing.push('locks.log-more');
    } else missing.push('locks.invalid');
    return { reached: !missing.length, feedbackKeys: missing };
  },
};

export default locks;
