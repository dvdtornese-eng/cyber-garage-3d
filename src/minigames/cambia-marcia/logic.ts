// Le regole di «Cambia marcia»: la bici va da sola e si sceglie la marcia prima di ogni salita e discesa.
// Sulla pendenza la catena non si sposta: chi preme lì prepara la marcia per dopo. Nessuna scena qui.

import { seeded } from '../shell/random';

export type Gear = 1 | 2 | 3;
/** Salita ripida, salita dolce, discesa. */
export type Kind = 'climb' | 'rise' | 'drop';
/** -1: vento contro; 1: vento alle spalle. */
export type Wind = -1 | 0 | 1;
export type Effort = 'good' | 'hard' | 'fast';

export interface GearLevel {
  /** Metri al secondo in piano. */
  speed: number;
  slopes: number;
  /** Marce sbagliate perdonate. */
  allowed: number;
  /** Salite dolci. */
  gentle?: boolean;
  /** Pendenze attaccate, senza piano in mezzo. */
  joined?: number;
  /** Pendenze coperte da un telo: le racconta il cartello. */
  hidden?: number;
  headwind?: number;
  tailwind?: number;
  /** La bici aspetta ai piedi della pendenza: non si perde. */
  retry?: boolean;
}

export const LEVELS: readonly GearLevel[] = [
  { speed: 1.6, slopes: 3, allowed: 0, retry: true },
  { speed: 1.8, slopes: 5, allowed: 1, gentle: true },
  { speed: 1.9, slopes: 6, allowed: 1, gentle: true, joined: 2 },
  { speed: 2, slopes: 6, allowed: 1, gentle: true, joined: 2, hidden: 3 },
  { speed: 2.1, slopes: 7, allowed: 1, gentle: true, joined: 2, headwind: 3 },
  { speed: 2.2, slopes: 8, allowed: 1, gentle: true, joined: 2, headwind: 2, tailwind: 3 },
];

/** Dove poggiano le ruote, rispetto ai pedali. */
export const FRONT = 0.62;
export const REAR = 0.45;
export const WHEEL = 0.34;
/** Raggi della corona e dei tre pignoni: la prima gira il pignone grande. */
export const RING = 0.125;
export const SPROCKET: Readonly<Record<Gear, number>> = { 1: 0.115, 2: 0.085, 3: 0.058 };

/** Lunghezza di una pendenza, del piano fra due, dell'avvio e dell'arrivo. */
export const SLOPE = 2.6;
const FLAT = 2.6;
const LEAD_IN = 3.6;
const TAIL = 3;
/** Un gradino di altezza; le salite ripide e le discese ne fanno due. */
const STEP_UP = 0.42;
const STEPS: Readonly<Record<Kind, number>> = { climb: 2, rise: 1, drop: -2 };
const TOP = 4;
const BASE: Readonly<Record<Kind, Gear>> = { climb: 1, rise: 2, drop: 3 };
const PACE: Readonly<Record<Kind, number>> = { climb: 0.8, rise: 0.9, drop: 1.3 };
/** Quanto va la bici con le gambe piantate, o che frullano a vuoto. */
const HARD = 0.42;
const FAST = 0.7;
/** «Senza fretta»: la stessa strada, più piano. */
const CALM = 0.65;
const TICK = 1 / 120;

export interface Slope {
  kind: Kind;
  start: number;
  length: number;
  /** Altezza all'inizio e alla fine. */
  from: number;
  to: number;
  wind: Wind;
  hidden: boolean;
}

export interface Ride {
  slopes: readonly Slope[];
  length: number;
  speed: number;
  allowed: number;
  retry: boolean;
}

/** La marcia che serve: il vento contro ne chiede una più leggera, quello alle spalle una più dura. */
export const needed = (slope: Pick<Slope, 'kind' | 'wind'>): Gear =>
  Math.min(3, Math.max(1, BASE[slope.kind] + slope.wind)) as Gear;

const pick = <T>(list: readonly T[], random: () => number): T => list[Math.floor(random() * list.length)]!;

function shuffled<T>(list: readonly T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Un giro di pendenze che resta fra terra e il punto più alto. */
function kindsFor(rules: GearLevel, random: () => number): Kind[] {
  const kinds: Kind[] = [];
  let height = 0;
  const all: readonly Kind[] = rules.gentle ? ['climb', 'rise', 'drop'] : ['climb', 'drop'];
  for (let i = 0; i < rules.slopes; i++) {
    const open = all.filter((kind) => height + STEPS[kind] >= 0 && height + STEPS[kind] <= TOP);
    // Due volte la stessa pendenza chiede la stessa marcia: si cambia quasi sempre.
    const other = open.filter((kind) => kind !== kinds[i - 1]);
    const kind = pick(other.length && random() < 0.85 ? other : open, random);
    kinds.push(kind);
    height += STEPS[kind];
  }
  return kinds;
}

interface Plan {
  kinds: Kind[];
  joined: Set<number>;
  hidden: Set<number>;
  winds: Wind[];
}

/** Vero se il giro mostra tutto ciò che il livello promette. */
function plan(rules: GearLevel, random: () => number): Plan | null {
  const kinds = kindsFor(rules, random);
  const indexes = kinds.map((_, i) => i);
  const drops = kinds.filter((kind) => kind === 'drop').length;
  if (!drops || (rules.gentle && !kinds.includes('rise'))) return null;

  const winds: Wind[] = kinds.map(() => 0);
  const blow = (wind: Wind, times: number) => {
    // Solo dove cambia la marcia che serve.
    const open = shuffled(indexes, random).filter(
      (i) => winds[i] === 0 && needed({ kind: kinds[i]!, wind }) !== BASE[kinds[i]!],
    );
    for (const i of open.slice(0, times)) winds[i] = wind;
    return open.length >= times;
  };
  if (!blow(-1, rules.headwind ?? 0) || !blow(1, rules.tailwind ?? 0)) return null;

  const joinable = shuffled(indexes.slice(1), random).filter((i) => kinds[i] !== kinds[i - 1]);
  const joined = new Set(joinable.slice(0, rules.joined ?? 0));
  if (joined.size < (rules.joined ?? 0)) return null;
  const covered = shuffled(indexes, random).filter((i) => !joined.has(i) && !joined.has(i + 1));
  const hidden = new Set(covered.slice(0, rules.hidden ?? 0));
  if (hidden.size < (rules.hidden ?? 0)) return null;
  return { kinds, joined, hidden, winds };
}

export function ride(level: number, calm: boolean, seed: number): Ride {
  const rules = LEVELS[level]!;
  const random = seeded(seed);
  // Il primo livello è sempre su, giù, su.
  let chosen: Plan | null = rules.retry
    ? { kinds: ['climb', 'drop', 'climb'], joined: new Set(), hidden: new Set(), winds: [0, 0, 0] }
    : null;
  while (!chosen) chosen = plan(rules, random);

  const slopes: Slope[] = [];
  let at = LEAD_IN;
  let height = 0;
  for (const [i, kind] of chosen.kinds.entries()) {
    if (i && !chosen.joined.has(i)) at += FLAT;
    const to = height + STEPS[kind];
    slopes.push({
      kind,
      start: at,
      length: SLOPE,
      from: height * STEP_UP,
      to: to * STEP_UP,
      wind: chosen.winds[i]!,
      hidden: chosen.hidden.has(i),
    });
    height = to;
    at += SLOPE;
  }
  return {
    slopes,
    length: at + TAIL,
    speed: rules.speed * (calm ? CALM : 1),
    allowed: rules.allowed,
    retry: rules.retry === true,
  };
}

/** L'altezza del percorso a `x` metri dalla partenza. */
export function heightAt(run: Ride, x: number): number {
  let height = 0;
  for (const slope of run.slopes) {
    if (x <= slope.start) break;
    const along = Math.min(1, (x - slope.start) / slope.length);
    height = slope.from + (slope.to - slope.from) * along;
  }
  return height;
}

export interface GearState {
  distance: number;
  speed: number;
  gear: Gear;
  /** La marcia scelta mentre la catena è sotto sforzo: entra a pendenza finita. */
  queued: Gear | null;
  /** La pendenza che si sta facendo (-1: piano) e la prossima. */
  on: number;
  next: number;
  effort: Effort;
  /** Angolo dei pedali e quanto girano, radianti al secondo. */
  crank: number;
  cadence: number;
  mistakes: number;
  right: number;
  /** Primo livello: ferma ai piedi della pendenza, aspetta la marcia giusta. */
  waiting: boolean;
  arrived: boolean;
  lost: boolean;
  time: number;
}

export function startRide(run: Ride): GearState {
  return {
    distance: 0,
    speed: run.speed,
    gear: 2,
    queued: null,
    on: -1,
    next: 0,
    effort: 'good',
    crank: 0.6,
    cadence: 0,
    mistakes: 0,
    right: 0,
    waiting: false,
    arrived: false,
    lost: false,
    time: 0,
  };
}

/** `shift`: la catena si sposta subito; `queued`: si sposterà; null: non cambia niente. */
export function shift(state: GearState, gear: Gear): 'shift' | 'queued' | null {
  if (state.arrived || state.lost) return null;
  if (state.on >= 0) {
    const queued = gear === state.gear ? null : gear;
    if (queued === state.queued) return null;
    state.queued = queued;
    return 'queued';
  }
  if (gear === state.gear) return null;
  state.gear = gear;
  return 'shift';
}

export type RideEvent = 'good' | 'hard' | 'fast' | 'wait' | 'top' | 'arrive' | 'lost' | null;

/** Le ruote davanti arrivano alla pendenza: è il momento in cui la marcia conta. */
function enter(run: Ride, state: GearState, slope: Slope): RideEvent {
  const want = needed(slope);
  state.effort = state.gear === want ? 'good' : state.gear > want ? 'hard' : 'fast';
  if (state.effort !== 'good' && run.retry) {
    state.waiting = true;
    state.distance = slope.start - FRONT;
    return 'wait';
  }
  state.waiting = false;
  state.on = state.next;
  state.next += 1;
  if (state.effort === 'good') {
    state.right += 1;
    return 'good';
  }
  state.mistakes += 1;
  if (state.mistakes <= run.allowed) return state.effort;
  state.lost = true;
  return 'lost';
}

function pedal(run: Ride, state: GearState, delta: number): void {
  const slope = run.slopes[state.on];
  let pace = slope ? PACE[slope.kind] : 1;
  if (slope && state.effort !== 'good') pace = state.effort === 'hard' ? HARD : FAST;
  if (state.waiting || state.lost) pace = 0;
  const goal = run.speed * pace;
  state.speed += (goal - state.speed) * Math.min(1, delta * (state.waiting ? 12 : 4));
  // A ruote uguali, il pignone grande fa girare le gambe di più.
  let cadence = (state.speed / WHEEL) * (SPROCKET[state.gear] / RING);
  if (state.waiting) cadence = state.effort === 'fast' ? 11 : Math.max(0, Math.sin(state.time * 5)) * 0.8;
  else if (slope && state.effort === 'fast') cadence *= 2.6;
  // Piantate: uno strappo, poi fermo.
  else if (slope && state.effort === 'hard') cadence *= Math.max(0, Math.sin(state.time * 5)) * 0.8;
  if (state.lost) cadence = 0;
  state.cadence = cadence;
  state.crank += cadence * delta;
}

function step(run: Ride, state: GearState, delta: number): RideEvent {
  let event: RideEvent = null;
  state.time += delta;
  pedal(run, state, delta);
  if (state.lost) {
    // Ci si ferma in poco spazio.
    state.distance += state.speed * delta;
    return null;
  }
  const slope = run.slopes[state.on];
  if (slope && state.distance + FRONT >= slope.start + slope.length) {
    state.on = -1;
    state.effort = 'good';
    if (state.queued) state.gear = state.queued;
    state.queued = null;
    event = 'top';
  }
  const ahead = run.slopes[state.next];
  if (state.on < 0 && ahead && state.distance + FRONT >= ahead.start) {
    const was = state.waiting;
    const judged = enter(run, state, ahead);
    // Chi aspetta sente la richiesta una volta sola.
    if (!(was && judged === 'wait')) event = judged;
  }
  if (!state.waiting) state.distance += state.speed * delta;
  if (state.distance >= run.length - TAIL / 2) {
    state.arrived = true;
    return 'arrive';
  }
  return event;
}

export function tickRide(run: Ride, state: GearState, delta: number): RideEvent {
  let event: RideEvent = null;
  for (let left = delta; left > 1e-9 && !state.arrived; left -= TICK)
    event = step(run, state, Math.min(TICK, left)) ?? event;
  return event;
}
