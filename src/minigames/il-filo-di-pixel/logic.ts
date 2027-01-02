// Il filo di PIXEL: si ripassa il disegno senza uscire dal bordo. Uscire lascia una sbavatura e si
// continua; oltre cinque si riprova. Il tratto avanza solo dove si è passati.

import { FIGURES, type Point } from './figures';

export interface Level {
  /** Quanto è lungo il filo e quanto è largo il bordo, in centimetri. */
  readonly length: number;
  readonly width: number;
  /** Un pezzo di matita sparisce mentre passi. */
  readonly fades: boolean;
  /** Senza mai staccare. */
  readonly unbroken: boolean;
}

const level = (length: number, mm: number, fades = false, unbroken = false): Level => ({
  length,
  width: mm / 10,
  fades,
  unbroken,
});

export const LEVELS: readonly Level[] = [
  level(60, 16),
  level(80, 13),
  level(90, 11),
  level(110, 10, true),
  level(120, 8),
  level(150, 7, false, true),
];

export const SMUDGES = 5;
/** Centimetri fra un punto e l'altro del filo. */
export const STEP = 0.2;
/** Quanto avanti si cerca: abbastanza per non restare indietro, troppo poco per saltare a un incrocio. */
const AHEAD = 1.4;
const BEHIND = 1;
/** Di quanto il centro di ogni disegno sta sotto quello del foglio. */
const LOW = 0.6;

/** Il disegno scalato alla lunghezza del livello, a passi uguali. */
export function wire(at: number): Point[] {
  const index = Math.min(LEVELS.length - 1, Math.max(0, at));
  const shape = FIGURES[index]!;
  let total = 0;
  for (let i = 1; i < shape.length; i++)
    total += Math.hypot(shape[i]![0] - shape[i - 1]![0], shape[i]![1] - shape[i - 1]![1]);
  const scale = LEVELS[index]!.length / total;
  const points: Point[] = [[shape[0]![0] * scale, shape[0]![1] * scale]];
  let carry = 0;
  for (let i = 1; i < shape.length; i++) {
    const [ax, ay] = [shape[i - 1]![0] * scale, shape[i - 1]![1] * scale];
    const [bx, by] = [shape[i]![0] * scale, shape[i]![1] * scale];
    const span = Math.hypot(bx - ax, by - ay);
    for (let d = STEP - carry; d <= span; d += STEP)
      points.push([ax + ((bx - ax) * d) / span, ay + ((by - ay) * d) / span]);
    carry = (carry + span) % STEP;
  }
  // Un poco sotto il centro del foglio: in alto, sullo schermo, c'è il cartellino del livello.
  const ys = points.map((point) => point[1]);
  const down = LOW - (Math.min(...ys) + Math.max(...ys)) / 2;
  return points.map(([x, y]): Point => [x, y + down]);
}

export interface Smudge {
  readonly at: Point;
  /** In curva o sul dritto. */
  readonly curve: boolean;
}

export interface Run {
  readonly level: Level;
  /** Il primo disegno non si perde: le sbavature restano segnate e basta. */
  readonly forgiving: boolean;
  readonly wire: Point[];
  readonly width: number;
  /** L'ultimo punto del filo ripassato. */
  tip: number;
  /** Fuori dal bordo adesso. */
  out: boolean;
  readonly smudges: Smudge[];
  /** Il tratto pulito più lungo, in punti, e quello in corso. */
  best: number;
  streak: number;
  state: 'playing' | 'won' | 'lost';
  /** Perso perché si è staccata la matita. */
  lifted: boolean;
}

export function startRun(at: number, calm: boolean): Run {
  const spec = LEVELS[Math.min(LEVELS.length - 1, Math.max(0, at))]!;
  return {
    level: spec,
    forgiving: at === 0,
    wire: wire(at),
    width: spec.width * (calm ? 1.5 : 1),
    tip: 0,
    out: false,
    smudges: [],
    best: 0,
    streak: 0,
    state: 'playing',
    lifted: false,
  };
}

/** Quanto gira il filo attorno a un punto, in radianti fra un centimetro prima e uno dopo. */
export function bend(points: readonly Point[], i: number): number {
  const reach = Math.round(1 / STEP);
  const a = points[Math.max(0, i - reach)]!;
  const b = points[i]!;
  const c = points[Math.min(points.length - 1, i + reach)]!;
  const turn = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]);
  return Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
}

/** La punta della matita si trova in `pen`. Torna `true` se il filo è avanzato. */
export function move(run: Run, pen: Point): boolean {
  if (run.state !== 'playing') return false;
  const from = Math.max(0, run.tip - Math.round(BEHIND / STEP));
  const to = Math.min(run.wire.length - 1, run.tip + Math.round(AHEAD / STEP));
  const far = (i: number) => Math.hypot(run.wire[i]![0] - pen[0], run.wire[i]![1] - pen[1]);
  let near = run.tip;
  let best = Infinity;
  for (let i = from; i <= to; i++) {
    const d = far(i);
    if (d < best) {
      best = d;
      near = i;
    }
  }
  // Dove il filo torna sui suoi passi due punti stanno nello stesso posto: conta quello ancora da fare.
  for (let i = run.tip + 1; i <= to; i++)
    if (far(i) <= best + STEP / 2) {
      near = i;
      break;
    }
  if (best > run.width / 2) {
    // Un errore tenuto premuto si conta una volta sola.
    if (run.out) return false;
    run.out = true;
    run.streak = 0;
    run.smudges.push({ at: pen, curve: bend(run.wire, near) > 0.35 });
    if (run.smudges.length > SMUDGES && !run.forgiving) run.state = 'lost';
    return false;
  }
  // Rientrati, si conta di nuovo solo se si è tornati bene dentro: sul bordo non si sbava a raffica.
  if (run.out && best > run.width * 0.4) return false;
  run.out = false;
  if (near <= run.tip) return false;
  run.streak += near - run.tip;
  run.best = Math.max(run.best, run.streak);
  run.tip = near;
  if (run.tip >= run.wire.length - 1) run.state = 'won';
  return true;
}

/** Si può riprendere il tratto solo da dove lo si è lasciato. */
export function canStart(run: Run, pen: Point): boolean {
  const [x, y] = run.wire[run.tip]!;
  return run.state === 'playing' && Math.hypot(pen[0] - x, pen[1] - y) <= Math.max(1, run.width);
}

/**
 * La matita tocca il foglio, anche un poco accanto alla linea: la sbavatura si conta solo quando si esce
 * dal bordo dopo esserci entrati.
 */
export function touch(run: Run): void {
  run.out = true;
}

/** La mano da tastiera: quanto trema (in larghezze di bordo), e quanto va svelta e corregge (cm al secondo). */
const SHAKE = 0.66;
const PACE = 2.6;
const NUDGE = 1.3;

export interface Hand {
  /** Quanto l'hanno spostata le frecce. */
  x: number;
  y: number;
  /** Da dove parte il tremolio, e da quanto va. */
  clock: number;
}

export const hand = (seed: number): Hand => ({ x: 0, y: 0, clock: seed % 97 });

/** Dove va la punta da tastiera: segue il filo un poco avanti, tremando; `push` sono le frecce premute. */
export function steer(run: Run, state: Hand, pen: Point, push: Point, delta: number): Point {
  state.clock += delta;
  const room = run.width;
  // Lasciata la freccia, la mano torna piano sulla linea.
  const ease = Math.exp(-delta);
  state.x = Math.max(-room, Math.min(room, state.x * ease + push[0] * NUDGE * delta));
  state.y = Math.max(-room, Math.min(room, state.y * ease + push[1] * NUDGE * delta));
  const i = Math.min(run.wire.length - 1, run.tip + 3);
  const aim = run.wire[i]!;
  const back = run.wire[Math.max(0, i - 5)]!;
  const along = Math.hypot(aim[0] - back[0], aim[1] - back[1]) || 1;
  // Uno sbandamento di traverso, lungo e ogni tanto forte. Segue il bordo del livello: con «Senza fretta»
  // il bordo si allarga, la mano no.
  const sway = Math.sin(state.clock * 0.4) ** 5 * run.level.width * SHAKE;
  const dx = aim[0] + state.x - ((aim[1] - back[1]) / along) * sway - pen[0];
  const dy = aim[1] + state.y + ((aim[0] - back[0]) / along) * sway - pen[1];
  const step = Math.min(1, (PACE * delta) / (Math.hypot(dx, dy) || 1));
  return [pen[0] + dx * step, pen[1] + dy * step];
}

/** La matita si stacca: all'ultimo livello il tratto è rovinato. */
export function lift(run: Run): void {
  run.out = false;
  if (run.state !== 'playing' || !run.level.unbroken || run.tip === 0) return;
  run.state = 'lost';
  run.lifted = true;
}

/** Centimetri del tratto pulito più lungo. */
export const clean = (run: Run): number => Math.round(run.best * STEP);

/** Dove si sbava di più: la zona del foglio e se in curva. `null` senza sbavature. */
export function worst(run: Run): { zone: 'left' | 'right' | 'top' | 'bottom'; curve: boolean } | null {
  if (!run.smudges.length) return null;
  const votes = { left: 0, right: 0, top: 0, bottom: 0 };
  let curves = 0;
  for (const { at, curve } of run.smudges) {
    // Il foglio è più largo che alto.
    const zone =
      Math.abs(at[0]) * 0.62 > Math.abs(at[1])
        ? at[0] < 0
          ? 'left'
          : 'right'
        : at[1] < 0
          ? 'top'
          : 'bottom';
    votes[zone]++;
    if (curve) curves++;
  }
  const zone = (Object.keys(votes) as (keyof typeof votes)[]).reduce((a, b) => (votes[b] > votes[a] ? b : a));
  return { zone, curve: curves * 2 >= run.smudges.length };
}
