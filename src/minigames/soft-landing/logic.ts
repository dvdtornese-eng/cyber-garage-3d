// Atterra sul punto: un drone visto di lato e un tasto solo. Premuto spinge, lasciato scende.
// Campo largo 100 e alto 56, terra a 0. Passo fisso, misure della scheda.

import { seeded } from '../shell/random';

export const FIELD = { width: 100, height: 56 } as const;
export const START = { x: 5, y: 46 } as const;
export const FORWARD = 8;
export const GRAVITY = 14;
export const THRUST = 28;
export const STEP = 1 / 60;
export const TREE = { from: 38, to: 42, height: 20 } as const;
export const PAD_SWING = 6;
export const LANDINGS = 3;

export interface LandingLevel {
  /** Metà larghezza della piazzola. */
  half: number;
  /** Discesa massima ancora dolce. */
  maxDown: number;
  wind: number;
  moving: boolean;
  tree: boolean;
  /** Secondi di spinta; 0 = senza limite. */
  battery: number;
}

const level = (half: number, maxDown: number, extra: Partial<LandingLevel> = {}): LandingLevel => ({
  half,
  maxDown,
  wind: 0,
  moving: false,
  tree: false,
  battery: 0,
  ...extra,
});

export const LEVELS: readonly LandingLevel[] = [
  level(10, 12),
  level(8, 10),
  level(8, 10, { wind: 3 }),
  level(8, 10, { moving: true }),
  level(7, 9, { tree: true }),
  level(6, 9, { wind: 3, tree: true, battery: 6 }),
];

export interface Flight {
  x: number;
  y: number;
  vy: number;
  time: number;
  /** Secondi di spinta rimasti. */
  fuel: number;
}

export interface Attempt {
  /** Centro della piazzola quando sta ferma. */
  pad: number;
  /** Da dove cominciano vento e piazzola mobile. */
  phase: number;
}

export function createAttempts(seed: number): () => Attempt {
  const random = seeded(seed);
  return () => ({ pad: 66 + random() * 14, phase: random() * Math.PI * 2 });
}

export const takeoff = (level: LandingLevel): Flight => ({
  x: START.x,
  y: START.y,
  vy: 0,
  time: 0,
  fuel: level.battery || Infinity,
});

export const padAt = (level: LandingLevel, attempt: Attempt, time: number): number =>
  level.moving ? attempt.pad + Math.sin(time * 0.9 + attempt.phase) * PAD_SWING : attempt.pad;

export const windAt = (level: LandingLevel, attempt: Attempt, time: number): number =>
  level.wind * Math.sin(time * 0.7 + attempt.phase);

/** Come si sta scendendo: piano, quasi troppo, troppo forte. */
export type Descent = 'soft' | 'near' | 'hard';
export const descent = (level: LandingLevel, vy: number): Descent =>
  -vy <= level.maxDown * 0.75 ? 'soft' : -vy <= level.maxDown ? 'near' : 'hard';

export type Outcome = 'flying' | 'landed' | 'hard' | 'missed' | 'tree' | 'away';

/** Un passo di `STEP` secondi. A terra, `flight.vy` resta la velocità del tocco. */
export function step(flight: Flight, level: LandingLevel, attempt: Attempt, thrusting: boolean): Outcome {
  const push = thrusting && flight.fuel > 0;
  if (push) flight.fuel -= STEP;
  flight.time += STEP;
  flight.vy += ((push ? THRUST : 0) - GRAVITY) * STEP;
  flight.y += flight.vy * STEP;
  flight.x += (FORWARD + windAt(level, attempt, flight.time)) * STEP;
  if (flight.y > FIELD.height) {
    flight.y = FIELD.height;
    flight.vy = Math.min(flight.vy, 0);
  }
  if (level.tree && flight.x >= TREE.from && flight.x <= TREE.to && flight.y < TREE.height) return 'tree';
  if (flight.y <= 0) {
    flight.y = 0;
    if (-flight.vy > level.maxDown) return 'hard';
    return Math.abs(flight.x - padAt(level, attempt, flight.time)) <= level.half ? 'landed' : 'missed';
  }
  return flight.x > FIELD.width ? 'away' : 'flying';
}
