// Punto e linea: il codice Morse internazionale battuto con un tasto solo. Qui le regole e i tempi, senza
// scena né DOM: lo stesso seme dà le stesse parole.

import { seeded } from '../shell/random';

export const MORSE: Readonly<Record<string, string>> = {
  A: '.-',
  E: '.',
  I: '..',
  L: '.-..',
  M: '--',
  N: '-.',
  O: '---',
  R: '.-.',
  S: '...',
  T: '-',
  U: '..-',
  V: '...-',
};

export interface Level {
  words: readonly string[];
  /** Quante se ne battono in una partita. */
  count: number;
  /** La lampada le fa sentire prima. */
  heard: boolean;
  /** Quanto dura un punto, in secondi. */
  unit: number;
  /** Lettere sbagliate concesse. */
  allowed: number;
}

export const LEVELS: readonly Level[] = [
  { words: ['E', 'T', 'I', 'M'], count: 4, heard: true, unit: 0.22, allowed: Infinity },
  { words: ['A', 'N', 'S', 'O', 'R', 'U'], count: 5, heard: true, unit: 0.22, allowed: 4 },
  { words: ['AN', 'ME', 'SI', 'TU', 'NO'], count: 4, heard: true, unit: 0.2, allowed: 4 },
  { words: ['SOS', 'MAI', 'ERA', 'SUE', 'TRE', 'NOI'], count: 3, heard: false, unit: 0.2, allowed: 3 },
  { words: ['MARE', 'SOLE', 'LUNA', 'VELA', 'NAVE', 'RETE'], count: 3, heard: false, unit: 0.2, allowed: 3 },
  {
    words: ['SERA', 'MARTE', 'VIOLA', 'SALVE', 'ARENA', 'TRENO'],
    count: 3,
    heard: false,
    unit: 0.15,
    allowed: 3,
  },
];

/** «Più lento»: l'unità si allunga e la lettera si chiude solo a comando. */
export const CALM_UNIT = 0.3;
/** Da quante unità in su è una linea. */
export const DASH_FROM = 2;
/** Dopo quante unità di silenzio la lettera si chiude (il gioco è più largo del codice vero). */
export const CLOSE_AFTER = 4.5;
/** Oltre questi segni non se ne scrivono altri: nessuna lettera ne ha più di quattro. */
const MOST = 6;

export type Fault = 'early' | 'long' | 'split' | 'extra';

export interface Run {
  level: number;
  items: readonly string[];
  item: number;
  letter: number;
  /** I segni della lettera che si sta battendo. */
  signs: string;
  errors: number;
  /** Lettere giuste di fila, adesso e al massimo. */
  streak: number;
  best: number;
  unit: number;
  calm: boolean;
}

export function startRun(level: number, seed: number, calm: boolean): Run {
  const rules = LEVELS[level]!;
  const random = seeded(seed);
  const left = [...rules.words];
  const items = Array.from(
    { length: rules.count },
    () => left.splice(Math.floor(random() * left.length), 1)[0]!,
  );
  const unit = calm ? CALM_UNIT : rules.unit;
  return { level, items, item: 0, letter: 0, signs: '', errors: 0, streak: 0, best: 0, unit, calm };
}

export const wordOf = (run: Run): string => run.items[Math.min(run.item, run.items.length - 1)]!;
export const letterOf = (run: Run): string => wordOf(run)[run.letter]!;

export const markOf = (held: number, unit: number): '.' | '-' => (held < DASH_FROM * unit ? '.' : '-');

/** Il tasto è stato tenuto giù `held` secondi. */
export function press(run: Run, held: number): void {
  if (run.signs.length < MOST) run.signs += markOf(held, run.unit);
}

/** Dopo `silent` secondi di silenzio la lettera si chiude da sola? */
export const closes = (run: Run, silent: number): boolean =>
  !run.calm && run.signs !== '' && silent >= CLOSE_AFTER * run.unit;

/** Che cosa non torna, e al quale segno (da 0). */
export function judge(given: string, expected: string): { fault: Fault; at: number } | null {
  if (given === expected) return null;
  const shared = Math.min(given.length, expected.length);
  for (let at = 0; at < shared; at++)
    if (given[at] !== expected[at]) return { fault: expected[at] === '-' ? 'early' : 'long', at };
  return { fault: given.length < expected.length ? 'split' : 'extra', at: shared };
}

/** La lettera è chiusa: giusta si va avanti, sbagliata si rifà solo quella. */
export function submit(run: Run) {
  const letter = letterOf(run);
  const expected = MORSE[letter]!;
  const given = run.signs;
  const wrong = judge(given, expected);
  run.signs = '';
  if (wrong) {
    run.errors++;
    run.streak = 0;
  } else {
    run.best = Math.max(run.best, ++run.streak);
    if (++run.letter === wordOf(run).length) {
      run.item++;
      run.letter = 0;
    }
  }
  return { letter, given, expected, fault: wrong?.fault ?? null, at: wrong?.at ?? -1 };
}

export function state(run: Run): 'on' | 'won' | 'lost' {
  if (run.errors > LEVELS[run.level]!.allowed) return 'lost';
  return run.item >= run.items.length ? 'won' : 'on';
}

export interface Beat {
  from: number;
  to: number;
  /** La lettera della parola (da 0) e il suo segno. */
  letter: number;
  sign: '.' | '-';
}

/** La parola come la batte la lampada, coi tempi veri: punto 1, linea 3, fra i segni 1, fra le lettere 3. */
export function beats(word: string, unit: number): Beat[] {
  const all: Beat[] = [];
  let from = 0;
  [...word].forEach((char, letter) => {
    for (const sign of MORSE[char]!) {
      const to = from + (sign === '.' ? 1 : 3) * unit;
      all.push({ from, to, letter, sign: sign as Beat['sign'] });
      from = to + unit;
    }
    from += 2 * unit;
  });
  return all;
}
