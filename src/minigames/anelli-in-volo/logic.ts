// Il drone avanza da solo lungo la gabbia, avanti e indietro; chi pilota indica il punto nel piano davanti a sé
// (z di lato, y in altezza). Il drone lo insegue con il suo ritardo e continua per inerzia: si frena prima.

import { seeded } from '../shell/random';

export interface Level {
  rings: number;
  /** Larghezza degli anelli in metri. */
  width: number;
  /** Il ritardo del drone, in secondi. */
  delay: number;
  /** Quanto cambiano d'altezza, da 0 (tutti uguali) a 1. */
  climb: number;
  /** Gli anelli che vanno su e giù. */
  moving: readonly number[];
  /** Spinta dell'aria di lato, in m/s². */
  wind: number;
  /** L'aria cambia verso ogni tanti secondi (0 = mai). */
  shift: number;
}

const still = { moving: [], wind: 0, shift: 0 } as const;
export const LEVELS: readonly Level[] = [
  { ...still, rings: 5, width: 1.2, delay: 0.25, climb: 0 },
  { ...still, rings: 6, width: 1, delay: 0.3, climb: 1 },
  { ...still, rings: 7, width: 1, delay: 0.3, climb: 1, moving: [3] },
  { ...still, rings: 8, width: 0.85, delay: 0.35, climb: 1, wind: 6.5 },
  { ...still, rings: 9, width: 0.85, delay: 0.35, climb: 1, moving: [2, 6] },
  { ...still, rings: 10, width: 0.75, delay: 0.4, climb: 1, wind: 4.8, shift: 4.5 },
];

/** Anelli mancati che si perdonano. */
export const ALLOWED = 3;
/** Metri al secondo lungo la gabbia. */
export const SPEED = 0.9;
/** Con «Più lento» il drone avanza a questa frazione della velocità. */
export const CALM_PACE = 0.6;
/** Fra un anello e il seguente, e prima del primo. */
const GAP = 1.4;
const FIRST = 2.1;
/** La corsa lungo la gabbia, dalla rete al fondo. */
export const NEAR = 2.2;
export const FAR = 6.2;
/** Metà ingombro del drone: il suo centro deve passare almeno a tanto dal bordo. */
const BODY = 0.12;
/** Dove si può indicare. */
export const AIM = { z: [-1.8, 1.8], y: [0.65, 3.15] } as const;
/** La rete: contro questa si rimbalza piano. Sta dove il drone si vede ancora da chi pilota. */
export const NET = { z: [-2.1, 2.1], y: [0.55, 3.25] } as const;

export interface Ring {
  /** Metri percorsi a cui lo si incontra. */
  at: number;
  x: number;
  z: number;
  y: number;
  moving: boolean;
}

/** La profondità dopo `s` metri: avanti fino in fondo, poi indietro. */
export function depth(s: number): number {
  const leg = FAR - NEAR;
  const u = s % (2 * leg);
  return u < leg ? NEAR + u : FAR - (u - leg);
}

/** Gli anelli di un livello: sempre gli stessi, così i record si confrontano. */
export function ringsOf(index: number): Ring[] {
  const level = LEVELS[index] ?? LEVELS[0]!;
  const random = seeded(811 + index);
  const rings: Ring[] = [];
  let z = 0;
  let y = 1.8;
  for (let i = 0; i < level.rings; i++) {
    // Abbastanza lontano dal precedente da doversi muovere, non tanto da non farcela.
    // Alla stessa altezza si va semplicemente di qua e di là.
    if (!level.climb) z = (i % 2 ? -1 : 1) * (0.6 + random() * 0.2);
    for (let tries = 0; level.climb && tries < 200; tries++) {
      const nz = random() * 2.8 - 1.4;
      const ny = 1.05 + random() * 1.7;
      const away = Math.hypot(nz - z, ny - y);
      // E mai troppo in mezzo: restando fermi non se ne prende quasi nessuno.
      if (away < 0.85 || away > 1.6 || Math.hypot(nz, ny - 1.8) < 0.55) continue;
      z = nz;
      y = ny;
      break;
    }
    const at = FIRST + i * GAP;
    rings.push({ at, x: depth(at), z, y, moving: level.moving.includes(i) });
  }
  return rings;
}

/** L'altezza di un anello all'istante `t`. */
export const heightAt = (ring: Ring, t: number): number =>
  ring.moving ? ring.y + Math.sin(t * 1.4) * 0.45 : ring.y;

/** La spinta di lato all'istante `t`: quando cambia verso lo fa in mezzo secondo. */
export function windAt({ wind, shift }: Level, t: number): number {
  if (!shift) return wind;
  const turn = Math.floor(t / shift);
  const way = turn % 2 ? -1 : 1;
  const into = t - turn * shift;
  return wind * way * (turn && into < 0.5 ? into * 4 - 1 : 1);
}

export interface Flight {
  level: Level;
  rings: Ring[];
  /** Secondi passati e metri percorsi. */
  t: number;
  s: number;
  z: number;
  y: number;
  vz: number;
  vy: number;
  next: number;
  hits: number;
  misses: number;
  streak: number;
  best: number;
  /** Com'è andato l'ultimo anello; `fast`: ci si è passati sopra di slancio, `late`: non ci si era arrivati. */
  last: { ring: number; why: 'hit' | 'fast' | 'late' } | null;
  over: boolean;
}

export function createFlight(index: number): Flight {
  const level = LEVELS[index] ?? LEVELS[0]!;
  return {
    level,
    rings: ringsOf(index),
    t: 0,
    s: 0,
    z: 0,
    y: 1.8,
    vz: 0,
    vy: 0,
    next: 0,
    hits: 0,
    misses: 0,
    streak: 0,
    best: 0,
    last: null,
    over: false,
  };
}

const clamp = (v: number, [min, max]: readonly [number, number]) => Math.max(min, Math.min(max, v));
const TICK = 1 / 120;
const DAMPING = 0.65;
/** La prontezza del drone: più ritardo, più lento. */
export const pull = ({ delay }: Level): number => 1.5 / delay;

/** Avanza di `dt` secondi verso il punto indicato. `pace` è il passo lungo la gabbia: 1 normale, 0 fermo. */
export function fly(flight: Flight, aim: { z: number; y: number }, dt: number, pace = 1): void {
  const w = pull(flight.level);
  const az = clamp(aim.z, AIM.z);
  const ay = clamp(aim.y, AIM.y);
  for (let left = dt; left > 1e-6 && !flight.over; left -= TICK) {
    const step = Math.min(TICK, left);
    flight.t += step;
    const wind = windAt(flight.level, flight.t);
    flight.vz += (w * w * (az - flight.z) - 2 * DAMPING * w * flight.vz + wind) * step;
    flight.vy += (w * w * (ay - flight.y) - 2 * DAMPING * w * flight.vy) * step;
    flight.z += flight.vz * step;
    flight.y += flight.vy * step;
    if (flight.z !== clamp(flight.z, NET.z)) {
      flight.z = clamp(flight.z, NET.z);
      flight.vz *= -0.4;
    }
    if (flight.y !== clamp(flight.y, NET.y)) {
      flight.y = clamp(flight.y, NET.y);
      flight.vy *= -0.4;
    }
    if (!pace) continue;
    flight.s += SPEED * pace * step;
    const ring = flight.rings[flight.next];
    if (ring && flight.s >= ring.at) judge(flight, ring);
  }
}

function judge(flight: Flight, ring: Ring): void {
  const dz = ring.z - flight.z;
  const dy = heightAt(ring, flight.t) - flight.y;
  const inside = Math.hypot(dz, dy) <= flight.level.width / 2 - BODY;
  const away = flight.vz * dz + flight.vy * dy < 0;
  const why = inside ? 'hit' : away && Math.hypot(flight.vz, flight.vy) > 0.3 ? 'fast' : 'late';
  flight.last = { ring: flight.next, why };
  if (inside) {
    flight.hits++;
    flight.streak++;
    flight.best = Math.max(flight.best, flight.streak);
  } else {
    flight.misses++;
    flight.streak = 0;
  }
  flight.next++;
  flight.over = flight.misses > ALLOWED || flight.next >= flight.rings.length;
}

export const won = ({ next, rings, misses }: Flight): boolean => next >= rings.length && misses <= ALLOWED;

/** Secondi che mancano al prossimo anello, andando sempre avanti. */
export const until = ({ s, rings, next }: Flight): number =>
  Math.max(0, ((rings[next]?.at ?? s) - s) / SPEED);
