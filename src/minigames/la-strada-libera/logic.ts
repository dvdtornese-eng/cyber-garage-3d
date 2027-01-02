// La strada libera: le capsule viaggiano nei tubi, il giocatore gira gli scambi. Regole e numeri, senza scena né DOM.
// I numeri dei livelli e la forma della rete sono quelli provati nella scheda.

import { seeded } from '../shell/random';

/** Colonne di scambi. */
export const COLUMNS = 3;
/** Quanto impiega la leva: nel frattempo quello scambio non si rigira. */
export const FLIP = 0.5;
const URGENT_SHARE = 0.3;
const URGENT_SPEED = 1.5;
const FIRST = 0.6;
/** L'ultimo tratto, dallo scambio all'arrivo, si guarda soltanto: dura un po' meno. */
const EXIT = 1.6;

export interface Level {
  /** Righe di scambi: altrettanti arrivi. */
  rows: number;
  /** Secondi fra due capsule. */
  every: number;
  /** Secondi per un tratto. */
  segment: number;
  broken: number;
  urgent: boolean;
  capsules: number;
  /** Capsule che si possono perdere. */
  allowed: number;
}

const level = (
  rows: number,
  every: number,
  segment: number,
  broken: number,
  urgent: boolean,
  capsules: number,
  allowed: number,
): Level => ({ rows, every, segment, broken, urgent, capsules, allowed });

export const LEVELS: readonly Level[] = [
  level(2, 4.2, 2.0, 0, false, 8, 8),
  level(3, 2.6, 1.9, 0, false, 12, 3),
  level(3, 2.1, 1.8, 0, true, 16, 3),
  level(4, 1.9, 1.7, 1, false, 20, 4),
  level(4, 1.7, 1.6, 1, true, 24, 5),
  level(4, 1.55, 1.5, 2, true, 28, 5),
];

/** Le due uscite dello scambio: dritto, o verso il vicino (che cambia da una colonna all'altra). */
export function outputs(rows: number, column: number, row: number): readonly [number, number] {
  const up = column % 2 === 0 ? row % 2 === 0 : row % 2 === 1;
  return [row, (row + (up ? 1 : -1) + rows) % rows];
}

export interface Capsule {
  id: number;
  /** La colonna verso cui va; COLUMNS: sta andando all'arrivo. */
  column: number;
  /** La riga su cui arriva alla fine del tratto, e quella da cui è partita. */
  row: number;
  from: number;
  /** 0..1 lungo il tratto. */
  at: number;
  goal: number;
  urgent: boolean;
  /** «Più lento»: ferma davanti allo scambio, o già lasciata passare. */
  held: boolean;
  released: boolean;
  /** Lo scambio che l'ha mandata dalla parte sbagliata: colonna e riga, o -1. */
  fault: number;
}

export type Outcome = 'delivered' | 'wrong' | 'broken' | 'held';

export interface Game {
  rules: Level;
  calm: boolean;
  /** Per colonna e riga: 0 dritto, 1 verso il vicino. */
  switches: number[][];
  /** Il tubo davanti a quello scambio è rotto. */
  broken: boolean[][];
  /** Secondi che mancano alla leva per fermarsi. */
  moving: number[][];
  capsules: Capsule[];
  time: number;
  due: number;
  sent: number;
  delivered: number;
  lost: number;
  streak: number;
  best: number;
  /** Capsule perse per colpa di ogni scambio (colonna * righe + riga). */
  faults: number[];
  random: () => number;
  guided: boolean;
}

export function reaches(game: Game, column: number, row: number, goal: number): boolean {
  if (column === COLUMNS) return row === goal;
  if (game.broken[column]![row]) return false;
  const [a, b] = outputs(game.rules.rows, column, row);
  return reaches(game, column + 1, a, goal) || reaches(game, column + 1, b, goal);
}

/** Come mettere lo scambio perché la strada esista ancora; null se non ce n'è. Resta com'è quando va bene. */
export function choose(game: Game, column: number, row: number, goal: number): number | null {
  const now = game.switches[column]![row]!;
  const out = outputs(game.rules.rows, column, row);
  for (const way of [now, 1 - now]) if (reaches(game, column + 1, out[way]!, goal)) return way;
  return null;
}

/** Con gli scambi come sono (e `flip` girato), la capsula arriva? */
function arrives(game: Game, capsule: Capsule, flip = -1): boolean {
  let row = capsule.row;
  for (let c = capsule.column; c < COLUMNS; c++) {
    if (game.broken[c]![row]) return false;
    const way = game.switches[c]![row]! ^ (flip === c ? 1 : 0);
    row = outputs(game.rules.rows, c, row)[way]!;
  }
  return row === capsule.goal;
}

/** Il prossimo scambio da girare sulla strada di una capsula; null se va già bene. */
export function nextFlip(game: Game, capsule: Capsule): { column: number; row: number } | null {
  if (arrives(game, capsule)) return null;
  const path: { column: number; row: number }[] = [];
  for (let c = capsule.column, row = capsule.row; c < COLUMNS; c++) {
    if (game.broken[c]![row]) break;
    path.push({ column: c, row });
    row = outputs(game.rules.rows, c, row)[game.switches[c]![row]!]!;
  }
  // Prima quello che da solo basta, il più vicino; poi il primo che porta fuori strada.
  return (
    path.find((node) => arrives(game, capsule, node.column)) ??
    path.find((node) => {
      const way = choose(game, node.column, node.row, capsule.goal);
      return way !== null && way !== game.switches[node.column]![node.row];
    }) ??
    null
  );
}

export function createGame(index: number, seed: number, calm: boolean): Game {
  const rules = LEVELS[index]!;
  const random = seeded(seed);
  const pick = (n: number) => Math.floor(random() * n);
  const table = <T>(value: () => T) =>
    Array.from({ length: COLUMNS }, () => Array.from({ length: rules.rows }, value));
  const game: Game = {
    rules,
    calm,
    switches: table(() => pick(2)),
    broken: table(() => false),
    moving: table(() => 0),
    capsules: [],
    time: 0,
    due: FIRST,
    sent: 0,
    delivered: 0,
    lost: 0,
    streak: 0,
    best: 0,
    faults: Array.from({ length: COLUMNS * rules.rows }, () => 0),
    random,
    guided: index === 0,
  };
  const rows = Array.from({ length: rules.rows }, (_, r) => r);
  // I tubi rotti non stanno mai all'ingresso, e non tagliano fuori nessun arrivo.
  do {
    game.broken = table(() => false);
    for (let n = 0; n < rules.broken;) {
      const column = 1 + pick(COLUMNS - 1);
      const row = pick(rules.rows);
      if (!game.broken[column]![row]) {
        game.broken[column]![row] = true;
        n++;
      }
    }
  } while (!rows.every((goal) => rows.some((row) => reaches(game, 0, row, goal))));
  return game;
}

function spawn(game: Game): void {
  const { rules, random } = game;
  const row = Math.floor(random() * rules.rows);
  const goals = Array.from({ length: rules.rows }, (_, g) => g).filter((g) => reaches(game, 0, row, g));
  if (!goals.length) return;
  const urgent = rules.urgent && random() < URGENT_SHARE;
  const goal = goals[Math.floor(random() * goals.length)]!;
  // La prima in assoluto trova lo scambio davanti girato male: è quello che si impara.
  if (game.guided && !game.sent) {
    game.switches.forEach((column) => column.fill(0));
    game.switches[0]![row] = row === goal ? 1 : 0;
  }
  game.capsules.push({
    id: game.sent++,
    column: 0,
    row,
    from: row,
    at: 0,
    goal,
    urgent,
    held: false,
    released: false,
    fault: -1,
  });
}

export const isWon = (game: Game): boolean => game.lost <= game.rules.allowed;

export const isOver = (game: Game): boolean =>
  !isWon(game) || (game.sent >= game.rules.capsules && !game.capsules.length);

export const waiting = (game: Game): boolean => game.capsules.some((capsule) => capsule.held);

/** Gira uno scambio. false se è rotto, se la leva si sta ancora muovendo o se è finita. */
export function flip(game: Game, column: number, row: number): boolean {
  if (isOver(game) || game.broken[column]![row] || game.moving[column]![row]! > 0) return false;
  game.switches[column]![row] = 1 - game.switches[column]![row]!;
  game.moving[column]![row] = FLIP;
  return true;
}

/** «Via»: le capsule ferme passano. */
export function go(game: Game): void {
  for (const capsule of game.capsules)
    if (capsule.held) {
      capsule.held = false;
      capsule.released = true;
    }
}

function settle(game: Game, capsule: Capsule, outcome: Outcome): void {
  game.capsules.splice(game.capsules.indexOf(capsule), 1);
  if (outcome === 'delivered') {
    game.delivered++;
    game.best = Math.max(game.best, ++game.streak);
    return;
  }
  game.lost++;
  game.streak = 0;
  if (capsule.fault >= 0) game.faults[capsule.fault]!++;
}

/** Lo scambio davanti a cui si è perso di più. */
export function worst(game: Game): { column: number; row: number; lost: number } {
  const lost = Math.max(...game.faults);
  const at = game.faults.indexOf(lost);
  return { column: Math.floor(at / game.rules.rows), row: at % game.rules.rows, lost };
}

/** Passa il tempo. `tell` sente ciò che succede a ogni capsula. */
export function step(game: Game, delta: number, tell?: (outcome: Outcome, capsule: Capsule) => void): void {
  const { rules } = game;
  for (const column of game.moving)
    for (let row = 0; row < column.length; row++) column[row] = Math.max(0, column[row]! - delta);
  // «Più lento»: finché una capsula aspetta, aspettano tutte.
  if (isOver(game) || (game.calm && waiting(game))) return;
  game.time += delta;
  if (game.sent < rules.capsules && game.time >= game.due) {
    spawn(game);
    game.due = game.time + rules.every * (0.8 + game.random() * 0.4);
  }
  for (let i = game.capsules.length - 1; i >= 0 && isWon(game); i--) {
    const capsule = game.capsules[i]!;
    const speed = (capsule.urgent ? URGENT_SPEED : 1) * (capsule.column === COLUMNS ? EXIT : 1);
    capsule.at += (delta * speed) / rules.segment;
    if (capsule.at < 1) continue;
    const { column, row, goal } = capsule;
    if (column === COLUMNS) {
      const outcome = row === goal ? 'delivered' : 'wrong';
      settle(game, capsule, outcome);
      tell?.(outcome, capsule);
      continue;
    }
    if (game.calm && !capsule.released) {
      capsule.at = 1;
      capsule.held = true;
      tell?.('held', capsule);
      continue;
    }
    const next = outputs(rules.rows, column, row)[game.switches[column]![row]!]!;
    if (reaches(game, column, row, goal) && !reaches(game, column + 1, next, goal))
      capsule.fault = column * rules.rows + row;
    Object.assign(capsule, { column: column + 1, from: row, row: next, at: 0, released: false });
    if (column + 1 < COLUMNS && game.broken[column + 1]![next]) {
      settle(game, capsule, 'broken');
      tell?.('broken', capsule);
    }
  }
}
