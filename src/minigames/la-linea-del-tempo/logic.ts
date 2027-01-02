// La linea del tempo: le regole. Un pomeriggio da rimettere in fila con indizi che vanno d'accordo. Niente scena, niente DOM.

import { seeded } from '../shell/random';

/** Pezzi in tutto, quanti sono foglietti, macchine avanti di un'ora, controlli (0 = senza limite). */
export const LEVELS = [
  { pieces: 4, notes: 0, shadows: false, refill: false, wrong: 0, checks: 0 },
  { pieces: 5, notes: 0, shadows: true, refill: false, wrong: 0, checks: 3 },
  { pieces: 6, notes: 2, shadows: true, refill: false, wrong: 0, checks: 3 },
  { pieces: 7, notes: 2, shadows: true, refill: false, wrong: 1, checks: 3 },
  { pieces: 8, notes: 2, shadows: true, refill: true, wrong: 1, checks: 3 },
  { pieces: 9, notes: 3, shadows: true, refill: true, wrong: 2, checks: 2 },
] as const;

/** Minuti fra un pezzo e il successivo, e di quanto va avanti un orologio sbagliato. */
export const STEP = 25;
export const AHEAD = 60;
/** Quante foto hanno l'ombra: così una coppia vicina su quattro non la può usare. */
const SUNNY = Math.sqrt(0.75);
/** Il simbolo del telefono; 0..2 sono quelli delle macchine fotografiche. */
export const PHONE = 3;

export interface Piece {
  /** La cosa che si vede nella foto, o di cui parla il foglietto (0..8). */
  thing: number;
  note: boolean;
  /** Quanto caffè c'è nella tazza, 0..1. */
  coffee: number;
  /** Da che parte va l'ombra, in radianti come una lancetta (0 = in su). null: sole coperto. */
  sun: number | null;
  /** C'è la caffettiera: la tazza è già stata riempita. */
  pot: boolean;
  /** 0: orologio giusto; 1: la macchina di Elio; 2: il telefono. */
  machine: number;
}

export interface Puzzle {
  level: number;
  /** Nell'ordine vero. */
  pieces: Piece[];
  /** Il primo pezzo dopo il rabbocco (= quanti pezzi, se non c'è). */
  rif: number;
  /** L'ora vera del primo pezzo, in minuti. */
  start: number;
  /** Le foto hanno l'ora stampata (solo dove un orologio può sbagliare: altrimenti basterebbe leggerla). */
  stamped: boolean;
  /** Il simbolo sul bordo delle foto, per macchina. */
  marks: readonly number[];
  /** Come stanno sparsi sul tavolo: indici dell'ordine vero. */
  mess: number[];
}

function shuffle<T>(random: () => number, items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
  return items;
}

const sorted = (list: readonly number[]) => list.every((v, i) => !i || list[i - 1]! < v);

/** L'ora stampata sulla foto `i`, giusta o no. */
export const printed = (p: Puzzle, i: number) => p.start + i * STEP + (p.pieces[i]!.machine ? AHEAD : 0);

export function puzzle(level: number, seed: number): Puzzle {
  const rules = LEVELS[level]!;
  const n = rules.pieces;
  const random = seeded(seed * 31 + level);
  const indexes = Array.from({ length: n }, (_, i) => i);
  for (;;) {
    const photos = shuffle(random, [...indexes]).slice(0, n - rules.notes);
    const rif = rules.refill ? 2 + Math.floor(random() * (n - 3)) : n;
    const machine = indexes.map(() => 0);
    for (let m = 1; m <= rules.wrong; m++)
      for (const i of shuffle(
        random,
        photos.filter((i) => !machine[i]),
      ).slice(0, 2))
        machine[i] = m;
    // L'orologio sbagliato deve ingannare davvero: le ore delle foto, da sole, darebbero un altro ordine.
    const byStamp = [...photos].sort(
      (a, b) => a * STEP + (machine[a] ? AHEAD : 0) - b * STEP - (machine[b] ? AHEAD : 0),
    );
    if (rules.wrong && sorted(byStamp)) continue;
    const longest = rules.refill ? Math.max(rif, n - rif) : n;
    const drop = Math.min(0.22, 0.74 / (longest - 1));
    const things = shuffle(random, [0, 1, 2, 3, 4, 5, 6, 7, 8]);
    const pieces = indexes.map((i): Piece => {
      const note = !photos.includes(i);
      // Le due foto attorno al rabbocco hanno sempre l'ombra: lì la tazza non basta.
      const sure = rules.refill && (i === rif || i === rif - 1);
      const lit = rules.shadows && (random() < SUNNY || sure);
      return {
        thing: things[i]!,
        note,
        coffee: 0.94 - (i < rif ? i : i - rif) * drop,
        sun: lit ? ((i / (n - 1)) * 2 - 1) * 1.4 : null,
        pot: i >= rif,
        machine: machine[i]!,
      };
    });
    const shapes = shuffle(random, [0, 1, 2]);
    const mess = shuffle(random, [...indexes]);
    while (sorted(mess)) shuffle(random, mess);
    return {
      level,
      pieces,
      rif,
      start: 14 * 60 + 5 * Math.floor(random() * 5),
      stamped: rules.wrong > 0,
      marks: [shapes[0]!, shapes[1]!, rules.wrong > 1 ? PHONE : shapes[2]!],
      mess,
    };
  }
}

export type Clue = 'tazza' | 'ombra' | 'foglietto';

/** Che cosa dimostra che il pezzo `i` viene prima di `i + 1`. */
export function clues(p: Puzzle, i: number): Clue[] {
  const a = p.pieces[i]!;
  const b = p.pieces[i + 1]!;
  if (a.note || b.note) return ['foglietto'];
  const list: Clue[] = [];
  if (a.pot === b.pot) list.push('tazza');
  if (a.sun !== null && b.sun !== null) list.push('ombra');
  return list;
}

export type Why = 'ora' | 'piena' | 'ombra' | 'foglietto' | 'tazza';

/** L'indizio che smentisce «`x` prima di `y`», quando in verità `y` viene prima. */
function why(p: Puzzle, x: number, y: number): Why {
  const a = p.pieces[x]!;
  const b = p.pieces[y]!;
  if (a.note || b.note) return 'foglietto';
  if (p.stamped && (a.machine || b.machine) && printed(p, x) < printed(p, y)) return 'ora';
  if (a.pot !== b.pot) return 'piena';
  return a.sun !== null && b.sun !== null ? 'ombra' : 'tazza';
}

/** La prima coppia al contrario nella fila (`line`: indici dell'ordine vero), o null se è tutta giusta. */
export function check(p: Puzzle, line: readonly number[]): { x: number; y: number; why: Why } | null {
  for (let j = 0; j + 1 < line.length; j++) {
    const x = line[j]!;
    const y = line[j + 1]!;
    if (x > y) return { x, y, why: why(p, x, y) };
  }
  return null;
}

/** I posti stanno su due file, letti da sinistra a destra: dove cade il posto `k` di `n`. */
export function cell(k: number, n: number): { col: number; row: 0 | 1; cols: number } {
  const cols = Math.ceil(n / 2);
  return { col: k % cols, row: k < cols ? 0 : 1, cols };
}

/** La fila dopo aver messo `piece` al posto `at`: gli altri scorrono. */
export function moved(line: readonly number[], piece: number, at: number): number[] {
  const next = line.filter((other) => other !== piece);
  next.splice(Math.max(0, Math.min(at, next.length)), 0, piece);
  return next;
}

export const hhmm = (minutes: number) =>
  `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
