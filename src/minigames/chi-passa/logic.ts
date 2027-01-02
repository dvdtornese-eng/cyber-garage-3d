// Le regole di «Chi passa?»: si legge il cartellino, si confronta con l'elenco di oggi e si tira la leva.
// Nessuna scena qui. Chi passa dipende solo da ciò che è scritto (e da quante persone ci sono per un
// cartellino): chi è, cioè `who`, si estrae a sorte senza guardare l'esito.

import { seeded } from '../shell/random';

export interface Level {
  people: number;
  /** Quante cose si controllano, nell'ordine di `CHECKS`. */
  checks: number;
  /** Secondi a testa; 0 = senza limite. */
  patience: number;
  allowed: number;
  hurried: number;
  /** Quante volte si presentano in due con un cartellino solo. */
  pairs: number;
}

const level = (people: number, checks: number, patience: number, hurried = 0, pairs = 0): Level => ({
  people,
  checks,
  patience,
  allowed: patience ? 1 : Infinity,
  hurried,
  pairs,
});

export const LEVELS: readonly Level[] = [
  level(6, 1, 0),
  level(8, 2, 8),
  level(8, 3, 8),
  level(9, 4, 9),
  level(10, 4, 9, 3),
  level(12, 5, 9, 3, 2),
];

/** Chi ha fretta aspetta un terzo di meno. */
export const HURRY = 0.65;
export const CHECKS = ['name', 'day', 'hour', 'room', 'single'] as const;
export type Check = (typeof CHECKS)[number];
/** Le cose scritte che si confrontano a questo livello: elenco e cartellino le mostrano in quest'ordine. */
export const fields = (level: number): readonly Check[] =>
  CHECKS.slice(0, Math.min(LEVELS[level]!.checks, 4));
export const ROOMS = ['workshop', 'server', 'electronics', 'robotics', 'radio'] as const;
export type Room = (typeof ROOMS)[number];
/** Quante persone diverse possono presentarsi: gli otto del Garage e i loro ospiti. */
export const PEOPLE = 22;
const HOURS = [10, 11, 14, 15, 16, 17];
/** Righe minime dell'elenco: anche al primo livello si deve cercare. */
const ROWS = 6;

export interface Permit {
  who: number;
  from: number;
  to: number;
  room: Room;
}

export interface Arrival {
  /** Di chi è il nome sul cartellino (ed è chi lo porge). */
  who: number;
  /** Il giorno scritto sul cartellino, 0 = lunedì. */
  day: number;
  room: Room;
  hurried: boolean;
  /** Chi si infila insieme, o null. */
  companion: number | null;
}

export interface Turn {
  level: number;
  day: number;
  hour: number;
  list: Permit[];
  arrivals: Arrival[];
}

export function makeTurn(at: number, seed: number): Turn {
  const random = seeded(seed);
  const pick = (n: number) => Math.floor(random() * n);
  const shuffled = (n: number) => {
    const all = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = pick(i + 1);
      [all[i], all[j]] = [all[j]!, all[i]!];
    }
    return all;
  };
  const rules = LEVELS[at]!;
  const { people, hurried, pairs } = rules;
  const who = shuffled(PEOPLE);
  const order = shuffled(people);
  const fast = new Set(order.slice(0, hurried));
  const double = order.slice(hurried, hurried + pairs);
  // Metà va fermata, e chi è in due fa parte di quella metà.
  const stopped = new Set(
    shuffled(people)
      .filter((i) => !double.includes(i))
      .slice(0, Math.floor(people / 2) - pairs),
  );
  const day = 1 + pick(5);
  const hour = HOURS[pick(HOURS.length)]!;
  const open = (id: number): Permit => ({
    who: id,
    from: hour - 1 - pick(2),
    to: hour + 1 + pick(3),
    room: ROOMS[pick(ROOMS.length)]!,
  });
  const list: Permit[] = [];
  const arrivals = Array.from({ length: people }, (_, i): Arrival => {
    const wrong = stopped.has(i) ? CHECKS[pick(Math.min(rules.checks, 4))]! : null;
    const permit = open(who[i]!);
    if (wrong === 'hour') {
      // Fascia già finita, oppure non ancora cominciata: mai sul filo dell'ora.
      const long = 2 + pick(3);
      permit.from = random() < 0.5 ? hour - 1 - pick(2) - long : hour + 1 + pick(2);
      permit.to = permit.from + long;
    }
    if (wrong !== 'name') list.push(permit);
    const other = ROOMS[(ROOMS.indexOf(permit.room) + 1 + pick(ROOMS.length - 1)) % ROOMS.length]!;
    const second = double.indexOf(i);
    return {
      who: permit.who,
      day: wrong === 'day' ? day - 1 : day,
      room: wrong === 'room' ? other : permit.room,
      hurried: fast.has(i),
      companion: second < 0 ? null : who[people + second]!,
    };
  });
  // Gli altri nomi dell'elenco sono di chi oggi non si è ancora visto.
  for (let i = people + pairs; list.length < ROWS; i++) list.push(open(who[i]!));
  return { level: at, day, hour, list, arrivals };
}

/** La prima cosa che non va, guardando solo ciò che a questo livello si controlla; null: passa. */
export function fault(turn: Turn, arrival: Arrival): Check | null {
  const { checks } = LEVELS[turn.level]!;
  if (checks >= 5 && arrival.companion !== null) return 'single';
  const permit = turn.list.find((row) => row.who === arrival.who);
  if (!permit) return 'name';
  if (checks >= 2 && arrival.day !== turn.day) return 'day';
  if (checks >= 3 && (turn.hour < permit.from || turn.hour >= permit.to)) return 'hour';
  if (checks >= 4 && arrival.room !== permit.room) return 'room';
  return null;
}

export interface Run {
  turn: Turn;
  /** Quante persone si sono già decise. */
  at: number;
  errors: number;
  streak: number;
  /** Persone giuste di fila: è il record. */
  best: number;
  entered: number;
  waiting: number;
  /** Entrati senza permesso. */
  leaked: number;
}

export const startRun = (turn: Turn): Run => ({
  turn,
  at: 0,
  errors: 0,
  streak: 0,
  best: 0,
  entered: 0,
  waiting: 0,
  leaked: 0,
});

/** `open`: leva a destra o a sinistra; null: il tempo è scaduto, e la persona resta in attesa. */
export function decide(run: Run, open: boolean | null): { right: boolean; fault: Check | null } {
  const wrong = fault(run.turn, run.turn.arrivals[run.at]!);
  const right = open !== null && open === (wrong === null);
  run.at += 1;
  run.errors += right ? 0 : 1;
  run.streak = right ? run.streak + 1 : 0;
  run.best = Math.max(run.best, run.streak);
  run.entered += open ? 1 : 0;
  run.waiting += open ? 0 : 1;
  run.leaked += open && wrong ? 1 : 0;
  return { right, fault: wrong };
}

export function state(run: Run): 'on' | 'won' | 'lost' {
  if (run.errors > LEVELS[run.turn.level]!.allowed) return 'lost';
  return run.at >= run.turn.arrivals.length ? 'won' : 'on';
}
