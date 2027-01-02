// Dodici eliche e una pesa diversa. Qui si tiene il conto di ciò che la bilancia ha già escluso.

export interface Level {
  many: number;
  /** Si sa già che quella diversa è più leggera? Altrimenti potrebbe anche pesare di più. */
  lighter: boolean;
  /** Le pesate che bastano a chi divide bene. */
  best: number;
  /** Dopo quante pesate si ricomincia. */
  limit: number;
}

export const LEVELS: readonly Level[] = [
  { many: 3, lighter: true, best: 1, limit: 99 },
  { many: 6, lighter: true, best: 2, limit: 5 },
  { many: 9, lighter: true, best: 2, limit: 4 },
  { many: 12, lighter: true, best: 3, limit: 5 },
  { many: 4, lighter: false, best: 2, limit: 5 },
  { many: 12, lighter: false, best: 3, limit: 6 },
];

/** -1: potrebbe essere lei, ed è più leggera. 1: più pesante. 2: potrebbe essere l'una o l'altra. 0: è a posto. */
export type Doubt = -1 | 0 | 1 | 2;

export interface Puzzle {
  odd: number;
  /** -1 pesa meno, 1 pesa di più. */
  sign: -1 | 1;
}

export const puzzleOf = (level: Level, random: () => number): Puzzle => ({
  odd: Math.floor(random() * level.many),
  sign: level.lighter || random() < 0.5 ? -1 : 1,
});

export const startDoubts = (level: Level): Doubt[] =>
  Array.from({ length: level.many }, () => (level.lighter ? -1 : 2));

/** Che cosa fa la bilancia: -1 scende a sinistra, 1 scende a destra, 0 resta pari. */
export function weigh(puzzle: Puzzle, left: readonly number[], right: readonly number[]): -1 | 0 | 1 {
  if (left.includes(puzzle.odd)) return puzzle.sign > 0 ? -1 : 1;
  if (right.includes(puzzle.odd)) return puzzle.sign > 0 ? 1 : -1;
  return 0;
}

/** Ciò che resta in dubbio dopo una pesata. */
export function learn(
  doubts: readonly Doubt[],
  left: readonly number[],
  right: readonly number[],
  fell: -1 | 0 | 1,
): Doubt[] {
  return doubts.map((doubt, i) => {
    const side = left.includes(i) ? -1 : right.includes(i) ? 1 : 0;
    if (!doubt) return 0;
    if (!fell) return side ? 0 : doubt;
    if (!side) return 0;
    // Dalla parte che scende può esserci solo una più pesante, dall'altra solo una più leggera.
    const may = side === fell ? 1 : -1;
    return doubt === 2 || doubt === may ? may : 0;
  });
}

/** L'unica rimasta in dubbio, oppure -1. */
export function found(doubts: readonly Doubt[]): number {
  const left = doubts.flatMap((doubt, i) => (doubt ? [i] : []));
  return left.length === 1 ? left[0]! : -1;
}
