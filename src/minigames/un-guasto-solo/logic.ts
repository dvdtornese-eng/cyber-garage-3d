// Un pannello: l'alimentatore (pezzo 0), le scatole, gli apparecchi. Ogni pezzo prende corrente da pezzi che lo
// precedono. Si rompono uno o due pezzi, e la partita nasce con una risposta sola (numeri di prova-guasto.py).

import { seeded } from '../shell/random';

export const KINDS = ['lamp', 'fan', 'bell', 'clock', 'display', 'leds', 'motor', 'radio', 'pump'] as const;
export type Kind = (typeof KINDS)[number];

/** `both`: apparecchi che vogliono due cavi; `either`: ai quali ne basta uno su due. */
export const LEVELS = [
  { boxes: 2, items: 4, off: 0, tries: 0, both: 0, either: 0, faults: 1 },
  { boxes: 3, items: 6, off: 0, tries: 0, both: 0, either: 0, faults: 1 },
  { boxes: 3, items: 7, off: 4, tries: 3, both: 0, either: 0, faults: 1 },
  { boxes: 4, items: 8, off: 5, tries: 3, both: 2, either: 0, faults: 1 },
  { boxes: 4, items: 9, off: 5, tries: 4, both: 2, either: 2, faults: 1 },
  { boxes: 4, items: 9, off: 0, tries: 0, both: 2, either: 1, faults: 2 },
] as const;

export interface Puzzle {
  level: number;
  boxes: number;
  /** Per pezzo, da quali pezzi prende corrente. */
  inputs: number[][];
  /** Per pezzo: gli basta uno degli ingressi. */
  either: boolean[];
  /** Per apparecchio: che cos'è e in quale posto del pannello sta. */
  kinds: Kind[];
  slots: number[];
  faults: number[];
  /** Pezzi con l'interruttore giù. */
  off: number[];
  tries: number;
  /** Infiniti al primo livello. */
  spares: number;
}

/** Il primo apparecchio viene dopo l'alimentatore e le scatole. */
export const first = (puzzle: Pick<Puzzle, 'boxes'>) => puzzle.boxes + 1;

/** Quali pezzi hanno corrente e funzionano, con `broken` rotti. */
export function works(
  { inputs, either }: Pick<Puzzle, 'inputs' | 'either'>,
  broken: readonly number[],
): boolean[] {
  const ok: boolean[] = [];
  inputs.forEach((from, piece) => {
    const fed = !from.length || (either[piece] ? from.some((i) => ok[i]) : from.every((i) => ok[i]));
    ok.push(fed && !broken.includes(piece));
  });
  return ok;
}

export function combos(count: number, size: number): number[][] {
  const all: number[][] = [];
  for (let a = 0; a < count; a++)
    if (size === 1) all.push([a]);
    else for (let b = a + 1; b < count; b++) all.push([a, b]);
  return all;
}

/** Quante accensioni servono, nel caso peggiore, a chi sceglie bene, per restare con un solo quadro possibile. */
function needed(quadri: readonly boolean[][], candidates: number[], off: number[]): number {
  if (new Set(candidates.map((c) => quadri[c]!.join())).size <= 1) return 0;
  let best = 99;
  for (const i of off) {
    const yes = candidates.filter((c) => quadri[c]![i]);
    const no = candidates.filter((c) => !quadri[c]![i]);
    if (!yes.length || !no.length) continue;
    const rest = off.filter((j) => j !== i);
    best = Math.min(best, 1 + Math.max(needed(quadri, yes, rest), needed(quadri, no, rest)));
  }
  return best;
}

export function createPuzzle(level: number, seed: number): Puzzle {
  const spec = LEVELS[level]!;
  const { boxes, items, faults } = spec;
  const random = seeded(seed);
  const shuffle = <T>(list: readonly T[]): T[] => {
    const mixed = [...list];
    for (let i = mixed.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [mixed[i], mixed[j]] = [mixed[j]!, mixed[i]!];
    }
    return mixed;
  };
  const range = (n: number, from = 0) => Array.from({ length: n }, (_, i) => from + i);
  const appliances = range(items, boxes + 1);
  const pieces = boxes + 1 + items;

  for (;;) {
    const inputs = [[], ...range(boxes).map(() => [0]), ...range(items).map((i) => [1 + (i % boxes)])];
    const either = range(pieces).map(() => false);
    shuffle(appliances)
      .slice(0, spec.both + spec.either)
      .forEach((piece, k) => {
        const others = range(boxes, 1).filter((box) => box !== inputs[piece]![0]);
        inputs[piece]!.push(others[Math.floor(random() * others.length)]!);
        either[piece] = k >= spec.both;
      });
    const candidates = combos(pieces, faults);
    const quadri = candidates.map((c) => works({ inputs, either }, c).slice(boxes + 1));
    const answer = Math.floor(random() * candidates.length);
    const seen = quadri[answer]!;
    const same = seen.join();
    // Una risposta sola, almeno due cose ferme, mai tutto spento.
    if (quadri.filter((q) => q.join() === same).length !== 1) continue;
    if (!seen.some(Boolean) || seen.filter((on) => !on).length < 2) continue;
    const off = shuffle(range(items)).slice(0, spec.off);
    if (off.length) {
      const consistent = range(candidates.length).filter((c) =>
        seen.every((on, i) => off.includes(i) || quadri[c]![i] === on),
      );
      const steps = needed(quadri, consistent, off);
      if (steps < 1 || steps > spec.tries) continue;
    }
    return {
      level,
      boxes,
      inputs,
      either,
      kinds: shuffle(KINDS).slice(0, items),
      slots: shuffle(range(items)),
      faults: candidates[answer]!,
      off: off.map((i) => i + boxes + 1),
      tries: spec.tries,
      spares: level === 0 ? Infinity : faults + 1,
    };
  }
}

export interface State {
  /** Pezzi che hanno già il ricambio. */
  replaced: number[];
  /** Interruttori alzati durante la partita. */
  switched: number[];
  spares: number;
  tries: number;
  wasted: number;
}

export const start = ({ spares, tries }: Puzzle): State => ({
  replaced: [],
  switched: [],
  spares,
  tries,
  wasted: 0,
});

const left = (puzzle: Puzzle, state: State) => puzzle.faults.filter((p) => !state.replaced.includes(p));

export const isOff = (puzzle: Puzzle, state: State, piece: number) =>
  puzzle.off.includes(piece) && !state.switched.includes(piece);

/** Ciò che si vede andare: ha corrente ed è acceso. */
export const running = (puzzle: Puzzle, state: State): boolean[] =>
  works(puzzle, left(puzzle, state)).map((ok, piece) => ok && !isOff(puzzle, state, piece));

export const won = (puzzle: Puzzle, state: State) => !left(puzzle, state).length;
/** Non restano ricambi per tutti i guasti. */
export const lost = (puzzle: Puzzle, state: State) => state.spares < left(puzzle, state).length;

export function replace(puzzle: Puzzle, state: State, piece: number): 'fixed' | 'wasted' | 'already' {
  if (state.replaced.includes(piece)) return 'already';
  const fixed = puzzle.faults.includes(piece);
  state.replaced.push(piece);
  state.spares--;
  if (fixed) return 'fixed';
  state.wasted++;
  return 'wasted';
}

/** Alza un interruttore. «Senza fretta» toglie il limite alle prove. */
export function flip(puzzle: Puzzle, state: State, piece: number, calm: boolean): boolean {
  if (!isOff(puzzle, state, piece) || (!calm && state.tries <= 0)) return false;
  state.switched.push(piece);
  if (!calm) state.tries--;
  return true;
}

export type Why =
  | { why: 'supply' | 'ran' | 'off' | 'still' }
  | { why: 'box'; ran?: number }
  | { why: 'box-ran'; ran: number };

/** Perché il pezzo cambiato non c'entrava, da ciò che si vedeva. `ran`: l'apparecchio che lo dimostrava. */
export function why(puzzle: Puzzle, state: State, piece: number): Why {
  if (piece === 0) return { why: 'supply' };
  const on = running(puzzle, state);
  if (piece >= first(puzzle))
    return { why: isOff(puzzle, state, piece) ? 'off' : on[piece] ? 'ran' : 'still' };
  // Chi ha anche un secondo cavo di riserva non dimostra niente.
  const ran = puzzle.inputs.findIndex(
    (from, i) => i >= first(puzzle) && on[i] && from.includes(piece) && !puzzle.either[i],
  );
  return ran < 0 ? { why: 'box' } : { why: 'box-ran', ran };
}
