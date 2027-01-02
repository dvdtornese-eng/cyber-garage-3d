// Ogni generatore fa un'onda semplice; lo schermo mostra la loro somma. Un cursore va da -3 a +3: sotto lo zero l'onda è
// capovolta, e capovolta può cancellarne un'altra.

export const MOST = 3;

export interface Level {
  /** Quante gobbe intere fa ogni generatore da un lato all'altro dello schermo. */
  waves: readonly number[];
  /** Quanti cursori servono davvero: gli altri restano a zero. */
  used: number;
  /** Il disegno da copiare, oppure un rumore da cancellare. */
  kind: 'copy' | 'hush';
  /** Nel disegno da copiare ci sono anche onde capovolte? */
  flipped: boolean;
}

export const LEVELS: readonly Level[] = [
  { waves: [1, 3], used: 1, kind: 'copy', flipped: false },
  { waves: [1, 3], used: 2, kind: 'copy', flipped: false },
  { waves: [1, 2, 5], used: 3, kind: 'copy', flipped: true },
  { waves: [1, 3], used: 2, kind: 'hush', flipped: true },
  { waves: [1, 2, 3, 6], used: 2, kind: 'copy', flipped: true },
  { waves: [1, 2, 3, 5], used: 3, kind: 'hush', flipped: true },
];

export interface Puzzle {
  waves: readonly number[];
  kind: Level['kind'];
  /** Dove vanno i cursori. */
  answer: readonly number[];
  /** Il rumore già presente, onda per onda: zero se c'è solo da copiare. */
  noise: readonly number[];
  /** Ciò che si deve vedere alla fine, onda per onda. */
  target: readonly number[];
}

export function puzzleOf(level: Level, random: () => number): Puzzle {
  const { waves, used, kind, flipped } = level;
  const order = waves.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  // La prima onda c'è sempre quando ne serve una sola: il primo livello parte dalla gobba più grande.
  const chosen = used === 1 ? [0] : order.slice(0, used);
  const answer: number[] = waves.map(() => 0);
  let down = 0;
  for (const i of chosen) {
    // Insieme non devono uscire dallo schermo: con tante onde restano più basse.
    const size = 1 + Math.floor(random() * (used > 2 ? 2 : MOST));
    const sign = flipped && random() < 0.5 ? -1 : 1;
    answer[i] = size * sign;
    if (sign < 0) down += 1;
  }
  if (used === 1) answer[0] = 2 + Math.floor(random() * 2);
  // Se il livello parla di onde capovolte, almeno una lo è.
  if (flipped && !down) answer[chosen[0]!]! *= -1;
  const hush = kind === 'hush';
  return {
    waves,
    kind,
    answer,
    noise: answer.map((value) => (hush ? -value : 0)),
    target: answer.map((value) => (hush ? 0 : value)),
  };
}

/** L'altezza della somma in un punto dello schermo, 0..1 da sinistra a destra. */
export function heightAt(waves: readonly number[], sizes: readonly number[], x: number): number {
  let sum = 0;
  for (let i = 0; i < waves.length; i++) sum += sizes[i]! * Math.sin(x * waves[i]! * Math.PI * 2);
  return sum;
}

/** Quanto somiglia, 0..100: quanta parte della differenza iniziale è sparita. */
export function likeness(puzzle: Puzzle, sliders: readonly number[]): number {
  let off = 0;
  let all = 0;
  puzzle.answer.forEach((value, i) => {
    off += (value - sliders[i]!) ** 2;
    all += value ** 2;
  });
  return Math.round(100 * Math.max(0, 1 - Math.sqrt(off / all)));
}

export const matched = (puzzle: Puzzle, sliders: readonly number[]): boolean =>
  puzzle.answer.every((value, i) => value === sliders[i]);

/** Il cursore più lontano dal suo posto. */
export function worst(puzzle: Puzzle, sliders: readonly number[]): number {
  let found = 0;
  let most = 0;
  puzzle.answer.forEach((value, i) => {
    const off = Math.abs(value - sliders[i]!);
    if (off > most) {
      most = off;
      found = i;
    }
  });
  return found;
}
