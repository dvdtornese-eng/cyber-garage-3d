// Dentro il robottino: chi tiene fermo chi, e che cosa si può rimettere. Regole e numeri, senza scena né DOM.
// La tabella e i livelli sono quelli provati nella scheda.

import { seeded } from '../shell/random';

export const PIECES = [
  'coperchio',
  'vite-1',
  'vite-2',
  'batteria',
  'connettore',
  'scheda',
  'vite-3',
  'vite-4',
  'telaio',
  'motore',
  'ingranaggio',
  'ruota',
] as const;
export type Piece = (typeof PIECES)[number];

/** Chi tiene fermo ciascun pezzo: finché c'è, non si sfila. */
export const HOLD: Readonly<Record<Piece, readonly Piece[]>> = {
  coperchio: ['vite-1', 'vite-2'],
  'vite-1': [],
  'vite-2': [],
  batteria: ['coperchio'],
  connettore: ['coperchio'],
  scheda: ['coperchio', 'connettore'],
  'vite-3': ['scheda'],
  'vite-4': ['batteria'],
  telaio: ['scheda', 'batteria', 'vite-3', 'vite-4'],
  motore: ['telaio'],
  ingranaggio: ['motore'],
  ruota: ['ingranaggio'],
};

/** Ogni vite entra solo se c'è il pezzo che stringe. */
const SEAT: Partial<Record<Piece, Piece>> = {
  'vite-1': 'coperchio',
  'vite-2': 'coperchio',
  'vite-3': 'telaio',
  'vite-4': 'telaio',
};
export const isScrew = (piece: Piece): boolean => piece in SEAT;
export const seatOf = (piece: Piece): Piece | undefined => SEAT[piece];

/** Da che parte si sfila. */
export type Way = 'up' | 'side' | 'back' | 'turn';
export const WAY: Readonly<Record<Piece, Way>> = {
  coperchio: 'up',
  'vite-1': 'turn',
  'vite-2': 'turn',
  batteria: 'side',
  connettore: 'side',
  scheda: 'up',
  'vite-3': 'turn',
  'vite-4': 'turn',
  telaio: 'up',
  motore: 'back',
  ingranaggio: 'side',
  ruota: 'side',
};

export interface Level {
  /** I pezzi che possono essere rotti. Più di uno: non si sa quale. */
  broken: readonly Piece[];
  /** Ricambi fra cui scegliere. */
  spares: number;
  /** Si parte col coperchio già tolto. */
  open: boolean;
}

const level = (broken: readonly Piece[], spares: number, open = false): Level => ({ broken, spares, open });

export const LEVELS: readonly Level[] = [
  level(['batteria'], 1),
  level(['scheda'], 2),
  level(['motore'], 2, true),
  level(['ingranaggio'], 3, true),
  level(['ingranaggio', 'motore'], 3),
  level(['ruota', 'ingranaggio', 'scheda'], 3),
];
/** All'ultimo livello si guarda prima come si muove. */
export const SYMPTOM_LEVEL = LEVELS.length - 1;

export interface Game {
  level: number;
  broken: Piece;
  /** I pezzi smontati, nell'ordine in cui stanno sul tappeto. */
  out: Piece[];
  /** Il pezzo rotto è stato cambiato. */
  fixed: boolean;
  /** I ricambi come stanno nel vassoio: 0 è quello uguale, gli altri somigliano. */
  spares: readonly number[];
  /** I denti dell'ingranaggio giusto. */
  teeth: number;
  /** Gesti a vuoto: è il record. */
  wasted: number;
  won: boolean;
}

export function createGame(index: number, seed: number): Game {
  const rules = LEVELS[index]!;
  const random = seeded(seed);
  const pick = (n: number) => Math.floor(random() * n);
  const broken = rules.broken[pick(rules.broken.length)]!;
  const bag = Array.from({ length: rules.spares }, (_, i) => i);
  const spares = Array.from({ length: rules.spares }, () => bag.splice(pick(bag.length), 1)[0]!);
  return {
    level: index,
    broken,
    out: rules.open ? ['vite-1', 'vite-2', 'coperchio'] : [],
    fixed: false,
    spares,
    teeth: 9 + pick(3),
    wasted: 0,
    won: false,
  };
}

export const isOut = (game: Game, piece: Piece): boolean => game.out.includes(piece);

/** Chi tiene ancora fermo il pezzo. */
export const blockers = (game: Game, piece: Piece): Piece[] => HOLD[piece].filter((p) => !isOut(game, p));

export const isFree = (game: Game, piece: Piece): boolean =>
  !isOut(game, piece) && blockers(game, piece).length === 0;

export function remove(game: Game, piece: Piece): 'ok' | 'held' | 'gone' {
  if (game.won || isOut(game, piece)) return 'gone';
  if (blockers(game, piece).length) {
    game.wasted++;
    return 'held';
  }
  game.out.push(piece);
  return 'ok';
}

/** Che cosa impedisce di rimettere un pezzo: prima si toglie `off`, prima si rimette `first`. */
export function missing(game: Game, piece: Piece): { off: Piece[]; first: Piece[] } {
  const seat = SEAT[piece];
  return {
    off: blockers(game, piece),
    // Sotto ci va ciò che il pezzo tiene fermo. Le viti no: si possono dimenticare.
    first: PIECES.filter((p) => isOut(game, p) && (p === seat || (!isScrew(p) && HOLD[p].includes(piece)))),
  };
}

export function canPut(game: Game, piece: Piece): boolean {
  if (game.won || !isOut(game, piece) || (piece === game.broken && !game.fixed)) return false;
  const { off, first } = missing(game, piece);
  return !off.length && !first.length;
}

function back(game: Game, piece: Piece): void {
  game.out.splice(game.out.indexOf(piece), 1);
}

export function put(game: Game, piece: Piece): 'ok' | 'blocked' | 'broken' | 'gone' {
  if (game.won || !isOut(game, piece)) return 'gone';
  if (piece === game.broken && !game.fixed) return 'broken';
  if (!canPut(game, piece)) {
    game.wasted++;
    return 'blocked';
  }
  back(game, piece);
  return 'ok';
}

/** Il ricambio nel posto `slot` del vassoio va al posto del pezzo rotto. */
export function replace(game: Game, slot: number): 'ok' | 'wrong' | 'blocked' | 'gone' {
  if (game.won || game.fixed || !isOut(game, game.broken) || game.spares[slot] === undefined) return 'gone';
  const { off, first } = missing(game, game.broken);
  const result = game.spares[slot] !== 0 ? 'wrong' : off.length || first.length ? 'blocked' : 'ok';
  if (result !== 'ok') {
    game.wasted++;
    return result;
  }
  game.fixed = true;
  back(game, game.broken);
  return 'ok';
}

/**
 * Il tasto «Accendi». `open`: manca il coperchio. `broken`: il guasto c'è ancora, si guarda che cosa fa.
 * `leftover`: è rimasta una vite sul tappeto, e il robottino parte storto.
 */
export function power(game: Game): 'open' | 'broken' | 'leftover' | 'won' {
  if (isOut(game, 'coperchio')) return 'open';
  if (!game.fixed) return 'broken';
  if (game.out.length) {
    game.wasted++;
    return 'leftover';
  }
  game.won = true;
  return 'won';
}

export type Step =
  { kind: 'remove' | 'put'; piece: Piece } | { kind: 'spare'; slot: number } | { kind: 'power' };

/** Il passo giusto da qui: serve alla prova guidata (e ai giocatori delle prove automatiche). */
export function next(game: Game): Step {
  /** Il primo pezzo libero sulla strada per arrivare a `piece`. */
  const towards = (piece: Piece): Step => {
    for (let held = blockers(game, piece); held.length; held = blockers(game, piece)) piece = held[0]!;
    return { kind: 'remove', piece };
  };
  if (!game.fixed) {
    if (!isOut(game, game.broken)) return towards(game.broken);
    // Il posto del ricambio va preparato: sotto c'è tutto, sopra niente.
    let piece = game.broken;
    for (let under = missing(game, piece).first; under.length; under = missing(game, piece).first)
      piece = under[0]!;
    const cover = blockers(game, piece)[0];
    if (cover) return towards(cover);
    return piece === game.broken ? { kind: 'spare', slot: game.spares.indexOf(0) } : { kind: 'put', piece };
  }
  // Una vite coperta: si toglie ciò che la copre. Poi le viti, che non si dimentichino.
  const buried = game.out.find((p) => isScrew(p) && !isOut(game, seatOf(p)!) && blockers(game, p).length > 0);
  if (buried) return towards(blockers(game, buried)[0]!);
  const piece =
    game.out.find((p) => isScrew(p) && canPut(game, p)) ??
    [...game.out].reverse().find((p) => canPut(game, p));
  return piece ? { kind: 'put', piece } : { kind: 'power' };
}
