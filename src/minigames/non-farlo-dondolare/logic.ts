// Un peso appeso a un carrello: il carrello si ferma dove vuoi, il peso continua. Tutto in metri e secondi.

export interface Rules {
  cable: number;
  /** Da una cassa all'altra. */
  distance: number;
  /** Di quanto il peso può stare fuori dal centro della cassa. */
  margin: number;
  /** Oscillazione massima per posare, in gradi. */
  still: number;
  /** C'è un passaggio stretto a metà strada. */
  gate: boolean;
}

export const LEVELS: readonly Rules[] = [
  { cable: 0.9, distance: 2.4, margin: 0.22, still: 7, gate: false },
  { cable: 1.2, distance: 3.0, margin: 0.18, still: 6, gate: false },
  { cable: 1.2, distance: 3.0, margin: 0.16, still: 6, gate: true },
  { cable: 1.6, distance: 3.4, margin: 0.16, still: 5, gate: false },
  { cable: 1.6, distance: 3.4, margin: 0.14, still: 5, gate: true },
  { cable: 2.0, distance: 3.8, margin: 0.12, still: 5, gate: true },
];

export const CRATES = 3;
export const STEP = 1 / 120;
export const GATE_LIMIT = 14;
/** Secondi da restare fermi sopra la cassa. */
export const HOLD = 0.8;
/** Oltre non va: il cavo si ferma, così il peso resta in vista e non fa il giro sopra il binario. */
export const MAX_SWING = Math.PI / 3;
/** Dopo un urto il carrello resta fermo almeno per questi secondi. */
export const REST = 0.6;
export const CART = { speed: 1.5, accel: 5 };
const GRAVITY = 9.81;
/** Quanto si calma da solo; senza fretta, tre volte tanto. */
const DAMPING = 0.25;
const degrees = (radians: number) => (radians * 180) / Math.PI;

export interface Rig {
  /** Carrello: posizione e velocità. */
  x: number;
  v: number;
  /** Peso: angolo dalla verticale e velocità angolare. */
  angle: number;
  spin: number;
  /** Casse già posate. */
  crate: number;
  /** Secondi passati fermi sopra la cassa. */
  held: number;
  bumps: number;
  /** Ha urtato: aspetta un comando nuovo (`resume`). */
  stopped: boolean;
  /** Secondi di fermo che restano dopo un urto. */
  rest: number;
}

/** Le casse stanno a turno ai due capi: si parte da sinistra. */
export const target = (rules: Rules, crate: number) => ((crate % 2 ? -1 : 1) * rules.distance) / 2;

export const rigAt = (rules: Rules): Rig => ({
  x: -rules.distance / 2,
  v: 0,
  angle: 0,
  spin: 0,
  crate: 0,
  held: 0,
  bumps: 0,
  stopped: false,
  rest: 0,
});

/** Un comando nuovo dopo un urto: il mouse che si muove o un tasto ripremuto. */
export const resume = (rig: Rig): void => {
  rig.stopped = false;
};

/** Fin dove arriva il carrello, di qua e di là. */
export const travel = (rules: Rules) => rules.distance / 2 + 0.35;

export const weightX = (rig: Rig, rules: Rules) => rig.x + rules.cable * Math.sin(rig.angle);

/** Quanto arriva lontano l'oscillazione, in gradi: conta anche la velocità, non solo dove si trova ora. */
export const swing = (rig: Rig, rules: Rules) =>
  degrees(Math.hypot(rig.angle, rig.spin * Math.sqrt(rules.cable / GRAVITY)));

/** Fermo abbastanza da posare, ancora un po' in giro, o tanto da urtare il passaggio. */
export type Steady = 'still' | 'near' | 'far';
export const steadiness = (rules: Rules, size: number): Steady =>
  size < rules.still ? 'still' : rules.gate && size > GATE_LIMIT ? 'far' : 'near';

/** Dove si vuole il carrello (`to`, col mouse) o in che verso spingerlo (`push`, con le frecce). */
export type Drive = { to: number } | { push: -1 | 0 | 1 };

export type Event = { kind: 'none' } | { kind: 'posed' } | { kind: 'bumped'; swing: number };

export function step(rig: Rig, rules: Rules, drive: Drive, calm = false): Event {
  // Il carrello accelera e frena con i suoi limiti: arriva senza scavalcare il punto chiesto.
  let wanted: number;
  rig.rest = Math.max(0, rig.rest - STEP);
  if (rig.stopped || rig.rest > 0) wanted = 0;
  else if ('push' in drive) wanted = drive.push * CART.speed;
  else {
    const away = drive.to - rig.x;
    wanted = Math.sign(away) * Math.min(CART.speed, Math.sqrt(2 * CART.accel * Math.abs(away)) * 0.8);
  }
  const accel = Math.max(-CART.accel, Math.min(CART.accel, (wanted - rig.v) / STEP));
  const limit = travel(rules);
  const before = weightX(rig, rules);
  rig.v += accel * STEP;
  let pushed = accel;
  rig.x += rig.v * STEP;
  if (Math.abs(rig.x) > limit) {
    // Il fine corsa ferma di colpo, e il peso lo sente.
    rig.x = Math.sign(rig.x) * limit;
    pushed = -rig.v / STEP;
    rig.v = 0;
  }
  const turn =
    -(GRAVITY * Math.sin(rig.angle) + pushed * Math.cos(rig.angle)) / rules.cable -
    DAMPING * (calm ? 3 : 1) * rig.spin;
  rig.spin += turn * STEP;
  rig.angle += rig.spin * STEP;
  if (Math.abs(rig.angle) > MAX_SWING) {
    rig.angle = Math.sign(rig.angle) * MAX_SWING;
    rig.spin = 0;
  }

  if (rules.gate && Math.sign(before) !== Math.sign(weightX(rig, rules))) {
    const size = swing(rig, rules);
    if (size > GATE_LIMIT) {
      // Torna indietro dal lato da cui veniva, e perde slancio. Niente si rompe.
      const side = Math.sign(before) || -1;
      rig.angle *= 0.3;
      rig.spin *= -0.2;
      // Il poco che resta non basta a urtare di nuovo da fermo: l'urto si conta una volta sola.
      const left = swing(rig, rules);
      if (left > GATE_LIMIT / 2) {
        rig.angle *= GATE_LIMIT / 2 / left;
        rig.spin *= GATE_LIMIT / 2 / left;
      }
      rig.v = 0;
      rig.stopped = true;
      rig.rest = REST;
      rig.x = side * 0.12 - rules.cable * Math.sin(rig.angle);
      rig.bumps++;
      return { kind: 'bumped', swing: size };
    }
  }

  const over = Math.abs(weightX(rig, rules) - target(rules, rig.crate)) <= rules.margin;
  if (over && swing(rig, rules) < rules.still && Math.abs(rig.v) < 0.12) rig.held += STEP;
  else rig.held = 0;
  if (rig.held < HOLD) return { kind: 'none' };
  rig.held = 0;
  rig.crate++;
  return { kind: 'posed' };
}
