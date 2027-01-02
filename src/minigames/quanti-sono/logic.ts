// Una cassa si apre per un attimo: si dice quanti pezzi c'erano. Qui nascono le casse e si misura lo sbaglio.

/** Il fondo della cassa, da un lato all'altro, in metri di scena. */
export const INSIDE = { wide: 1.6, deep: 0.92 };
/** Quanto fondo nasconde la parete davanti a chi guarda: lì non si mette niente. */
export const SHADE = 0.11;
/** Le caselle dipinte sul fondo nel livello che insegna a contarne una sola. */
export const CELLS = { across: 4, down: 2 };

export type Kind = 'bolt' | 'nut' | 'battery' | 'gear';

export interface Level {
  kind: Kind;
  from: number;
  to: number;
  /** Per quanti secondi la cassa resta aperta. */
  look: number;
  crates: number;
  /** Lo sbaglio medio con cui si passa, in percento. */
  limit: number;
  /** Fin dove arriva il nastro dei numeri. */
  top: number;
  /** Il fondo è diviso in caselle. */
  cells?: boolean;
  /** Pezzi grandi e piccoli insieme. */
  sizes?: boolean;
  /** Pezzi di un altro tipo, da non contare. */
  decoy?: Kind;
}

export const LEVELS: readonly Level[] = [
  { kind: 'bolt', from: 5, to: 12, look: 3, crates: 3, limit: 1000, top: 20 },
  { kind: 'battery', from: 12, to: 24, look: 2.6, crates: 3, limit: 30, top: 40 },
  { kind: 'nut', from: 24, to: 44, look: 2.8, crates: 3, limit: 30, top: 70, cells: true },
  { kind: 'gear', from: 14, to: 28, look: 2.4, crates: 3, limit: 30, top: 50, sizes: true },
  { kind: 'nut', from: 10, to: 20, look: 2.6, crates: 4, limit: 28, top: 40, decoy: 'bolt' },
  { kind: 'bolt', from: 30, to: 60, look: 1.8, crates: 4, limit: 26, top: 90 },
];

export interface Piece {
  x: number;
  z: number;
  turn: number;
  size: number;
  /** Uno di quelli da contare. */
  counts: boolean;
}

export interface Crate {
  count: number;
  pieces: readonly Piece[];
}

/** Quanto deve restare fra due pezzi perché si distinguano, secondo quanti sono. */
const room = (many: number) => Math.min(0.17, Math.sqrt((INSIDE.wide * INSIDE.deep) / many) * 0.66);

export function crateOf(level: Level, random: () => number): Crate {
  const count = level.from + Math.floor(random() * (level.to - level.from + 1));
  const others = level.decoy ? Math.round(count * (0.5 + random() * 0.5)) : 0;
  const many = count + others;
  const pieces: Piece[] = [];
  let gap = room(many);
  for (let tries = 0; pieces.length < many; tries++) {
    // Se non ci stanno, si stringono un poco: la cassa finisce sempre di riempirsi.
    if (tries > 400) {
      gap *= 0.94;
      tries = 0;
    }
    const size = level.sizes ? (random() < 0.45 ? 1.35 : 0.72) : 1;
    const edge = 0.075 * size;
    let x = (random() - 0.5) * (INSIDE.wide - edge * 2);
    let z = (random() - 0.5) * (INSIDE.deep - SHADE - edge * 2) - SHADE / 2;
    if (level.cells) {
      // Una casella dopo l'altra: chi ne conta una e moltiplica ci va vicino davvero.
      const cell = pieces.length % (CELLS.across * CELLS.down);
      const [w, d] = [INSIDE.wide / CELLS.across, INSIDE.deep / CELLS.down];
      const front = cell >= CELLS.across;
      x = ((cell % CELLS.across) - (CELLS.across - 1) / 2) * w + (random() - 0.5) * (w - 0.12);
      const free = d - 0.12 - (front ? SHADE - 0.03 : 0);
      z = (front ? 0.06 : -d + 0.06) + random() * free;
    }
    if (pieces.some((one) => Math.hypot(one.x - x, one.z - z) < gap * Math.max(1, (one.size + size) / 2)))
      continue;
    pieces.push({ x, z, turn: random() * Math.PI * 2, size, counts: pieces.length < count });
  }
  return { count, pieces };
}

/** Dove va l'ennesimo pezzo quando si mettono in fila per contarli: file da dieci, con uno stacco a metà. */
export function rowPlace(index: number, count: number): { x: number; z: number } {
  const rows = Math.ceil(count / 10);
  const column = index % 10;
  const row = Math.floor(index / 10);
  const step = Math.min(0.17, (INSIDE.deep - 0.1) / rows);
  return {
    x: (column - 4.5) * 0.148 + (column > 4 ? 0.035 : -0.035),
    z: (row - (rows - 1) / 2) * step,
  };
}

/** Di quanto si è sbagliato, in percento di quelli che c'erano. */
export const missBy = (count: number, guess: number): number =>
  Math.round((Math.abs(guess - count) / count) * 100);

/** Verde, arancione o rosso: la lampada di una cassa. */
export const markOf = (miss: number): 'good' | 'near' | 'far' =>
  miss <= 10 ? 'good' : miss <= 30 ? 'near' : 'far';

export const average = (misses: readonly number[]): number =>
  misses.length ? Math.round(misses.reduce((sum, one) => sum + one, 0) / misses.length) : 0;
