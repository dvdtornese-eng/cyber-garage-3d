// Atterra sul punto: un drone visto di lato e un tasto solo. Premuto sale, lasciato scende.
// Campo largo 16 e alto 9, y verso l'alto, terra a 0.

export interface Level {
  /** Quota di partenza. */
  height: number;
  /** Velocità di lato; il drone rimbalza sulle pareti. */
  drift: number;
  /** Mezza larghezza del bersaglio. */
  pad: number;
  /** Velocità del bersaglio, 0 = fermo. */
  padSpeed: number;
  /** Velocità di discesa ancora dolce. */
  safe: number;
}

export interface Flight {
  x: number;
  y: number;
  vx: number;
  vy: number;
  padX: number;
  padV: number;
}

export const FIELD = { width: 16, height: 9 } as const;
export const GRAVITY = 3.2;
export const THRUST = 6.4;
const TOP = FIELD.height - 0.6;
const EDGE = 0.8;
const RELAXED = 0.6;

export const takeoff = (level: Level): Flight => ({
  x: 1.5,
  y: level.height,
  vx: level.drift,
  vy: 0,
  padX: 11,
  padV: level.padSpeed,
});

export type Landing = 'flying' | 'good' | 'missed' | 'hard';

/** Muove tutto di `delta` secondi e dice se si è toccata terra. Senza fretta, il tempo scorre più piano. */
export function step(
  flight: Flight,
  level: Level,
  thrusting: boolean,
  delta: number,
  relaxed = false,
): Landing {
  const dt = delta * (relaxed ? RELAXED : 1);
  flight.vy += ((thrusting ? THRUST : 0) - GRAVITY) * dt;
  flight.y += flight.vy * dt;
  flight.x += flight.vx * dt;
  flight.padX += flight.padV * dt;
  if (flight.x < EDGE || flight.x > FIELD.width - EDGE) {
    flight.x = Math.max(EDGE, Math.min(FIELD.width - EDGE, flight.x));
    flight.vx = -flight.vx;
  }
  if (flight.padX < 2 || flight.padX > FIELD.width - 2) {
    flight.padX = Math.max(2, Math.min(FIELD.width - 2, flight.padX));
    flight.padV = -flight.padV;
  }
  if (flight.y > TOP) {
    flight.y = TOP;
    flight.vy = Math.min(flight.vy, 0);
  }
  if (flight.y > 0) return 'flying';
  flight.y = 0;
  if (-flight.vy > level.safe) return 'hard';
  return Math.abs(flight.x - flight.padX) <= level.pad ? 'good' : 'missed';
}

/** Da 0 a 100: quanto al centro e quanto piano. */
export function score(flight: Flight, level: Level): number {
  const aim = 1 - Math.min(1, Math.abs(flight.x - flight.padX) / level.pad);
  const soft = 1 - Math.min(1, -flight.vy / level.safe);
  return Math.round(50 + aim * 35 + soft * 15);
}
