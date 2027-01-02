// Il labirinto di luce: il raggio entra da sinistra, rimbalza sugli specchi e deve uscire nel nodo giusto.
// La strada buona si costruisce per prima; poi specchi in più, ostacoli, e tutto girato a caso.

export type Mirror = '/' | '\\';

export interface Level {
  readonly rows: number;
  readonly cols: number;
  readonly mirrors: number;
  readonly walls: number;
  readonly bounces: number;
  /** Quanti specchi bisogna girare, almeno. */
  readonly taps: number;
}

const level = (...spec: [number, number, number, number, number, number]): Level => {
  const [rows, cols, mirrors, walls, bounces, taps] = spec;
  return { rows, cols, mirrors, walls, bounces, taps };
};

export const LEVELS: readonly Level[] = [
  level(4, 5, 3, 0, 2, 1),
  level(5, 6, 4, 1, 3, 1),
  level(5, 7, 5, 2, 4, 2),
  level(6, 8, 7, 3, 5, 2),
  level(7, 9, 8, 4, 6, 3),
  level(7, 10, 10, 5, 7, 4),
];

/** Riga e colonna; fuori dalla griglia di uno per l'entrata e per l'uscita. */
export type Cell = readonly [row: number, col: number];

export interface Puzzle {
  readonly rows: number;
  readonly cols: number;
  /** Riga da cui entra il raggio, da sinistra. */
  readonly entry: number;
  /** Il nodo da accendere, subito fuori dalla griglia. */
  readonly target: Cell;
  readonly mirrors: readonly Cell[];
  readonly walls: readonly Cell[];
  /** Da che parte è girato ogni specchio all'inizio. */
  readonly start: readonly Mirror[];
}

export interface Beam {
  /** Dall'entrata, per ogni specchio toccato, fino a dove finisce. */
  readonly points: Cell[];
  /** Gli specchi toccati, in ordine. */
  readonly hit: number[];
  /** Fuori dalla griglia o contro un ostacolo. `null`: gira in tondo. */
  readonly end: Cell | null;
}

const same = (a: Cell, b: Cell): boolean => a[0] === b[0] && a[1] === b[1];

export function trace(puzzle: Puzzle, turned: readonly Mirror[]): Beam {
  const { rows, cols, mirrors, walls, entry } = puzzle;
  let r = entry;
  let c = -1;
  let dr = 0;
  let dc = 1;
  const points: Cell[] = [[r, c]];
  const hit: number[] = [];
  for (let step = 0; step < rows * cols * 4; step++) {
    r += dr;
    c += dc;
    const out = r < 0 || r >= rows || c < 0 || c >= cols;
    if (out || walls.some((wall) => same(wall, [r, c]))) {
      points.push([r, c]);
      return { points, hit, end: [r, c] };
    }
    const at = mirrors.findIndex((mirror) => same(mirror, [r, c]));
    if (at < 0) continue;
    points.push([r, c]);
    hit.push(at);
    [dr, dc] = turned[at] === '/' ? [-dc, -dr] : [dc, dr];
  }
  return { points, hit, end: null };
}

export const solved = (puzzle: Puzzle, turned: readonly Mirror[]): boolean => {
  const { end } = trace(puzzle, turned);
  return end !== null && same(end, puzzle.target);
};

/** Quanti specchi bisogna girare, almeno, contando ogni strada che porta al nodo. */
export function fewest(puzzle: Puzzle): number {
  const n = puzzle.start.length;
  const turned = [...puzzle.start];
  let best = Infinity;
  for (let bits = 0; bits < 1 << n; bits++) {
    let taps = 0;
    for (let i = 0; i < n; i++) {
      const flip = (bits >> i) & 1;
      taps += flip;
      turned[i] = flip ? (puzzle.start[i] === '/' ? '\\' : '/') : puzzle.start[i]!;
    }
    if (taps < best && solved(puzzle, turned)) best = taps;
  }
  return best;
}

function dice(seed: number): (n: number) => number {
  let state = (seed ^ 0x6d2b79f5) >>> 0;
  return (n) => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) % n;
  };
}

/** La strada buona: `bounces` specchi, senza che un tratto ne attraversi uno già messo. */
function path({ rows, cols, bounces }: Level, roll: (n: number) => number) {
  const entry = roll(rows);
  const used = new Set<number>();
  const mirrors: Cell[] = [];
  const turned: Mirror[] = [];
  let r = entry;
  let c = -1;
  let dr = 0;
  let dc = 1;
  for (let k = 0; k <= bounces; k++) {
    const run: Cell[] = [];
    for (;;) {
      r += dr;
      c += dc;
      if (r < 0 || r >= rows || c < 0 || c >= cols) break;
      // Su uno specchio già messo il raggio girerebbe: questa strada non vale.
      if (mirrors.some((mirror) => same(mirror, [r, c]))) return null;
      run.push([r, c]);
    }
    if (k === bounces) {
      // Dritto fino al bordo: il nodo sta lì. Non può essere il foro d'entrata.
      if (same([r, c], [entry, -1])) return null;
      for (const [row, col] of run) used.add(row * cols + col);
      return { entry, target: [r, c] as Cell, mirrors, turned, used };
    }
    const free = run.filter(([row, col]) => !used.has(row * cols + col));
    if (!free.length) return null;
    const corner = free[roll(free.length)]!;
    for (const [row, col] of run) {
      used.add(row * cols + col);
      if (same([row, col], corner)) break;
    }
    [r, c] = corner;
    const kind: Mirror = roll(2) ? '/' : '\\';
    mirrors.push(corner);
    turned.push(kind);
    [dr, dc] = kind === '/' ? [-dc, -dr] : [dc, dr];
  }
  return null;
}

export function generate(at: number, seed: number): Puzzle {
  const spec = LEVELS[Math.min(LEVELS.length - 1, Math.max(0, at))]!;
  const roll = dice(seed);
  for (let attempt = 0; attempt < 5000; attempt++) {
    const good = path(spec, roll);
    if (!good) continue;
    const { rows, cols } = spec;
    const spare: Cell[] = [];
    for (let i = 0; i < rows * cols; i++) if (!good.used.has(i)) spare.push([Math.floor(i / cols), i % cols]);
    const take = (): Cell => spare.splice(roll(spare.length), 1)[0]!;
    const extra = spec.mirrors - spec.bounces;
    if (spare.length < extra + spec.walls) continue;
    const mirrors = [...good.mirrors, ...Array.from({ length: extra }, take)];
    const walls = Array.from({ length: spec.walls }, take);
    // Mescolati, perché l'ordine non tradisca quali contano.
    const order = mirrors.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = roll(i + 1);
      [order[i], order[j]] = [order[j]!, order[i]!];
    }
    const puzzle: Puzzle = {
      rows,
      cols,
      entry: good.entry,
      target: good.target,
      mirrors: order.map((i) => mirrors[i]!),
      walls,
      start: order.map(() => (roll(2) ? '/' : '\\') as Mirror),
    };
    // Troppo vicino alla soluzione non è un gioco. Prima il conto svelto sulla strada buona, poi quello vero.
    const wrong = puzzle.mirrors.filter((_, i) => {
      const k = order[i]!;
      return k < spec.bounces && puzzle.start[i] !== good.turned[k];
    }).length;
    if (wrong < spec.taps || fewest(puzzle) < spec.taps) continue;
    return puzzle;
  }
  throw new Error('labirinto: nessuna strada trovata');
}

export interface Run {
  readonly puzzle: Puzzle;
  readonly turned: Mirror[];
  /** Quante volte si è girato ogni specchio. */
  readonly turns: number[];
  beam: Beam;
  done: boolean;
}

export function startRun(at: number, seed: number): Run {
  const puzzle = generate(at, seed);
  const turned = [...puzzle.start];
  return { puzzle, turned, turns: turned.map(() => 0), beam: trace(puzzle, turned), done: false };
}

/** Un quarto di giro. `false` se non c'è niente da girare. */
export function turn(run: Run, at: number): boolean {
  if (run.done || !Number.isInteger(at) || at < 0 || at >= run.turned.length) return false;
  run.turned[at] = run.turned[at] === '/' ? '\\' : '/';
  run.turns[at]!++;
  run.beam = trace(run.puzzle, run.turned);
  run.done = solved(run.puzzle, run.turned);
  return true;
}

/** Nessuno specchio girato più di una volta. */
export const clean = (run: Run): boolean => run.turns.every((n) => n < 2);

/** Con le frecce: lo specchio più vicino da quella parte, o quello dov'eri. */
export function nextMirror(puzzle: Puzzle, from: number, dr: number, dc: number): number {
  const [r, c] = puzzle.mirrors[from]!;
  let best = from;
  let near = Infinity;
  puzzle.mirrors.forEach(([row, col], i) => {
    const along = (row - r) * dr + (col - c) * dc;
    if (along <= 0) return;
    const aside = Math.abs((row - r) * dc) + Math.abs((col - c) * dr);
    const d = along + aside * 2;
    if (d < near) {
      near = d;
      best = i;
    }
  });
  return best;
}

/** Lo specchio da girare adesso, sulla soluzione più corta: il primo che il raggio tocca. -1: nessuno. */
export function nextFlip({ puzzle, turned, beam }: Run): number {
  const trial = [...turned];
  let best: number[] | null = null;
  for (let bits = 1; bits < 1 << turned.length; bits++) {
    const flips: number[] = [];
    turned.forEach((mirror, i) => {
      const flip = (bits >> i) & 1;
      if (flip) flips.push(i);
      trial[i] = flip ? (mirror === '/' ? '\\' : '/') : mirror;
    });
    if ((!best || flips.length < best.length) && solved(puzzle, trial)) best = flips;
  }
  if (!best) return -1;
  return beam.hit.find((i) => best.includes(i)) ?? best[0]!;
}
