// Quattro famiglie: biglietti da riunire quattro a quattro. Regole, livelli e quadri, senza scena né DOM.
// Le parole stanno nei testi: qui una famiglia è il suo nome breve.

import { seeded } from '../shell/random';

/** Biglietti per famiglia. */
export const SIZE = 4;
/** «Più lento»: sbagli in più, dove si contano. */
export const CALM_EXTRA = 2;

export interface Level {
  families: number;
  /** Sbagli che si possono fare; null: non si perde. */
  allowed: number | null;
}

// Poi le parole trabocchetto (quinto livello) e le famiglie nascoste in come è scritta la parola (sesto).
export const LEVELS: readonly Level[] = [
  { families: 2, allowed: null },
  { families: 3, allowed: null },
  { families: 4, allowed: null },
  { families: 4, allowed: 4 },
  { families: 4, allowed: 4 },
  { families: 4, allowed: 4 },
];

/** Per livello, i quadri fra cui sceglie il seme. */
export const BOARDS: readonly (readonly (readonly string[])[])[] = [
  [
    ['attrezzi', 'bosco'],
    ['alberi', 'computer'],
    ['fiori', 'fissaggio'],
  ],
  [
    ['insetti', 'misure', 'corrente'],
    ['acque', 'programma', 'macchine'],
    ['uccelli', 'rete', 'componenti'],
  ],
  [
    ['pietre', 'protezione', 'tasti', 'sottobosco'],
    ['luce', 'saldare', 'bacche', 'comandi'],
    ['tempo', 'ferramenta', 'sito', 'albero'],
  ],
  [
    ['notte', 'taglio', 'posta', 'unita'],
    ['rumore', 'semi', 'memorie', 'stringere'],
    ['anfibi', 'ingresso', 'materiali', 'cielo'],
  ],
  // Trabocchetti: topo e stagno, bug e radice, gru e porta.
  [
    ['roditori', 'computer', 'ferme', 'elettronici'],
    ['insetti2', 'codice', 'albero', 'schermo'],
    ['zampe', 'attrezzi2', 'reti2', 'legni'],
  ],
  // La prima famiglia di ogni quadro dipende da come è scritta la parola.
  [
    ['animali', 'elettronici', 'scorrono', 'macchine'],
    ['porta', 'rete', 'alberi', 'programma'],
    ['rovescio', 'fiori', 'minuteria', 'schermo'],
  ],
];

export interface Card {
  /** Quale famiglia del quadro. */
  family: number;
  /** Quale delle sue quattro parole. */
  word: number;
}

export interface Game {
  level: Level;
  /** Le famiglie del quadro. */
  families: readonly string[];
  /** I biglietti, nell'ordine in cui sono appuntati all'inizio. */
  cards: readonly Card[];
  allowed: number | null;
  selected: number[];
  /** Le famiglie legate, nell'ordine in cui si sono trovate. */
  found: number[];
  mistakes: number;
  /** Gruppi di quattro provati: è il risultato, meno è meglio. */
  tries: number;
}

/** `close`: sbagliato, ma tre su quattro stanno insieme. */
export type Choice = 'none' | 'on' | 'off' | 'right' | 'close' | 'wrong';

const aligned = (cards: readonly Card[]): boolean =>
  cards.some(
    (_, i) => i % SIZE === 0 && cards.slice(i, i + SIZE).every((c) => c.family === cards[i]!.family),
  );

export function createGame(index: number, seed: number, calm: boolean): Game {
  const level = LEVELS[index]!;
  const random = seeded(seed);
  const families = BOARDS[index]![Math.floor(random() * BOARDS[index]!.length)]!;
  const cards: Card[] = families.flatMap((_, family) =>
    Array.from({ length: SIZE }, (_, word) => ({ family, word })),
  );
  // Nessuna riga nasce già in famiglia.
  do {
    for (let i = cards.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [cards[i], cards[j]] = [cards[j]!, cards[i]!];
    }
  } while (aligned(cards));
  return {
    level,
    families,
    cards,
    allowed: level.allowed === null ? null : level.allowed + (calm ? CALM_EXTRA : 0),
    selected: [],
    found: [],
    mistakes: 0,
    tries: 0,
  };
}

export const isLost = (game: Game): boolean => game.allowed !== null && game.mistakes > game.allowed;

export const isWon = (game: Game): boolean => !isLost(game) && game.found.length === game.families.length;

export const isOver = (game: Game): boolean => isLost(game) || isWon(game);

export const isTied = (game: Game, card: number): boolean => game.found.includes(game.cards[card]!.family);

/** Sceglie o lascia un biglietto. Il quarto scelto si controlla subito. */
export function pick(game: Game, card: number): Choice {
  if (isOver(game) || isTied(game, card)) return 'none';
  const at = game.selected.indexOf(card);
  if (at >= 0) {
    game.selected.splice(at, 1);
    return 'off';
  }
  game.selected.push(card);
  if (game.selected.length < SIZE) return 'on';
  const kin = game.selected.map((i) => game.cards[i]!.family);
  const most = Math.max(...kin.map((family) => kin.filter((f) => f === family).length));
  game.selected = [];
  game.tries++;
  if (most === SIZE) {
    game.found.push(kin[0]!);
    return 'right';
  }
  game.mistakes++;
  return most === SIZE - 1 ? 'close' : 'wrong';
}

/** A partita persa si legano anche le famiglie rimaste. */
export function reveal(game: Game): void {
  game.families.forEach((_, family) => {
    if (!game.found.includes(family)) game.found.push(family);
  });
  game.selected = [];
}

/** I biglietti riga per riga: prima le famiglie legate, poi gli altri nel loro ordine. */
export function arrange(game: Game): number[] {
  const all = game.cards.map((_, i) => i);
  return [
    ...game.found.flatMap((family) => all.filter((i) => game.cards[i]!.family === family)),
    ...all.filter((i) => !isTied(game, i)),
  ];
}

/** Il prossimo biglietto da toccare per chi si fa guidare. */
export function suggest(game: Game): number | null {
  const free = arrange(game).slice(game.found.length * SIZE);
  if (!game.selected.length) return free[0] ?? null;
  const family = game.cards[game.selected[0]!]!.family;
  // Se ce n'è uno di un'altra famiglia, si lascia quello.
  return (
    game.selected.find((i) => game.cards[i]!.family !== family) ??
    free.find((i) => game.cards[i]!.family === family && !game.selected.includes(i)) ??
    null
  );
}
