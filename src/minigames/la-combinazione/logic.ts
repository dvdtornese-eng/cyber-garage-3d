// La combinazione: una serratura a rulli, per gioco. Regole e numeri, senza scena né DOM.
// I numeri dei livelli sono quelli provati nella scheda.

import { seeded } from '../shell/random';

export interface Level {
  rolls: number;
  /** Segni su ogni rullo. */
  symbols: number;
  /** Lo stesso segno può esserci due volte nella combinazione. */
  repeats: boolean;
  /** 0: senza limite. */
  tries: number;
  /** Ogni perno parla del suo rullo; altrimenti i perni si contano e basta. */
  below: boolean;
}

const level = (rolls: number, symbols: number, repeats: boolean, tries: number, below = false): Level => ({
  rolls,
  symbols,
  repeats,
  tries,
  below,
});

export const LEVELS: readonly Level[] = [
  level(3, 4, false, 0, true),
  level(3, 6, false, 6),
  level(4, 6, false, 6),
  level(4, 6, true, 7),
  level(4, 8, true, 8),
  level(5, 8, true, 7),
];

/** Il perno su fino in fondo, a metà, fermo. */
export type Pin = 2 | 1 | 0;

export interface Row {
  guess: readonly number[];
  pins: readonly Pin[];
}

export function combinations({ rolls, symbols, repeats }: Level): number {
  let total = 1;
  for (let i = 0; i < rolls; i++) total *= repeats ? symbols : symbols - i;
  return total;
}

export function allCodes({ rolls, symbols, repeats }: Level): number[][] {
  let codes: number[][] = [[]];
  for (let i = 0; i < rolls; i++)
    codes = codes.flatMap((code) =>
      Array.from({ length: symbols }, (_, s) => s)
        .filter((s) => repeats || !code.includes(s))
        .map((s) => [...code, s]),
    );
  return codes;
}

/** Quello che fanno i perni. Un segno della combinazione muove un perno solo. */
export function read(guess: readonly number[], secret: readonly number[], below: boolean): Pin[] {
  const left: number[] = [];
  secret.forEach((s, i) => guess[i] !== s && left.push(s));
  const pins: Pin[] = guess.map((s, i) => {
    if (secret[i] === s) return 2;
    const at = left.indexOf(s);
    if (at < 0) return 0;
    left.splice(at, 1);
    return 1;
  });
  // Dal secondo livello i perni non stanno sotto il proprio rullo: prima quelli su, poi quelli a metà.
  return below ? pins : pins.sort((a, b) => b - a);
}

const same = (a: readonly number[], b: readonly number[]) => a.every((v, i) => v === b[i]);

/** Le combinazioni che spiegano tutte le prove fatte. */
export function consistent(rules: Level, rows: readonly Row[], codes = allCodes(rules)): number[][] {
  return codes.filter((code) => rows.every((row) => same(read(row.guess, code, rules.below), row.pins)));
}

export type Why =
  /** Ha rimesso un segno che i perni avevano già escluso. */
  | { kind: 'excluded' }
  /** Due segni giusti rimasti in un posto dove non potevano stare. */
  | { kind: 'moved' }
  /** Quante combinazioni restavano possibili. */
  | { kind: 'left'; count: number };

/** Che cosa è mancato, guardando l'ultima prova di una partita persa. */
export function why(rules: Level, rows: readonly Row[]): Why {
  const last = rows[rows.length - 1]!;
  const before = rows.slice(0, -1);
  const open = consistent(rules, before);
  if (last.guess.some((s) => !open.some((code) => code.includes(s)))) return { kind: 'excluded' };
  const stuck = last.guess.filter(
    (s, i) => before.some((row) => row.guess[i] === s) && !open.some((code) => code[i] === s),
  );
  if (stuck.length >= 2) return { kind: 'moved' };
  return { kind: 'left', count: consistent(rules, [last], open).length };
}

export interface Game {
  rules: Level;
  secret: readonly number[];
  /** Il segno davanti su ogni rullo. */
  wheels: number[];
  /** 0: senza limite (primo livello, o «Senza fretta»). */
  tries: number;
  rows: Row[];
  won: boolean;
}

export function createGame(index: number, seed: number, calm: boolean): Game {
  const rules = LEVELS[index]!;
  const random = seeded(seed);
  const bag = Array.from({ length: rules.symbols }, (_, s) => s);
  const secret = Array.from({ length: rules.rolls }, () => {
    const at = Math.floor(random() * bag.length);
    return rules.repeats ? bag[at]! : bag.splice(at, 1)[0]!;
  });
  const wheels = secret.map((_, i) => i);
  // Non si parte mai già aperti.
  if (same(wheels, secret)) wheels[0] = rules.symbols - 1;
  return { rules, secret, wheels, tries: calm ? 0 : rules.tries, rows: [], won: false };
}

export const isOver = (game: Game): boolean => game.won || (game.tries > 0 && game.rows.length >= game.tries);

export function turn(game: Game, roll: number, value: number): void {
  const { symbols } = game.rules;
  if (!isOver(game)) game.wheels[roll] = ((value % symbols) + symbols) % symbols;
}

/** La leva: una prova in più. null a partita finita. */
export function pull(game: Game): Row | null {
  if (isOver(game)) return null;
  const row: Row = { guess: [...game.wheels], pins: read(game.wheels, game.secret, game.rules.below) };
  game.rows.push(row);
  game.won = row.pins.every((pin) => pin === 2);
  return row;
}
