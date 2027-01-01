// Le regole di «Salta la canalina»: BYTE corre da solo, si salta (di più se si tiene premuto) e i tratti
// senza griglia vanno scavalcati. Nessuna scena qui: così i livelli si provano da soli.

import { seeded } from '../shell/random';

export interface DrainLevel {
  /** Metri al secondo e durata del percorso senza inciampi. */
  speed: number;
  seconds: number;
  widths: readonly [number, number];
  /** Metri liberi, almeno, fra un vuoto e il successivo. */
  spacing: number;
  stumbles: number;
  /** Foglie che nascondono il bordo. */
  leaves?: boolean;
  retry?: boolean;
}

export const LEVELS: readonly DrainLevel[] = [
  // Il primo livello non si perde: chi inciampa riprova lo stesso vuoto.
  { speed: 3.8, seconds: 24, widths: [0.5, 0.5], spacing: 5.2, stumbles: 2, retry: true },
  { speed: 4.8, seconds: 28, widths: [0.5, 0.9], spacing: 5.2, stumbles: 2 },
  { speed: 5.4, seconds: 32, widths: [0.5, 1.4], spacing: 5, stumbles: 2 },
  { speed: 6, seconds: 36, widths: [0.5, 1.4], spacing: 5, stumbles: 2, leaves: true },
  { speed: 6.6, seconds: 40, widths: [0.9, 1.8], spacing: 5.2, stumbles: 1 },
  { speed: 7.2, seconds: 46, widths: [0.9, 2.2], spacing: 5.6, stumbles: 1 },
];

/** Secondi in aria: con un colpo solo, e tenendo premuto. */
export const SHORT = 0.62;
export const LONG = 0.82;
const LIFT = 3;
const FALL = (2 * LIFT) / SHORT;
const GLIDE = (2 * LIFT) / LONG;
/** Secondi di rincorsa quando si riprova un vuoto. */
const RUN_UP = 1.2;
/** Appena atterrato BYTE si raccoglie un attimo: saltare a raffica non paga. */
const RECOVER = 0.2;
/** Una pressione appena prima di poter saltare vale lo stesso. */
const BUFFER = 0.08;
/** I bordi perdonano: si inciampa solo se si tocca il vuoto per davvero. */
const GRACE = 0.1;
/** Quanto rallenta dopo un inciampo, e per quanto. */
const SLOW = 0.5;
const SLOW_FOR = 1;
/** «Senza fretta»: la stessa strada, più piano. */
const CALM = 0.6;
const STEP = 1 / 120;

/** Lunghezza e capo ovest della canalina vera: BYTE la percorre avanti e indietro. */
export const LEG = 25;
export const WEST = -8.5;
/** Secondi in fondo alla canalina: BYTE frena con una scivolata e si volta, senza ostacoli. */
export const TURN = 1.1;

/** Dove si trova sulla canalina chi ha corso `s` metri, e in che verso va. */
export function alongDrain(s: number): { x: number; way: 1 | -1; leg: number } {
  const leg = Math.floor(s / LEG);
  const way = leg % 2 ? -1 : 1;
  const local = s - leg * LEG;
  return { x: way > 0 ? WEST + local : WEST + LEG - local, way, leg };
}

export interface Gap {
  start: number;
  width: number;
  leaves: boolean;
}

export interface Course {
  speed: number;
  length: number;
  stumbles: number;
  /** Chi inciampa torna poco prima del vuoto, invece di avvicinarsi al seduto. */
  retry: boolean;
  gaps: readonly Gap[];
}

export function course(level: number, calm: boolean, seed: number): Course {
  const rules = LEVELS[level]!;
  const random = seeded(seed);
  const length = rules.speed * rules.seconds;
  const gaps: Gap[] = [];
  let at = rules.speed * 3;
  // Dopo la curva serve il tempo di vedere il vuoto; prima, quello di atterrare.
  const notice = rules.speed * 0.9;
  const landing = rules.speed * 0.4;
  while (at < length - rules.speed * 1.5) {
    const width = rules.widths[0] + random() * (rules.widths[1] - rules.widths[0]);
    const leg = Math.floor(at / LEG);
    const local = at - leg * LEG;
    if (local + width > LEG - landing) {
      at = (leg + 1) * LEG + notice;
      continue;
    }
    if (leg > 0 && local < notice - 1e-6) {
      at = leg * LEG + notice;
      continue;
    }
    gaps.push({ start: at, width, leaves: rules.leaves === true && random() < 0.6 });
    at += width + rules.spacing + random() * 3;
  }
  return {
    speed: rules.speed * (calm ? CALM : 1),
    length,
    stumbles: rules.stumbles,
    retry: rules.retry === true,
    gaps,
  };
}

/** Dove conviene staccare: a metà salto si è a metà del vuoto. */
export const takeoffFor = (gap: Gap, speed: number): number =>
  gap.start + gap.width / 2 - (speed * SHORT) / 2;

export interface RunState {
  distance: number;
  height: number;
  rise: number;
  air: boolean;
  held: boolean;
  /** Secondi prima di poter saltare di nuovo. */
  wait: number;
  queued: number;
  slow: number;
  /** Il primo vuoto non ancora passato. */
  next: number;
  /** L'ultimo vuoto in cui si è inciampato. */
  tripped: number;
  jumps: number;
  stumbles: number;
  clean: number;
  best: number;
  sitting: boolean;
  arrived: boolean;
  /** La vasca in corso, contando da zero, e i secondi che restano per voltarsi. */
  leg: number;
  turn: number;
}

/** `from`: metri da cui si riparte (metà percorso, se ci si era arrivati). */
export function startRun(run: Course, from = 0): RunState {
  const ahead = from > 0 ? from + run.speed * 1.5 : 0;
  const next = run.gaps.findIndex((gap) => gap.start >= ahead);
  return {
    distance: from,
    height: 0,
    rise: 0,
    air: false,
    held: false,
    wait: 0,
    queued: 0,
    slow: 0,
    next: next < 0 ? run.gaps.length : next,
    tripped: -1,
    jumps: 0,
    stumbles: 0,
    clean: 0,
    best: 0,
    sitting: false,
    arrived: false,
    leg: Math.floor(from / LEG),
    turn: 0,
  };
}

function leap(state: RunState): void {
  state.air = true;
  state.rise = LIFT;
  state.queued = 0;
  state.jumps += 1;
}

/** Vero se BYTE stacca subito. */
export function press(state: RunState): boolean {
  if (state.sitting || state.arrived) return false;
  state.held = true;
  if (state.turn > 0) return false;
  if (!state.air && state.wait <= 0) {
    leap(state);
    return true;
  }
  state.queued = BUFFER;
  return false;
}

export function release(state: RunState): void {
  state.held = false;
}

export type RunEvent = 'jump' | 'stumble' | 'sit' | 'arrive' | null;

/** Il salto in corso: sale, plana se si tiene premuto, ricade. */
function fly(state: RunState, delta: number): void {
  state.rise -= (state.held ? GLIDE : FALL) * delta;
  state.height += state.rise * delta;
  if (state.height > 0) return;
  state.height = 0;
  state.air = false;
  state.wait = RECOVER;
}

function step(run: Course, state: RunState, delta: number): RunEvent {
  let event: RunEvent = null;
  if (state.turn > 0) {
    state.turn = Math.max(0, state.turn - delta);
    if (state.air) fly(state, delta);
    else state.wait -= delta;
    return null;
  }
  const moved = run.speed * (state.slow > 0 ? SLOW : 1) * delta;
  state.distance += moved;
  state.slow = Math.max(0, state.slow - delta);
  state.clean += moved;
  state.best = Math.max(state.best, state.clean);

  const end = (state.leg + 1) * LEG;
  if (state.distance >= end && end < run.length) {
    state.distance = end;
    state.leg += 1;
    state.turn = TURN;
    state.queued = 0;
  }

  if (state.air) fly(state, delta);
  else {
    state.wait -= delta;
    if (state.wait <= 0 && state.queued > 0) {
      leap(state);
      event = 'jump';
    }
  }
  // La prenotazione dura un attimo: vale solo per chi preme appena prima.
  state.queued = Math.max(0, state.queued - delta);

  let gap = run.gaps[state.next];
  while (gap && gap.start + gap.width - GRACE <= state.distance) gap = run.gaps[++state.next];
  if (gap && !state.air && state.tripped !== state.next && state.distance > gap.start + GRACE) {
    state.stumbles += 1;
    state.clean = 0;
    state.queued = 0;
    if (run.retry) {
      // Si torna indietro quanto basta per rivederlo arrivare, senza passare la curva.
      state.distance = Math.max(state.leg * LEG, gap.start - run.speed * RUN_UP);
      return 'stumble';
    }
    state.tripped = state.next;
    state.slow = SLOW_FOR;
    if (state.stumbles > run.stumbles) {
      state.sitting = true;
      return 'sit';
    }
    return 'stumble';
  }
  if (state.distance >= run.length) {
    state.arrived = true;
    return 'arrive';
  }
  return event;
}

export function tickRun(run: Course, state: RunState, delta: number): RunEvent {
  let event: RunEvent = null;
  for (let left = delta; left > 0 && !state.sitting && !state.arrived; left -= STEP)
    event = step(run, state, Math.min(STEP, left)) ?? event;
  return event;
}
