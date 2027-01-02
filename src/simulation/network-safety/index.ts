// Sicurezza e reti, solo dalla parte di chi si difende: il viaggio di un messaggio, ciò che si legge
// lungo la strada, la rete dell'area pausa, le password e il messaggio truffa. Tutto è finto.

import type { Id, SimAction, SimResult, Simulation } from '../../contracts';

/** Le tappe, nell'ordine giusto. Il messaggio parte dal computer. */
export const NODES = ['computer', 'router', 'internet', 'server'] as const;
/** I tratti fra una tappa e l'altra. */
export const LINKS = ['wifi', 'cavo', 'sito'] as const;
export type Link = (typeof LINKS)[number];

export const ROUTER = {
  password: ['factory', 'strong'],
  protection: ['none', 'old', 'new'],
  updates: ['off', 'on'],
  guest: ['off', 'on'],
} as const;
export type Setting = keyof typeof ROUTER;

export const PASSWORDS = ['breve', 'nome', 'simboli', 'frase'] as const;
export type Password = (typeof PASSWORDS)[number];
/** Quanto regge: 0 si indovina subito, 2 regge bene. */
export const STRENGTH: Record<Password, 0 | 1 | 2> = { breve: 0, nome: 0, simboli: 1, frase: 2 };

/** Le parti del messaggio che si possono toccare; non tutte sono un segnale. */
export const PARTS = ['mittente', 'saluto', 'fretta', 'richiesta', 'link', 'firma'] as const;
export const CLUES = ['mittente', 'fretta', 'richiesta', 'link'] as const;
export const REPLIES = ['apri', 'rispondi', 'segnala'] as const;

export type NetState = {
  /** Quante tappe ha raggiunto il messaggio: 1 è il computer. */
  reached: number;
  inspected: string[];
  /** Il sito usa la connessione cifrata. */
  sealed: boolean;
  router: Record<Setting, string>;
  password: Password | '';
  second: boolean;
  found: string[];
  reply: string;
};

/** true se chi sta su quel tratto può leggere il messaggio. */
export const readable = (state: Pick<NetState, 'sealed' | 'router'>, link: Link): boolean =>
  !state.sealed && (link !== 'wifi' || state.router.protection === 'none');

/** Sconosciuti collegati alla rete: diminuiscono quando il router è protetto. */
export function strangers({ router }: Pick<NetState, 'router'>): number {
  const open = router.protection === 'none' ? 2 : router.protection === 'old' ? 1 : 0;
  return open + (router.password === 'factory' ? 1 : 0);
}

const keyed = ({ router }: NetState) => router.password === 'strong';
const secured = (state: NetState) => keyed(state) && state.router.protection === 'new';

function apply(state: NetState, action: SimAction): SimResult<NetState> {
  const no = (feedbackKey?: string): SimResult<NetState> => ({
    state,
    accepted: false,
    ...(feedbackKey && { feedbackKey }),
  });
  const yes = (change: Partial<NetState>, feedbackKey?: string): SimResult<NetState> => ({
    state: { ...state, ...change },
    accepted: true,
    ...(feedbackKey && { feedbackKey }),
  });
  const id = String(action.id);

  switch (action.type) {
    case 'hop': {
      if (state.reached >= NODES.length) return no();
      if (id !== NODES[state.reached]) return no('net.hint.order');
      return yes({ reached: state.reached + 1 });
    }
    case 'inspect': {
      if (!(LINKS as readonly string[]).includes(id)) return no();
      const note = readable(state, id as Link) ? 'net.hint.open' : `net.hint.closed.${id}`;
      if (state.inspected.includes(id)) return yes({}, note);
      return yes({ inspected: [...state.inspected, id] }, note);
    }
    case 'seal':
      return state.sealed ? no() : yes({ sealed: true });
    case 'router': {
      const setting = String(action.setting) as Setting;
      const value = String(action.value);
      if (!(setting in ROUTER) || !(ROUTER[setting] as readonly string[]).includes(value)) return no();
      const worse = setting === 'protection' && value !== 'new';
      return yes(
        { router: { ...state.router, [setting]: value } },
        worse ? `net.hint.protection.${value}` : undefined,
      );
    }
    case 'password': {
      if (!(PASSWORDS as readonly string[]).includes(id)) return no();
      return yes(
        { password: id as Password },
        STRENGTH[id as Password] < 2 ? `net.hint.password.${id}` : undefined,
      );
    }
    case 'second':
      return yes({ second: !state.second });
    case 'flag': {
      if (!(PARTS as readonly string[]).includes(id)) return no();
      if (!(CLUES as readonly string[]).includes(id)) return no(`net.hint.fine.${id}`);
      if (state.found.includes(id)) return no();
      return yes({ found: [...state.found, id] }, `net.clue.${id}`);
    }
    case 'reply':
      if (!(REPLIES as readonly string[]).includes(id)) return no();
      if (id !== 'segnala') return no(`net.hint.reply.${id}`);
      return yes({ reply: id });
    default:
      return no();
  }
}

const GOALS: Record<string, (state: NetState) => boolean> = {
  delivered: (s) => s.reached === NODES.length,
  looked: (s) => LINKS.every((link) => s.inspected.includes(link)),
  sealed: (s) => s.sealed,
  keyed,
  secured,
  strong: (s) => s.password !== '' && STRENGTH[s.password] === 2 && s.second,
  spotted: (s) => CLUES.every((clue) => s.found.includes(clue)),
  reported: (s) => s.reply === 'segnala',
};

export default {
  id: 'network-safety',
  version: 1,
  goalIds: Object.keys(GOALS),
  initial: (): NetState => ({
    reached: 1,
    inspected: [],
    sealed: false,
    router: { password: 'factory', protection: 'old', updates: 'off', guest: 'off' },
    password: '',
    second: false,
    found: [],
    reply: '',
  }),
  apply,
  check(state: NetState, goalId: Id) {
    return { reached: GOALS[goalId]?.(state) ?? false, feedbackKeys: [] };
  },
} satisfies Simulation<NetState>;
