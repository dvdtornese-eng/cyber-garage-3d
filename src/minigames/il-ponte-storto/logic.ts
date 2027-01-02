// Isole sospese unite da mezzi ponti. I due capi di un ponte stanno lontani fra loro, ma esiste un punto di vista da cui
// si toccano: si gira il mondo finché non lo si trova. Angoli in radianti, misure in metri.

import { seeded } from '../shell/random';

export type Spot = readonly [number, number, number];

export interface Rules {
  bridges: number;
  /** Si può anche inclinare, non solo girare. */
  tilt: boolean;
  /** Di quanto si può sbagliare, in gradi. */
  tolerance: number;
  /** Mezzi ponti che non c'entrano, con la ringhiera diversa. */
  decoys: number;
  /** Secondi di lanterna; null = quanti se ne vogliono. */
  limit: number | null;
}

export const LEVELS: readonly Rules[] = [
  { bridges: 1, tilt: false, tolerance: 10, decoys: 0, limit: null },
  { bridges: 2, tilt: false, tolerance: 8, decoys: 0, limit: 40 },
  { bridges: 2, tilt: true, tolerance: 8, decoys: 0, limit: 45 },
  { bridges: 3, tilt: true, tolerance: 7, decoys: 1, limit: 60 },
  { bridges: 4, tilt: true, tolerance: 6.5, decoys: 1, limit: 75 },
  { bridges: 5, tilt: true, tolerance: 6, decoys: 2, limit: 90 },
];

/** Raggio di un'isola e lunghezza di mezzo ponte. */
export const ISLAND = 0.3;
export const HALF = 0.32;
/** Tutto il mondo sta in una palla di questo raggio, così non esce mai dall'inquadratura. */
export const WORLD = 1.7;
/** Inclinazioni permesse, e quella fissa dei primi livelli. */
export const TILT = { least: 0.16, most: 1.1, still: 0.5 };
/** Quanto restare sul punto giusto perché si agganci, in secondi. */
export const SETTLE = 0.22;
/** Secondi del robottino per attraversare. */
export const WALK = 1.7;

/** Un punto di vista: quanto il mondo è girato e quanto è inclinato. */
export interface View {
  turn: number;
  tilt: number;
}

/** Da un punto di vista, la direzione verso chi guarda, nelle misure del mondo. */
export const toward = ({ turn, tilt }: View): Spot => [
  -Math.sin(turn) * Math.cos(tilt),
  Math.sin(tilt),
  Math.cos(turn) * Math.cos(tilt),
];
/** E la direzione che sullo schermo va verso destra: è sempre orizzontale. */
export const across = ({ turn }: Pick<View, 'turn'>): Spot => [Math.cos(turn), 0, Math.sin(turn)];

/** Dove cade un punto sullo schermo, visto da lontanissimo. */
export function project(point: Spot, view: View): readonly [number, number] {
  const right = across(view);
  const to = toward(view);
  const x = point[0] * right[0] + point[2] * right[2];
  // L'alto dello schermo è ciò che resta, perpendicolare agli altri due.
  const up: Spot = [
    to[1] * right[2] - to[2] * right[1],
    to[2] * right[0] - to[0] * right[2],
    to[0] * right[1] - to[1] * right[0],
  ];
  return [x, point[0] * up[0] + point[1] * up[1] + point[2] * up[2]];
}

const add = (a: Spot, b: Spot, by = 1): Spot => [a[0] + b[0] * by, a[1] + b[1] * by, a[2] + b[2] * by];
const gap = (a: Spot, b: Spot) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const flat = (a: readonly [number, number], b: readonly [number, number]) =>
  Math.hypot(a[0] - b[0], a[1] - b[1]);

export interface Bridge {
  /** Da dove si vede unito. */
  view: View;
  /** I due capi: quello da cui si parte e quello dove si arriva. */
  from: Spot;
  to: Spot;
}

export interface Decoy {
  /** Il ponte a cui somiglia. */
  bridge: number;
  view: View;
  end: Spot;
}

export interface World {
  islands: readonly Spot[];
  bridges: readonly Bridge[];
  decoys: readonly Decoy[];
  start: View;
}

/** Quanto distano due punti di vista, in gradi. */
export function apart(a: View, b: View): number {
  const u = toward(a);
  const v = toward(b);
  const dot = u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  return (Math.acos(Math.max(-1, Math.min(1, dot))) * 180) / Math.PI;
}

/** Sullo schermo niente deve stare davanti al punto in cui i due capi si toccano. */
const clear = (point: Spot, view: View, others: readonly Spot[], room: number) => {
  const at = project(point, view);
  return others.every((other) => flat(project(other, view), at) > room);
};

function attempt(rules: Rules, random: () => number): World | null {
  const between = (from: number, to: number) => from + random() * (to - from);
  const inside = WORLD - ISLAND;
  const islands: Spot[] = [[between(-0.9, 0.9), between(-0.5, 0.5), between(-0.9, 0.9)]];
  const bridges: Bridge[] = [];

  /** Un'isola in più, se da qui ci sta. */
  const extend = (): boolean => {
    const here = islands.at(-1)!;
    const last = bridges.at(-1)?.view;
    const view: View = {
      turn: between(-Math.PI, Math.PI),
      tilt: rules.tilt ? between(0.3, 0.95) : TILT.still,
    };
    if (last && apart(view, last) < 40) return false;
    const right = across(view);
    // Il ponte nuovo non parte dallo stesso lato da cui si è arrivati.
    if (last && -(right[0] * across(last)[0] + right[2] * across(last)[2]) > 0.6) return false;
    const from = add(here, right, ISLAND + HALF);
    const to = add(from, toward(view), (random() < 0.5 ? -1 : 1) * between(1, 1.8));
    const next = add(to, right, ISLAND + HALF);
    if (Math.hypot(...next) > inside) return false;
    if (islands.some((island) => gap(island, next) < ISLAND * 2.6)) return false;
    // Nessun'isola di prima sta davanti al punto in cui il ponte si chiude, né questa davanti ai ponti già messi.
    if (!clear(from, view, islands.slice(0, -1), ISLAND + 0.2)) return false;
    if (bridges.some((bridge) => !clear(bridge.from, bridge.view, [next], ISLAND + 0.2))) return false;
    islands.push(next);
    bridges.push({ view, from, to });
    return true;
  };
  for (let tries = 0; bridges.length < rules.bridges; tries++) {
    if (tries > 400) return null;
    extend();
  }

  const decoys: Decoy[] = [];
  for (let i = 0; i < rules.decoys; i++) {
    const bridge = rules.bridges - 1 - i;
    const real = bridges[bridge]!;
    const view: View = {
      turn: real.view.turn + (random() < 0.5 ? -1 : 1) * between(0.45, 0.7),
      tilt: real.view.tilt > 0.62 ? real.view.tilt - 0.35 : real.view.tilt + 0.35,
    };
    const end = add(real.from, toward(view), (random() < 0.5 ? -1 : 1) * between(0.9, 1.5));
    if (Math.hypot(...end) > WORLD) return null;
    if (islands.some((island) => gap(island, end) < ISLAND + HALF + 0.12)) return null;
    decoys.push({ bridge, view, end });
  }

  const first = bridges[0]!.view;
  const start: View = {
    turn: first.turn + (random() < 0.5 ? -1 : 1) * between(1, 1.7),
    tilt: TILT.still,
  };
  return { islands, bridges, decoys, start };
}

/** Un mondo nuovo a ogni partita: si prova finché non ci sta tutto. */
export function worldAt(rules: Rules, seed: number): World {
  const random = seeded(seed);
  for (let i = 0; i < 400; i++) {
    const world = attempt(rules, random);
    if (world) return world;
  }
  throw new Error('Nessun mondo possibile con queste regole');
}

export interface Game {
  view: View;
  /** Il ponte da unire adesso; pari al loro numero = tutti fatti. */
  bridge: number;
  /** Da quanto si è sul punto giusto. */
  settled: number;
  /** Da quanto si è su un mezzo ponte che non c'entra. */
  fooled: number;
  time: number;
  traps: number;
}

export const gameAt = (world: World): Game => ({
  view: { ...world.start },
  bridge: 0,
  settled: 0,
  fooled: 0,
  time: 0,
  traps: 0,
});

/** Gira il mondo di tanto. Nei primi livelli l'inclinazione non cambia. */
export function rotate(game: Game, rules: Rules, turn: number, tilt: number): void {
  game.view.turn += turn;
  if (rules.tilt) game.view.tilt = Math.max(TILT.least, Math.min(TILT.most, game.view.tilt + tilt));
}

/** Da 0 (lontano) a 1 (i capi si toccano): il colore e la nota che dicono «acqua, fuoco». */
export function closeness(game: Game, world: World): number {
  const bridge = world.bridges[game.bridge];
  return bridge ? Math.max(0, 1 - apart(game.view, bridge.view) / 55) : 1;
}

export type Event = 'none' | 'joined' | 'fooled' | 'late';

/** `free`: la mano ha lasciato. Chi lascia vicino al punto giusto ci arriva da solo. */
export function step(
  game: Game,
  world: World,
  rules: Rules,
  delta: number,
  { calm = false, free = false } = {},
): Event {
  const bridge = world.bridges[game.bridge];
  if (!bridge) return 'none';
  game.time += delta;
  if (rules.limit !== null && !calm && game.time > rules.limit) return 'late';
  const room = rules.tolerance * (calm ? 1.4 : 1) * (free ? 1.5 : 1);
  if (apart(game.view, bridge.view) <= room) {
    game.settled += delta;
    if (game.settled >= SETTLE) {
      game.settled = game.fooled = 0;
      return 'joined';
    }
    return 'none';
  }
  game.settled = 0;
  const trap = world.decoys.some(
    (decoy) => decoy.bridge === game.bridge && apart(game.view, decoy.view) <= room,
  );
  const before = game.fooled;
  game.fooled = trap ? before + delta : 0;
  if (before < SETTLE * 2 && game.fooled >= SETTLE * 2) {
    game.traps++;
    return 'fooled';
  }
  return 'none';
}

/** Il giro più corto fra due angoli. */
export const shortest = (from: number, to: number): number =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));
