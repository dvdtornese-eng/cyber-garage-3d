/**
 * La regia dei gesti: che cosa fa le mani chi sta fermo, lavora, parla o ascolta. Fra un gesto e l'altro c'è
 * sempre una pausa (o il lavoro, o il solo movimento di chi parla) e mai due volte di fila lo stesso.
 * Logica pura, con un caso suo per ciascuno: a parità di tempo succede sempre la stessa cosa.
 */
import type { GestureName } from '../../animation/gesture';

export type Mood = 'still' | 'work' | 'speak' | 'listen';

/** Quanto dura un giro di ogni gesto, in secondi. */
export const GESTURE_SECONDS: Record<GestureName, number> = {
  solder: 8,
  type: 6,
  assemble: 7,
  draw: 9,
  sketch: 8,
  tend: 6.5,
  press: 5,
  sip: 5.5,
  pilot: 11,
  scan: 8,
  count: 6,
  paint: 7,
  glasses: 3.6,
  ponder: 3.6,
  scarf: 3.6,
  adjust: 3.6,
  wipe: 3.6,
  hips: 3.6,
  measure: 3.6,
  moustache: 3.6,
  glance: 4,
  neck: 3.6,
  straighten: 3.6,
  watch: 3.6,
  feet: 3.6,
  perk: 3,
  open: 3.4,
  stress: 3.4,
  point: 3.2,
  shrug: 3,
  weigh: 3.6,
  nod: 2.4,
  tilt: 3,
  agree: 2.8,
  interest: 3,
  clap: 2.4,
  cheer: 2.4,
  thumbs: 2.4,
  surprise: 2,
};

/** La pausa fra un gesto e l'altro, in secondi: minima e massima. */
const CALM: Record<Exclude<Mood, 'work'>, readonly [number, number]> = {
  still: [2.5, 6],
  speak: [1.6, 3.2],
  listen: [0.7, 2.2],
};
/** Il tempo per lasciare un gesto prima di cominciarne un altro. */
const SWAP = 0.5;

export interface Repertoire {
  still: readonly GestureName[];
  work: readonly GestureName[];
  speak: readonly GestureName[];
  listen: readonly GestureName[];
}

/** Gesti di sola testa e schiena: vanno bene anche da seduti e sopra il lavoro. */
const HEAD_ONLY = ['glance', 'neck', 'straighten'] as const;
const IDLE = ['glance', 'neck', 'straighten', 'watch', 'feet'] as const;

export const SEATED: Repertoire = {
  still: [...HEAD_ONLY, 'feet'],
  work: HEAD_ONLY,
  speak: ['tilt', 'nod', 'glance', 'interest'],
  listen: ['nod', 'tilt', 'interest'],
};

export const MASCOT: Repertoire = {
  still: ['glance', 'perk', 'tilt'],
  work: ['glance', 'perk', 'tilt'],
  speak: ['perk', 'tilt', 'nod'],
  listen: ['nod', 'tilt', 'perk'],
};

/** Per una persona in piedi: il suo vizio, più quattro gesti che cambiano da una persona all'altra. */
export function repertoireFor(habit: GestureName, turn: number): Repertoire {
  return {
    still: [habit, ...[0, 1, 2, 3].map((i) => IDLE[(turn + i) % IDLE.length]!)],
    work: HEAD_ONLY,
    speak: ['open', 'stress', 'point', 'shrug', 'weigh'],
    listen: ['nod', 'tilt', 'agree', 'interest', 'ponder'],
  };
}

/** Ciò che si fa quando il giocatore riesce in qualcosa. */
export const JOY: readonly GestureName[] = ['clap', 'thumbs', 'cheer'];

export interface Mind {
  mood: Mood | null;
  /** Il gesto di adesso, null nelle pause. */
  gesture: GestureName | null;
  /** Quanto ne resta. */
  left: number;
  resting: boolean;
  /** L'ultimo gesto visto e l'ultimo scelto a caso: non si ripetono subito. */
  last: GestureName | null;
  picked: GestureName | null;
  seed: number;
}

export function newMind(name: string): Mind {
  let seed = 7;
  for (const letter of name) seed = (seed * 31 + letter.charCodeAt(0)) % 2147483646;
  return { mood: null, gesture: null, left: 0, resting: true, last: null, picked: null, seed: seed + 1 };
}

/** Un numero fra 0 e 1, sempre la stessa serie per la stessa persona. */
export function chance(mind: Mind): number {
  mind.seed = (mind.seed * 48271) % 2147483647;
  return mind.seed / 2147483647;
}

/** Uno dei gesti possibili, diverso da quello appena visto. */
export function pick(mind: Mind, options: readonly GestureName[]): GestureName | null {
  let count = 0;
  for (const name of options) if (name !== mind.last && name !== mind.picked) count++;
  if (count === 0) return null;
  let at = Math.floor(chance(mind) * count);
  for (const name of options)
    if (name !== mind.last && name !== mind.picked && at-- === 0) {
      mind.picked = mind.last = name;
      return name;
    }
  return null;
}

function rest(mind: Mind, mood: Mood, base: GestureName | null): void {
  mind.resting = true;
  if (mood === 'work') {
    mind.left = base ? GESTURE_SECONDS[base] + (mind.gesture ? SWAP : 0) : 0;
    mind.gesture = base;
    if (base) mind.last = base;
    return;
  }
  const [least, most] = CALM[mood];
  mind.gesture = null;
  mind.left = least + chance(mind) * (most - least);
}

function act(mind: Mind, options: readonly GestureName[]): void {
  const name = pick(mind, options);
  mind.resting = false;
  mind.left = name ? GESTURE_SECONDS[name] + (mind.gesture ? SWAP : 0) : 1;
  mind.gesture = name;
}

/**
 * Porta avanti la regia di `delta` secondi e dice quale gesto fare. `base`: il lavoro del posto in cui si
 * è, che si alterna ai gesti.
 */
export function conduct(
  mind: Mind,
  mood: Mood,
  delta: number,
  options: readonly GestureName[],
  base: GestureName | null = null,
): GestureName | null {
  if (mind.mood !== mood) {
    mind.mood = mood;
    mind.gesture = null;
    // Chi ha appena fatto proprio quel lavoro comincia con altro.
    if (mood === 'work' && base === mind.last) act(mind, options);
    else rest(mind, mood, base);
  }
  mind.left -= delta;
  if (mind.left <= 0) {
    if (mind.resting) act(mind, options);
    else rest(mind, mood, base);
  }
  return mind.gesture;
}
