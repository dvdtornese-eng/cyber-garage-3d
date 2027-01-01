/** Le regole di ciò che resta nel mondo: il lampeggio che dice una parola e la scia del robottino. */

import type { Vec3 } from '../../contracts';

/** «CIAO» in punti e linee. */
const WORD = ['-.-.', '..', '.-', '---'];
const UNIT = 0.25;

/** Acceso e spento, un tratto per volta: punto 1, linea 3, pausa 1, fra lettere 3, alla fine 8. */
const BEATS: readonly (readonly [lit: boolean, units: number])[] = WORD.flatMap((letter, i) =>
  [...letter].flatMap((mark, j): (readonly [boolean, number])[] => [
    [true, mark === '.' ? 1 : 3],
    [false, j < letter.length - 1 ? 1 : i < WORD.length - 1 ? 3 : 8],
  ]),
);
const LENGTH = BEATS.reduce((sum, [, units]) => sum + units, 0);

export function blinking(seconds: number): boolean {
  let at = (seconds / UNIT) % LENGTH;
  for (const [lit, units] of BEATS) {
    if (at < units) return lit;
    at -= units;
  }
  return false;
}

export const FOLLOW_SECONDS = 60;
/** Quanto sta dietro, in metri, e quanto può correre. */
const GAP = 1.1;
const SPEED = 2.6;
const MARK = 0.25;

export interface Trail {
  readonly active: boolean;
  start(): void;
  /** Dove sta adesso il robottino, o null se è in carica. */
  step(delta: number, player: Vec3): { x: number; z: number; heading: number } | null;
}

/**
 * Segue le orme di chi cammina, così non attraversa muri né arredi. Finito il tempo, torna alla sua
 * piazzola rifacendo la stessa strada al contrario.
 */
export function createTrail(dock: Vec3, seconds: number): Trail {
  /** La strada fatta, dalla piazzola in poi. */
  let path: [number, number][] = [];
  /** Dove si è e verso quale punto della strada si va. */
  let x = dock[0];
  let z = dock[2];
  let heading = Math.PI;
  let next = 0;
  let left = 0;
  let active = false;

  const head = (tx: number, tz: number, reach: number): number => {
    const dx = tx - x;
    const dz = tz - z;
    const distance = Math.hypot(dx, dz);
    if (distance < 1e-4) return reach;
    heading = Math.atan2(dx, dz);
    const done = Math.min(reach, distance);
    x += (dx / distance) * done;
    z += (dz / distance) * done;
    return reach - done;
  };

  return {
    get active() {
      return active;
    },
    start() {
      active = true;
      left = seconds;
      path = [[dock[0], dock[2]]];
      x = dock[0];
      z = dock[2];
      next = 0;
    },
    step(delta, player) {
      if (!active) return null;
      left -= delta;
      let reach = SPEED * delta;
      if (left > 0) {
        const [px, pz] = path.at(-1)!;
        if (Math.hypot(player[0] - px, player[2] - pz) >= MARK) path.push([player[0], player[2]]);
        while (reach > 0 && next < path.length && Math.hypot(player[0] - x, player[2] - z) > GAP) {
          const [tx, tz] = path[next]!;
          reach = head(tx, tz, reach);
          if (Math.hypot(tx - x, tz - z) < 1e-3) next++;
        }
      } else {
        // Al ritorno si parte dall'ultimo punto raggiunto.
        let back = Math.min(next, path.length) - 1;
        while (reach > 0 && back >= 0) {
          const [tx, tz] = path[back]!;
          reach = head(tx, tz, reach);
          if (Math.hypot(tx - x, tz - z) < 1e-3) back--;
          else break;
        }
        next = back + 1;
        if (back < 0) active = false;
      }
      return active ? { x, z, heading } : null;
    },
  };
}
