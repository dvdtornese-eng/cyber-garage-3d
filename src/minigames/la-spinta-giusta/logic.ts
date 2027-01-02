// Un volano con il suo peso e un pedale: si spinge solo verso il basso. Prima dondola, poi passa in cima e gira.
// Angoli in radianti dal punto più basso, tempi in secondi, velocità in giri al secondo.

import { seeded } from '../shell/random';

export interface Rules {
  friction: number;
  /** La lancetta da raggiungere: quanto andrebbe veloce la ruota con il peso in basso. */
  goal: number;
  /** Per quanti secondi restarci. */
  hold: number;
  /** Secondi a disposizione; null = quanti se ne vogliono. */
  limit: number | null;
  /** Quante volte la cinghia dà uno strattone. */
  tugs: number;
  /** Oltre qui scatta il freno. */
  red: number | null;
}

/** Con questa lancetta il peso arriva in cima. */
export const OVER = 1.083;

export const LEVELS: readonly Rules[] = [
  { friction: 0.05, goal: 0.9, hold: 0, limit: null, tugs: 0, red: null },
  { friction: 0.05, goal: 1.1, hold: 0, limit: 60, tugs: 0, red: null },
  { friction: 0.1, goal: 1.35, hold: 0, limit: 50, tugs: 0, red: null },
  { friction: 0.12, goal: 1.25, hold: 3, limit: 50, tugs: 0, red: null },
  { friction: 0.12, goal: 1.25, hold: 6, limit: 55, tugs: 3, red: null },
  { friction: 0.12, goal: 1.25, hold: 10, limit: 60, tugs: 3, red: 1.8 },
];

export const STEP = 1 / 120;
/** Quanto richiama in basso il peso, e quanto spinge il pedale. */
const SWAY = 3.4;
const FORCE = 4.8;
/** Dopo il freno il pedale resta sollevato per questi secondi. */
export const REST = 0.7;
/** Prima dello strattone la lampada trema per questi secondi. */
export const WARNING = 1.2;

export interface Wheel {
  angle: number;
  spin: number;
  time: number;
  /** Secondi passati nel verde. */
  held: number;
  turns: number;
  /** Secondi di pedale premuto nel verso giusto e in quello sbagliato. */
  helped: number;
  hindered: number;
  tugs: number[];
  rest: number;
}

export function wheelAt(rules: Rules, seed: number): Wheel {
  const random = seeded(seed);
  // Uno strattone per ogni terzo del tempo utile, mai appena partiti.
  const tugs = Array.from({ length: rules.tugs }, (_, i) => 12 + i * 9 + random() * 6);
  return {
    angle: 0.25,
    spin: 0,
    time: 0,
    held: 0,
    turns: 0,
    helped: 0,
    hindered: 0,
    tugs,
    rest: 0,
  };
}

/** Il pedale sta scendendo: è il momento di premere. */
export const descending = (wheel: Wheel): boolean => Math.cos(wheel.angle) * wheel.spin < 0;

/** La lancetta: sale a ogni spinta giusta e scende a ogni spinta sbagliata, anche se la ruota dondola. */
export const needle = (wheel: Wheel): number =>
  Math.sqrt(wheel.spin ** 2 + 2 * SWAY ** 2 * (1 - Math.cos(wheel.angle))) / (2 * Math.PI);

/** Fra quanto arriva lo strattone, se è vicino. */
export const tugNear = (wheel: Wheel): boolean =>
  wheel.tugs.length > 0 && wheel.tugs[0]! - wheel.time < WARNING;

export type Event = 'none' | 'turn' | 'tug' | 'brake' | 'won' | 'late';

export function step(wheel: Wheel, rules: Rules, pressed: boolean, calm = false): Event {
  wheel.time += STEP;
  wheel.rest = Math.max(0, wheel.rest - STEP);
  const pushing = pressed && wheel.rest === 0;
  if (pushing) {
    if (descending(wheel)) wheel.helped += STEP;
    else wheel.hindered += STEP;
  }
  const turn =
    -(SWAY ** 2) * Math.sin(wheel.angle) -
    rules.friction * wheel.spin -
    (pushing ? FORCE * Math.cos(wheel.angle) : 0);
  wheel.spin += turn * STEP;
  wheel.angle += wheel.spin * STEP;

  let event: Event = 'none';
  if (Math.abs(wheel.angle) > Math.PI) {
    wheel.angle -= Math.sign(wheel.angle) * 2 * Math.PI;
    wheel.turns++;
    event = 'turn';
  }
  if (wheel.tugs.length && wheel.time >= wheel.tugs[0]!) {
    wheel.tugs.shift();
    wheel.spin *= calm ? 0.85 : 0.7;
    event = 'tug';
  }
  const at = needle(wheel);
  if (rules.red !== null && at > rules.red) {
    // Il freno non fa perdere: toglie slancio e un poco di tempo.
    wheel.spin *= 0.6;
    wheel.rest = REST;
    event = 'brake';
  }
  if (at >= rules.goal) wheel.held += STEP;
  else wheel.held = Math.max(0, wheel.held - STEP);
  if (wheel.held > rules.hold) return 'won';
  if (rules.limit !== null && !calm && wheel.time >= rules.limit) return 'late';
  return event;
}
