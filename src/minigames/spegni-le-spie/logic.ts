// Tasti con la luce dentro: ogni pressione cambia il tasto e i suoi vicini. Le figure sono numeri,
// un bit per tasto, riga dopo riga.

import { seeded } from '../shell/random';

export interface Board {
  rows: number;
  cols: number;
  /** Le pressioni che bastano, e non meno. */
  moves: number;
}

export const LEVELS: readonly Board[] = [
  { rows: 3, cols: 3, moves: 2 },
  { rows: 3, cols: 3, moves: 4 },
  { rows: 3, cols: 4, moves: 4 },
  { rows: 4, cols: 4, moves: 5 },
  { rows: 4, cols: 4, moves: 6 },
  { rows: 4, cols: 5, moves: 7 },
];

/** Dopo queste mosse oltre il minimo si indica un tasto giusto. */
export const HELP_AFTER = 8;

export const count = (bits: number): number => {
  let n = 0;
  for (let left = bits; left; left &= left - 1) n++;
  return n;
};

/** Che cosa cambia premendo il tasto `at`: lui e i vicini. */
export function touched({ rows, cols }: Board, at: number): number {
  const row = Math.floor(at / cols);
  const col = at % cols;
  let bits = 1 << at;
  if (row > 0) bits |= 1 << (at - cols);
  if (row < rows - 1) bits |= 1 << (at + cols);
  if (col > 0) bits |= 1 << (at - 1);
  if (col < cols - 1) bits |= 1 << (at + 1);
  return bits;
}

/**
 * La via più corta per spegnere tutto: i tasti da premere, un bit ciascuno. Scelta la prima riga, le
 * altre vengono da sé (si preme sotto ogni spia rimasta accesa): basta provare tutte le prime righe.
 */
export function solve(board: Board, lit: number): number {
  const { rows, cols } = board;
  let best = -1;
  for (let first = 0; first < 1 << cols; first++) {
    let left = lit;
    let presses = 0;
    const push = (at: number) => {
      left ^= touched(board, at);
      presses |= 1 << at;
    };
    for (let col = 0; col < cols; col++) if (first & (1 << col)) push(col);
    for (let at = cols; at < rows * cols; at++) if (left & (1 << (at - cols))) push(at);
    if (left === 0 && (best < 0 || count(presses) < count(best))) best = presses;
  }
  return best;
}

export interface Game {
  level: Board;
  /** Le spie accese. */
  lit: number;
  moves: number;
}

export function createGame(level: number, seed: number): Game {
  const board = LEVELS[level]!;
  const random = seeded(seed);
  for (;;) {
    let presses = 0;
    let lit = 0;
    while (count(presses) < board.moves) {
      const at = Math.floor(random() * board.rows * board.cols);
      if (presses & (1 << at)) continue;
      presses |= 1 << at;
      lit ^= touched(board, at);
    }
    // Certe figure si spengono anche con meno mosse: quelle si scartano.
    if (count(solve(board, lit)) === board.moves) return { level: board, lit, moves: 0 };
  }
}

export function press(game: Game, at: number): void {
  game.lit ^= touched(game.level, at);
  game.moves++;
}

/** Un tasto che sta sulla via più corta da qui; -1 a spie spente. */
export function helpAt(game: Game): number {
  const presses = solve(game.level, game.lit);
  return presses > 0 ? 31 - Math.clz32(presses & -presses) : -1;
}

/**
 * Il tasto più vicino a un dito, fra i centri sullo schermo (fila dopo fila): vale fino a poco più di mezzo
 * passo, misurato fra i primi due. Altrove -1.
 */
export function nearest(centres: readonly (readonly [x: number, y: number])[], x: number, y: number): number {
  const [first, second] = centres;
  if (!first || !second) return -1;
  let best = -1;
  let distance = Math.hypot(second[0] - first[0], second[1] - first[1]) * 0.6;
  centres.forEach(([cx, cy], at) => {
    const away = Math.hypot(cx - x, cy - y);
    if (away <= distance) {
      best = at;
      distance = away;
    }
  });
  return best;
}
