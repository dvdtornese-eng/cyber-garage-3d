// La moneta: regole pure. In ogni riga una levetta manda la moneta di una corsia a sinistra o a destra,
// poi si gira dall'altra parte: ricorda che qualcuno è già passato.

import { seeded } from '../shell/random';

export const LEVELS = [
  { rows: 3, slots: 4, need: 1 },
  { rows: 4, slots: 5, need: 1 },
  { rows: 4, slots: 5, need: 2 },
  { rows: 5, slots: 6, need: 2 },
  { rows: 5, slots: 6, need: 3 },
  { rows: 6, slots: 7, need: 3 },
] as const;

/** Da che parte pende una levetta: -1 sinistra, 1 destra. */
export type Lean = -1 | 1;

export interface Game {
  rows: number;
  slots: number;
  /** Il vano sotto cui aspetta la bibita. */
  target: number;
  /** Le levette com'erano: «Da capo» torna qui. */
  start: Lean[][];
  grid: Lean[][];
  /** Quale moneta (da 1) ha girato per ultima ogni levetta; 0 nessuna. */
  turnedBy: number[][];
  coins: number;
  used: number;
  /** Il minimo di monete che bastano. */
  need: number;
  won: boolean;
}

export interface Drop {
  /** La corsia a ogni riga e, in fondo, quella d'uscita. */
  path: number[];
  /** La prima levetta trovata già girata da una moneta di prima. */
  turned: { row: number; coin: number } | null;
}

const copy = (grid: readonly (readonly Lean[])[]): Lean[][] => grid.map((row) => [...row]);

/** Lascia cadere da `slot`: restituisce la strada e gira le levette toccate. Ai bordi si scende diritti. */
function fall(grid: Lean[][], slot: number): number[] {
  const path = [slot];
  let x = slot;
  for (const row of grid) {
    const lean = row[x]!;
    row[x] = lean === 1 ? -1 : 1;
    x = Math.min(row.length - 1, Math.max(0, x + lean));
    path.push(x);
  }
  return path;
}

/** Con quante monete, al meno, si arriva nel vano giusto; 0 se non bastano `limit`. */
export function fewest(grid: readonly (readonly Lean[])[], target: number, limit: number): number {
  let states = [copy(grid)];
  for (let coins = 1; coins <= limit; coins++) {
    const next: Lean[][][] = [];
    for (const state of states)
      for (let slot = 0; slot < state[0]!.length; slot++) {
        const tried = copy(state);
        if (fall(tried, slot).at(-1) === target) return coins;
        next.push(tried);
      }
    states = next;
  }
  return 0;
}

export function createGame(level: number, seed: number): Game {
  const { rows, slots, need } = LEVELS[Math.min(level, LEVELS.length - 1)]!;
  const random = seeded(seed);
  for (;;) {
    const start = Array.from({ length: rows }, () =>
      Array.from({ length: slots }, (): Lean => (random() < 0.5 ? -1 : 1)),
    );
    const target = Math.floor(random() * slots);
    if (fewest(start, target, need) !== need) continue;
    const game = { rows, slots, need, target, start, coins: need * 2 } as Game;
    restart(game);
    return game;
  }
}

export function restart(game: Game): void {
  game.grid = copy(game.start);
  game.turnedBy = game.start.map((row) => row.map(() => 0));
  game.used = 0;
  game.won = false;
}

export const isOver = (game: Game): boolean => game.won || game.used >= game.coins;

export function drop(game: Game, slot: number): Drop | null {
  if (isOver(game) || slot < 0 || slot >= game.slots) return null;
  const path = fall(game.grid, slot);
  game.used++;
  let turned: Drop['turned'] = null;
  for (let row = 0; row < game.rows; row++) {
    const coin = game.turnedBy[row]![path[row]!]!;
    if (coin && !turned) turned = { row, coin };
    game.turnedBy[row]![path[row]!] = game.used;
  }
  game.won = path.at(-1) === game.target;
  return { path, turned };
}

/** La strada che farebbe una moneta da `slot`, senza muovere niente. */
export const preview = (game: Game, slot: number): number[] => fall(copy(game.grid), slot);
