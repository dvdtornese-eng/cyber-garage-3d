// Il lancio nel cestino: fisica in un piano (avanti e in alto), senza scena né DOM.

export const THROW_HEIGHT = 1.1;
export const RIM = 0.35;
export const BALL_RADIUS = 0.045;
export const BALLS = 6;
export const NEEDED = 3;
export const ANGLE = { min: 20, max: 80 } as const;
export const SPEED = { min: 2.5, max: 7.5 } as const;
/** Passo fisso: lo stesso lancio finisce sempre nello stesso punto. */
const STEP = 1 / 240;
const GRAVITY = 9.81;
/** Il muro della stanza sta tanto oltre il cestino: la pallina non esce. La carta ci si spegne contro. */
export const BEHIND = 1.33;
const WALL_BOUNCE = 0.08;
/** Il tiro più alto possibile sale fino a circa 2,8 m: oltre non si va, per quanto si tiri. */
const LIFT = 5.78;
/** Quanto rimbalza sul bordo e sulla rete. */
const BOUNCE = 0.4;
/** Il carrello: quanto va veloce avanti e indietro, in radianti al secondo. */
const CART_PACE = 1.4;

export interface Level {
  distance: number;
  radius: number;
  /** Aria contro, in m/s². */
  wind: number;
  /** Di quanto va e viene il cestino sul carrello. */
  cart: number;
  /** Si vede il percorso dell'ultimo lancio. */
  trail: boolean;
  /** Quanta strada mostrano i puntini della mira: 1 fino al cestino. */
  aim: number;
}

export const LEVELS: readonly Level[] = [
  { distance: 2, radius: 0.17, wind: 0, cart: 0, trail: true, aim: 1 },
  { distance: 2.8, radius: 0.17, wind: 0, cart: 0, trail: true, aim: 0.7 },
  { distance: 2.8, radius: 0.17, wind: 0.8, cart: 0, trail: true, aim: 0.7 },
  { distance: 3.4, radius: 0.15, wind: 0, cart: 0.35, trail: false, aim: 0.5 },
  { distance: 3.2, radius: 0.15, wind: 1.2, cart: 0, trail: false, aim: 0.5 },
  { distance: 3.8, radius: 0.14, wind: 1.2, cart: 0.35, trail: false, aim: 0.4 },
];

export interface Flight {
  x: number;
  y: number;
  vx: number;
  vy: number;
  time: number;
  /** Dove ha attraversato scendendo l'altezza del bordo, rispetto al centro del cestino. */
  miss: number | null;
  result: 'in' | 'out' | null;
}

export interface Game {
  level: Level;
  thrown: number;
  made: number;
  streak: number;
  best: number;
  /** Quanti lanci fuori sono finiti oltre il cestino e quanti prima. */
  long: number;
  short: number;
  /** La pallina in volo, o appena arrivata. */
  flight: Flight | null;
  /** Il tempo del carrello e il resto non ancora simulato. */
  clock: number;
  rest: number;
}

export const createGame = (level: number): Game => ({
  level: LEVELS[level]!,
  thrown: 0,
  made: 0,
  streak: 0,
  best: 0,
  long: 0,
  short: 0,
  flight: null,
  clock: 0,
  rest: 0,
});

/** Dove sta adesso il centro del cestino, dal punto di lancio. */
export const basketAt = ({ level, clock }: Game): number =>
  level.distance + level.cart * Math.sin(clock * CART_PACE);

export const speedOf = (force: number): number => SPEED.min + force * (SPEED.max - SPEED.min);

/** La velocità del lancio a quest'angolo: quella della forza, finché la pallina non salirebbe troppo. */
const paceOf = (radians: number, force: number): number => Math.min(speedOf(force), LIFT / Math.sin(radians));

/** `angle` in gradi, `force` fra 0 e 1. Falso se c'è già una pallina in volo o sono finite. */
export function launch(game: Game, angle: number, force: number): boolean {
  if ((game.flight && !game.flight.result) || game.thrown >= BALLS) return false;
  const radians = (angle * Math.PI) / 180;
  const speed = paceOf(radians, force);
  game.thrown++;
  game.flight = {
    x: 0,
    y: THROW_HEIGHT,
    vx: Math.cos(radians) * speed,
    vy: Math.sin(radians) * speed,
    time: 0,
    miss: null,
    result: null,
  };
  return true;
}

/** Un pezzo del volo, senza cestino: quanto scende, quanto lo spinge l'aria, dove trova il muro. */
function glide(flight: Pick<Flight, 'x' | 'y' | 'vx' | 'vy'>, { wind, distance }: Level): boolean {
  flight.vx -= wind * STEP;
  flight.vy -= GRAVITY * STEP;
  flight.x += flight.vx * STEP;
  flight.y += flight.vy * STEP;
  const wall = distance + BEHIND - BALL_RADIUS;
  if (flight.x <= wall || flight.vx <= 0) return false;
  flight.x = wall;
  flight.vx *= -WALL_BOUNCE;
  return true;
}

/** La pallina immaginaria della mira: una sola, perché si ricalcola mentre si tira. */
const ghost = { x: 0, y: 0, vx: 0, vy: 0 };

/**
 * La strada che farebbe il lancio, per la mira: `visit` riceve un punto ogni `every` secondi finché la pallina
 * non scende al bordo del cestino. Con `part` minore di 1 si mostra solo il primo tratto.
 */
export function trace(
  level: Level,
  angle: number,
  force: number,
  every: number,
  part: number,
  visit: (x: number, y: number) => void,
): void {
  const radians = (angle * Math.PI) / 180;
  const speed = paceOf(radians, force);
  const fly = () => {
    ghost.x = 0;
    ghost.y = THROW_HEIGHT;
    ghost.vx = Math.cos(radians) * speed;
    ghost.vy = Math.sin(radians) * speed;
  };
  let steps = 0;
  for (fly(); ghost.y > RIM || ghost.vy > 0; steps++) glide(ghost, level);
  fly();
  const gap = Math.max(1, Math.round(every / STEP));
  for (let i = 1; i <= steps * part; i++) {
    glide(ghost, level);
    if (i % gap === 0) visit(ghost.x, ghost.y);
  }
}

/** Il rimbalzo su un punto del bordo. */
function rim(flight: Flight, at: number): void {
  const dx = flight.x - at;
  const dy = flight.y - RIM;
  const gap = Math.hypot(dx, dy);
  if (gap >= BALL_RADIUS || gap === 0) return;
  const nx = dx / gap;
  const ny = dy / gap;
  flight.x = at + nx * BALL_RADIUS;
  flight.y = RIM + ny * BALL_RADIUS;
  const into = flight.vx * nx + flight.vy * ny;
  if (into >= 0) return;
  flight.vx -= (1 + BOUNCE) * into * nx;
  flight.vy -= (1 + BOUNCE) * into * ny;
}

function step(game: Game, flight: Flight, basket: number): void {
  const { radius } = game.level;
  const before = flight.x;
  const height = flight.y;
  // Chi arriva al muro era lungo, anche se poi ricade corto.
  if (glide(flight, game.level)) flight.miss ??= flight.x - basket;
  flight.time += STEP;
  if (flight.miss === null && height >= RIM && flight.y < RIM) flight.miss = flight.x - basket;
  rim(flight, basket - radius);
  rim(flight, basket + radius);
  // La rete: da fuori non si passa.
  if (flight.y < RIM)
    for (const side of [-1, 1]) {
      const wall = basket + side * (radius + BALL_RADIUS);
      if ((before - wall) * side >= 0 && (flight.x - wall) * side < 0) {
        flight.x = wall;
        flight.vx *= -BOUNCE;
      }
    }
  const inside = Math.abs(flight.x - basket) < radius;
  if (inside && flight.y < RIM - BALL_RADIUS) flight.result = 'in';
  else if (flight.y <= BALL_RADIUS || flight.time > 4) flight.result = 'out';
}

/**
 * Porta avanti il carrello e la pallina. `still`: il carrello aspetta («Senza fretta», mentre si mira).
 * Restituisce il lancio appena finito, una volta sola.
 */
export function advance(game: Game, delta: number, still = false): Flight | null {
  let landed: Flight | null = null;
  for (game.rest += Math.min(delta, 0.1); game.rest >= STEP; game.rest -= STEP) {
    if (!still) game.clock += STEP;
    const flight = game.flight;
    if (!flight || flight.result) continue;
    step(game, flight, basketAt(game));
    if (!flight.result) continue;
    landed = flight;
    if (flight.result === 'in') {
      game.made++;
      game.best = Math.max(game.best, ++game.streak);
    } else {
      game.streak = 0;
      if ((flight.miss ?? 0) > 0) game.long++;
      else game.short++;
    }
  }
  return landed;
}

/** Fin dove arriva un lancio, in metri dal punto di partenza. */
export interface Reach {
  left: number;
  right: number;
  top: number;
}

/** La partita e il volo immaginari con cui si misura un lancio prima che parta. */
const dry = createGame(0);
const dryFlight: Flight = { x: 0, y: 0, vx: 0, vy: 0, time: 0, miss: null, result: null };

/** Tutto il volo che farebbe questo lancio, rimbalzi compresi, scritto in `out`. La partita non cambia. */
export function reach(game: Game, angle: number, force: number, out: Reach): Reach {
  Object.assign(dry, game);
  dry.flight = dryFlight;
  const radians = (angle * Math.PI) / 180;
  const speed = paceOf(radians, force);
  Object.assign(dryFlight, { x: 0, y: THROW_HEIGHT, time: 0, miss: null, result: null });
  dryFlight.vx = Math.cos(radians) * speed;
  dryFlight.vy = Math.sin(radians) * speed;
  out.left = out.right = 0;
  out.top = THROW_HEIGHT;
  while (!dryFlight.result) {
    dry.clock += STEP;
    step(dry, dryFlight, basketAt(dry));
    out.left = Math.min(out.left, dryFlight.x);
    out.right = Math.max(out.right, dryFlight.x);
    out.top = Math.max(out.top, dryFlight.y);
  }
  return out;
}

export const isOver = (game: Game): boolean => game.thrown >= BALLS && game.flight?.result != null;

/** Che cosa provare dopo, guardando dove sono finiti i lanci sbagliati: quasi tutti vuol dire tre su quattro. */
export function advice({ long, short }: Game): 'less' | 'more' | 'angle' {
  if (long >= (long + short) * 0.75 && long > 0) return 'less';
  return short >= (long + short) * 0.75 && short > 0 ? 'more' : 'angle';
}
