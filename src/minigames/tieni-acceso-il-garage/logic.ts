// Tieni acceso il Garage: attacchi finti e annunciati, due mosse a turno. Regole e numeri, senza scena né DOM.
// I numeri dei livelli sono quelli provati nella scheda.

import { seeded } from '../shell/random';

export const SERVICES = ['luci', 'porta', 'stampanti', 'rete', 'archivio'] as const;
export type Service = (typeof SERVICES)[number];
export const MOVES = ['scudo', 'rimetti', 'stacca', 'copia'] as const;
export type Move = (typeof MOVES)[number];
/** Password e folla spengono; esca e contagio infettano. */
export type Attack = 'password' | 'esca' | 'contagio' | 'folla';

export const OK = 0;
export const INFECTED = 1;
export const OFF = 2;
/** Spento, ma rimesso su per metà: manca un'altra mossa. */
export const HALF = 3;
export type State = typeof OK | typeof INFECTED | typeof OFF | typeof HALF;

export interface Level {
  services: number;
  turns: number;
  /** Attacchi a turno, in media. */
  attacks: number;
  kinds: readonly Attack[];
  /** Quanti servizi sani servono alla fine. */
  need: number;
  moves: readonly Move[];
}

const level = (
  services: number,
  turns: number,
  attacks: number,
  kinds: readonly Attack[],
  need: number,
  moves: number,
): Level => ({ services, turns, attacks, kinds, need, moves: MOVES.slice(0, moves) });

export const LEVELS: readonly Level[] = [
  level(3, 5, 1, ['password'], 2, 2),
  level(4, 6, 1.3, ['password', 'esca'], 3, 2),
  level(4, 7, 1.7, ['password', 'esca', 'contagio'], 3, 3),
  level(5, 7, 2, ['password', 'esca', 'contagio'], 4, 4),
  level(5, 8, 2.3, ['password', 'esca', 'contagio', 'folla'], 4, 4),
  level(5, 9, 2.6, ['password', 'esca', 'contagio', 'folla'], 4, 4),
];

export interface Hit {
  kind: Attack;
  at: number;
}

export interface Planned {
  move: Move;
  at: number;
}

export interface Game {
  rules: Level;
  /** Mosse a turno: due, tre con «Più lento». */
  perTurn: number;
  /** Gli attacchi di tutti i turni: quelli del turno che viene sono annunciati. */
  waves: readonly (readonly Hit[])[];
  turn: number;
  state: State[];
  /** Turni di scudo che restano. */
  shield: number[];
  copy: boolean[];
  planned: Planned[];
  /** Mosse usate. */
  used: number;
  /** Servizi spenti riaccesi con la copia. */
  revived: number;
  /** Da quanti turni è infetto. */
  sick: number[];
  /** Da dove il male è passato al vicino, e dopo quanti turni. */
  source: { at: number; turns: number } | null;
}

export interface Report {
  /** Attacchi fermati da uno scudo o da «Stacca». */
  stopped: number[];
  off: number[];
  infected: number[];
  restored: number[];
  half: number[];
}

export function createGame(index: number, seed: number, calm: boolean): Game {
  const rules = LEVELS[index]!;
  const random = seeded(seed);
  const waves = Array.from({ length: rules.turns }, () => {
    const whole = Math.floor(rules.attacks);
    const count = whole + Number(random() < rules.attacks - whole);
    const bag = Array.from({ length: rules.services }, (_, i) => i);
    // Mai due attacchi sullo stesso sportello.
    return Array.from({ length: count }, () => {
      const kind = rules.kinds[Math.floor(random() * rules.kinds.length)]!;
      return { kind, at: bag.splice(Math.floor(random() * bag.length), 1)[0]! };
    });
  });
  const each = <T>(value: T) => Array.from({ length: rules.services }, () => value);
  return {
    rules,
    perTurn: calm ? 3 : 2,
    waves,
    turn: 0,
    state: each<State>(OK),
    shield: each(0),
    copy: each(false),
    planned: [],
    used: 0,
    revived: 0,
    sick: each(0),
    source: null,
  };
}

export const isOver = (game: Game): boolean => game.turn >= game.rules.turns;
export const announced = (game: Game): readonly Hit[] => game.waves[game.turn] ?? [];
export const healthy = (game: Game): number => game.state.filter((s) => s === OK).length;
export const won = (game: Game): boolean => healthy(game) >= game.rules.need;
/** Prima i servizi sani, poi le mosse risparmiate. */
export const score = (game: Game): number =>
  healthy(game) * 100 + game.rules.turns * game.perTurn - game.used;

export const isPlanned = (game: Game, move: Move, at: number): boolean =>
  game.planned.some((p) => p.move === move && p.at === at);

export type Placed = 'placed' | 'removed' | 'full' | 'no';

/** Mette una mossa su uno sportello; la stessa mossa nello stesso posto la toglie. */
export function place(game: Game, move: Move, at: number): Placed {
  if (isOver(game) || !game.rules.moves.includes(move)) return 'no';
  const found = game.planned.findIndex((p) => p.move === move && p.at === at);
  if (found >= 0) {
    game.planned.splice(found, 1);
    return 'removed';
  }
  if (move === 'rimetti' && game.state[at] === OK) return 'no';
  if (move === 'copia' && (game.state[at] !== OK || game.copy[at])) return 'no';
  if (game.planned.length >= game.perTurn) return 'full';
  game.planned.push({ move, at });
  return 'placed';
}

/** La leva: le mosse, poi gli attacchi annunciati, poi il contagio. null a partita finita. */
export function pull(game: Game): Report | null {
  if (isOver(game)) return null;
  const { services } = game.rules;
  const report: Report = { stopped: [], off: [], infected: [], restored: [], half: [] };
  const cut = new Set<number>();
  for (const { move, at } of game.planned) {
    if (move === 'scudo') game.shield[at] = 2;
    else if (move === 'copia') game.copy[at] = true;
    else if (move === 'stacca') cut.add(at);
    else if (!game.copy[at] && game.state[at] === OFF) {
      // Senza copia ci vogliono due mosse.
      game.state[at] = HALF;
      report.half.push(at);
    } else {
      if (game.copy[at] && (game.state[at] === OFF || game.state[at] === HALF)) game.revived++;
      game.copy[at] = false;
      game.state[at] = OK;
      report.restored.push(at);
    }
  }
  game.used += game.planned.length;
  game.planned = [];
  // Chi è infetto prima degli attacchi passa il male al vicino a destra.
  const sources = game.state.flatMap((s, i) => (s === INFECTED && !cut.has(i) ? [i] : []));
  for (const { kind, at } of announced(game)) {
    if (cut.has(at) || game.shield[at]! > 0) {
      report.stopped.push(at);
    } else if (kind === 'password' || kind === 'folla') {
      if (game.state[at] !== OFF) report.off.push(at);
      game.state[at] = OFF;
    } else if (game.state[at] === OK) {
      game.state[at] = INFECTED;
      report.infected.push(at);
    }
  }
  for (const from of sources) {
    const to = (from + 1) % services;
    if (cut.has(to) || game.shield[to]! > 0 || game.state[to] !== OK) continue;
    game.state[to] = INFECTED;
    report.infected.push(to);
    const turns = game.sick[from]! + 1;
    if (!game.source || turns > game.source.turns) game.source = { at: from, turns };
  }
  game.sick = game.state.map((s, i) => (s === INFECTED ? game.sick[i]! + 1 : 0));
  game.shield = game.shield.map((s) => Math.max(0, s - 1));
  game.turn++;
  return report;
}

export type Why = { kind: 'spread'; at: number; turns: number } | { kind: 'off' | 'sick'; at: number };

/** Che cosa è mancato a chi ha perso. */
export function why(game: Game): Why {
  if (game.source) return { kind: 'spread', ...game.source };
  const off = game.state.findIndex((s) => s === OFF || s === HALF);
  return off >= 0 ? { kind: 'off', at: off } : { kind: 'sick', at: game.state.indexOf(INFECTED) };
}
