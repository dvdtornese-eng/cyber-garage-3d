// Lo specchio: metà disegno è sulla lavagna, l'altra metà la mette il giocatore, riflessa.
// Regole e disegni, senza scena né DOM.

import { seeded } from '../shell/random';

/** Come si riflette: specchio in piedi, specchio coricato, mezzo giro intorno al centro. */
export type Kind = 'side' | 'down' | 'turn';

export interface Level {
  cols: number;
  rows: number;
  kind: Kind;
  colors: 1 | 2;
  /** Secondi a disposizione; 0: senza tempo. */
  time: number;
  /** Il disegno si copre: va ricordato. */
  memory: boolean;
  /** La metà già disegnata, riga per riga: `a` giallo, `b` azzurro. */
  pictures: readonly (readonly string[])[];
}

/** Quanto si guarda il disegno prima che il telo scenda, e quanto dura una sbirciata. */
export const SHOW = 8;
export const PEEK = 2;

export const LEVELS: readonly Level[] = [
  {
    cols: 6,
    rows: 4,
    kind: 'side',
    colors: 1,
    time: 0,
    memory: false,
    // Cuore, albero, razzo.
    pictures: [
      ['.a.', 'aaa', '.aa', '..a'],
      ['..a', '.aa', 'aaa', '..a'],
      ['..a', '.aa', '.aa', 'a.a'],
    ],
  },
  {
    cols: 8,
    rows: 5,
    kind: 'side',
    colors: 1,
    time: 60,
    memory: false,
    // Robot, gatto, lampadina.
    pictures: [
      ['...a', '.aaa', '.a.a', '.aaa', '..a.'],
      ['a...', 'aa..', 'a.aa', 'a...', '.aaa'],
      ['..aa', '.a..', '.a..', '..a.', '..aa'],
    ],
  },
  {
    cols: 8,
    rows: 5,
    kind: 'side',
    colors: 2,
    time: 60,
    memory: false,
    // Robot con gli occhi, fiore, ombrello.
    pictures: [
      ['...b', '.aaa', '.aba', '.aaa', '..b.'],
      ['..aa', '.aab', '..aa', '...b', '..bb'],
      ['...a', '.aba', 'abab', '...b', '..bb'],
    ],
  },
  {
    cols: 8,
    rows: 4,
    kind: 'down',
    colors: 2,
    time: 60,
    memory: false,
    // Casa e albero, barca, montagne: si specchiano come nell'acqua.
    pictures: [
      ['.a....b.', 'aaa..bbb'],
      ['...b....', '.aaaaaa.'],
      ['.b....b.', 'aaa..aaa'],
    ],
  },
  {
    cols: 8,
    rows: 5,
    kind: 'turn',
    colors: 2,
    time: 60,
    memory: false,
    pictures: [
      ['.aaa', 'a...', 'a.bb', '...b', '....'],
      ['a...', 'aa..', '..b.', '..bb', '...a'],
      ['..a.', '..aa', 'bb..', '.b..', '....'],
    ],
  },
  {
    cols: 8,
    rows: 5,
    kind: 'side',
    colors: 2,
    time: 60,
    memory: true,
    pictures: [
      ['....', '..ab', '.a..', '.aaa', '...b'],
      ['..b.', '...a', '.aa.', '...a', '..b.'],
      ['....', '.b..', '..aa', '..ab', '.a..'],
    ],
  },
];

export interface Game {
  level: Level;
  calm: boolean;
  /** Per casella (riga * colonne + colonna): 0 vuota, 1 gialla, 2 azzurra. */
  cells: number[];
  target: readonly number[];
  elapsed: number;
  /** Livello a memoria: secondi per cui il disegno resta ancora scoperto. */
  show: number;
}

/** Le caselle già disegnate: non si toccano. */
export function isGiven({ cols, rows, kind }: Level, index: number): boolean {
  return kind === 'down' ? index < (cols * rows) / 2 : index % cols < cols / 2;
}

/** La casella di cui questa è il riflesso. */
export function mirror({ cols, rows, kind }: Level, index: number): number {
  const column = index % cols;
  const row = Math.floor(index / cols);
  const c = kind === 'down' ? column : cols - 1 - column;
  const r = kind === 'side' ? row : rows - 1 - row;
  return r * cols + c;
}

export function createGame(index: number, seed: number, calm: boolean): Game {
  const level = LEVELS[index]!;
  const picture = level.pictures[Math.floor(seeded(seed)() * level.pictures.length)]!;
  const { cols, rows } = level;
  const drawn = (i: number) => '.ab'.indexOf(picture[Math.floor(i / cols)]![i % cols]!);
  const target = Array.from({ length: cols * rows }, (_, i) =>
    drawn(isGiven(level, i) ? i : mirror(level, i)),
  );
  return {
    level,
    calm,
    cells: target.map((value, i) => (isGiven(level, i) ? value : 0)),
    target,
    elapsed: 0,
    show: level.memory ? (calm ? SHOW * 2 : SHOW) : 0,
  };
}

export const isWon = (game: Game): boolean => game.cells.every((value, i) => value === game.target[i]);

/** Secondi che restano; null se qui il tempo non conta. */
export const timeLeft = ({ level, calm, elapsed }: Game): number | null =>
  level.time && !calm ? Math.max(0, Math.ceil(level.time - elapsed)) : null;

export const isOver = (game: Game): boolean => isWon(game) || timeLeft(game) === 0;

export const isCovered = (game: Game): boolean => game.level.memory && game.show <= 0;

/** L'unico gesto: la casella passa al colore dopo, e poi torna vuota. */
export function press(game: Game, index: number): boolean {
  if (isOver(game) || isGiven(game.level, index)) return false;
  game.cells[index] = (game.cells[index]! + 1) % (game.level.colors + 1);
  // Chi comincia a mettere calamite ha finito di guardare.
  game.show = 0;
  return true;
}

export function peek(game: Game): boolean {
  if (isOver(game) || !isCovered(game)) return false;
  game.show = game.calm ? PEEK * 2 : PEEK;
  return true;
}

export function step(game: Game, delta: number): void {
  if (isOver(game)) return;
  game.elapsed += delta;
  game.show = Math.max(0, game.show - delta);
}

/** Calamite che mancano al conto (sotto zero: ce ne sono di troppo). */
export function left({ level, cells, target }: Game): number {
  let n = 0;
  for (let i = 0; i < cells.length; i++)
    if (!isGiven(level, i)) n += Number(target[i] !== 0) - Number(cells[i] !== 0);
  return n;
}

/** Una calamita messa dove, o del colore che, lo specchio non dice. */
export const isWrong = (game: Game, index: number): boolean =>
  game.cells[index] !== 0 && game.cells[index] !== game.target[index];

/** La prima casella da sistemare; -1 se è tutto a posto. */
export const nextCell = (game: Game): number => game.cells.findIndex((value, i) => value !== game.target[i]);

/** Il record: secondi impiegati, almeno uno (zero vorrebbe dire «nessun record»). */
export const score = (game: Game): number => Math.max(1, Math.ceil(game.elapsed));
