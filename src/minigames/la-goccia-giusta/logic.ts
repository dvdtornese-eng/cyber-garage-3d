// La goccia giusta, le sole regole: si tiene premuto e scendono le gocce, si lascia e smettono; l'acqua del
// vaso va tenuta fra le due tacche mentre la terra beve. La pianta regge un po' fuori dalle tacche, poi crolla.
// L'acqua è una frazione del tubo di vetro (0 fondo, 1 bocca).

export interface Rules {
  /** Sorsi da bere per vincere. */
  readonly need: number;
  /** Quanta acqua beve la terra, in tubi al secondo. */
  readonly drink: number;
  /** Quanta acqua porta il braccio, in tubi al secondo. */
  readonly flow: number;
  readonly pots: 1 | 2;
  /** Gocce che cadono ancora dopo aver lasciato. */
  readonly tail: number;
  /** Di quanto salgono e scendono le due tacche. */
  readonly drift: number;
  /** Più si tiene premuto, più l'acqua scende forte. */
  readonly ramp: boolean;
  /** La pianta non crolla mai: il primo livello non si perde. */
  readonly safe: boolean;
}

const base = { pots: 1, tail: 0, drift: 0, ramp: false, safe: false } as const;
const level1: Rules = { ...base, need: 6, drink: 0.07, flow: 0.24, safe: true };
/** Dal secondo: il sole, la terra beve di più. */
const level2: Rules = { ...level1, safe: false, need: 10, drink: 0.12, flow: 0.3 };
/** Dal terzo: le gocce in ritardo. */
const level3: Rules = { ...level2, need: 12, tail: 3 };
/** Dal quarto: le tacche si muovono. */
const level4: Rules = { ...level3, need: 14, drift: 0.11 };
/** Dal quinto: due vasi. La terra di due vasi piccoli beve meno ciascuno. */
const level5: Rules = { ...level4, pots: 2, need: 20, drink: 0.045, flow: 0.3, drift: 0.08 };
/** Il sesto: il getto cresce mentre si tiene premuto. */
const level6: Rules = { ...level5, need: 20, ramp: true };

export const LEVELS: readonly Rules[] = [level1, level2, level3, level4, level5, level6];

/** Secondi fra le due tacche per un sorso. */
export const SIP = 1.5;
/** Le due tacche da ferme. */
export const MARKS = [0.38, 0.74] as const;
/** Da dove si parte: poco sotto la tacca bassa. */
export const START = 0.28;
/** Un giro intero delle tacche che si muovono, in secondi. */
export const DRIFT_PERIOD = 11;
/** Fra una goccia e la successiva, e quanto impiega a cadere. */
export const DROP_GAP = 0.1;
export const FALL = 0.22;
/** Le gocce in ritardo escono più rade. */
export const TAIL_GAP = 0.18;
/** Il getto che cresce: da quanto parte, quanto guadagna al secondo, fin dove arriva. */
const RAMP_FROM = 0.55;
const RAMP_GAIN = 0.7;
const RAMP_MOST = 1.5;
/** Secondi fuori dalle tacche per crollare, e dentro per riprendersi del tutto. */
export const PATIENCE = 6;
const RECOVER = 5;
/** Dal primo tocco, quanto aspetta un vaso prima di soffrire. */
const GRACE = [2.5, 4.5] as const;
/** Sul primo livello la pianta si piega, ma non oltre. */
const SAFE_DROOP = 0.85;
/** Il braccio a due vasi: quanto sta sopra a uno e quanto ci mette a passare all'altro. */
export const DWELL = 0.9;
export const SWING = 0.4;
/** Senza fretta: la terra beve piano, il resto aspetta di più. */
export const CALM = { drink: 0.65, flow: 0.8, patience: 1.7, drift: 1.5, arm: 1.3 } as const;

export interface Pot {
  water: number;
  /** 0 ritta, 1 crollata. */
  droop: number;
}

export interface Drop {
  pot: number;
  /** Secondi che mancano all'arrivo. */
  left: number;
  amount: number;
}

export interface Run {
  readonly rules: Rules;
  readonly calm: boolean;
  readonly pots: Pot[];
  readonly drops: Drop[];
  /** Secondi dal primo tocco; 0 finché non si è toccato: prima la terra non beve. */
  time: number;
  started: boolean;
  held: boolean;
  /** Gocce arrivate sulla terra, dall'inizio, e l'ultimo vaso bagnato. */
  landed: number;
  wet: number;
  /** Da quanto scende l'acqua in questa pressione. */
  pouring: number;
  /** Secondi alla prossima goccia. */
  next: number;
  /** Gocce in ritardo ancora da far uscire, e da quale vaso. */
  late: number;
  /** Il braccio: dove sta (0 primo vaso, 1 secondo), dove va, e da quanto è fermo. */
  arm: number;
  goal: number;
  waited: number;
  /** Secondi bevuti in tutto, e di fila con ogni vaso fra le tacche. */
  drunk: number;
  streak: number;
  best: number;
}

export function startRun(level: number, seed: number, calm: boolean): Run {
  const rules = LEVELS[level]!;
  // Il seme decide solo da che parte comincia il braccio.
  const first = rules.pots === 2 ? Math.abs(seed) % 2 : 0;
  return {
    rules,
    calm,
    pots: Array.from({ length: rules.pots }, () => ({ water: START, droop: 0 })),
    drops: [],
    time: 0,
    started: false,
    held: false,
    landed: 0,
    wet: first,
    pouring: 0,
    next: 0,
    late: 0,
    arm: first,
    goal: first,
    waited: 0,
    drunk: 0,
    streak: 0,
    best: 0,
  };
}

/** Le due tacche in questo istante: bassa e alta. */
export function marks(run: Run): readonly [low: number, high: number] {
  const { drift } = run.rules;
  if (!drift) return MARKS;
  const period = DRIFT_PERIOD * (run.calm ? CALM.drift : 1);
  const move = drift * Math.sin((run.time / period) * Math.PI * 2);
  return [MARKS[0] + move, MARKS[1] + move];
}

export const inside = (run: Run, pot: number): boolean => {
  const [low, high] = marks(run);
  const { water } = run.pots[pot]!;
  return water >= low && water <= high;
};

/** Il vaso sotto il braccio, o -1 mentre passa. */
export const under = (run: Run): number => (run.arm === run.goal ? run.goal : -1);

export const sips = (run: Run): number => Math.min(run.rules.need, Math.floor(run.drunk / SIP + 1e-6));

export function hold(run: Run, held: boolean): void {
  if (held === run.held) return;
  run.held = held;
  if (held) {
    run.started = true;
    run.pouring = 0;
    run.late = 0;
    run.next = 0;
    // A metà strada il braccio va al vaso più vicino.
    if (run.arm !== run.goal) run.goal = Math.round(run.arm);
  } else if (run.pouring > 0) {
    run.late = run.rules.tail;
    run.next = TAIL_GAP;
  }
}

export type State = 'playing' | 'won' | 'lost';

export function state(run: Run): State {
  if (sips(run) >= run.rules.need) return 'won';
  if (!run.rules.safe && run.pots.some((pot) => pot.droop >= 1)) return 'lost';
  return 'playing';
}

function swing(run: Run, delta: number): void {
  if (run.rules.pots === 1) return;
  const slow = run.calm ? CALM.arm : 1;
  if (run.arm !== run.goal) {
    const step = delta / (SWING * slow);
    run.arm = run.goal > run.arm ? Math.min(run.goal, run.arm + step) : Math.max(run.goal, run.arm - step);
    run.waited = 0;
    return;
  }
  // Finché scende acqua il braccio resta dov'è.
  if (run.held || run.late > 0) {
    run.waited = 0;
    return;
  }
  run.waited += delta;
  if (run.waited >= DWELL * slow) run.goal = 1 - run.goal;
}

function pour(run: Run, delta: number): void {
  const pot = under(run);
  if (pot < 0 || (!run.held && run.late === 0)) return;
  const flow = run.rules.flow * (run.calm ? CALM.flow : 1);
  if (run.held) run.pouring += delta;
  run.next -= delta;
  while (run.next <= 0 && (run.held || run.late > 0)) {
    const strength = run.rules.ramp ? Math.min(RAMP_MOST, RAMP_FROM + RAMP_GAIN * run.pouring) : 1;
    run.drops.push({ pot, left: FALL, amount: flow * DROP_GAP * strength });
    if (run.held) run.next += DROP_GAP;
    else {
      run.late -= 1;
      run.next += TAIL_GAP;
    }
  }
}

export function tick(run: Run, delta: number): void {
  if (state(run) !== 'playing') return;
  swing(run, delta);
  if (!run.started) return;
  run.time += delta;
  pour(run, delta);
  for (let i = run.drops.length - 1; i >= 0; i--) {
    const drop = run.drops[i]!;
    drop.left -= delta;
    if (drop.left > 0) continue;
    const pot = run.pots[drop.pot]!;
    pot.water = Math.min(1, pot.water + drop.amount);
    run.landed += 1;
    run.wet = drop.pot;
    run.drops.splice(i, 1);
  }
  const drink = run.rules.drink * (run.calm ? CALM.drink : 1);
  const patience = PATIENCE * (run.calm ? CALM.patience : 1);
  const grace = GRACE[run.rules.pots - 1]!;
  let all = true;
  for (let i = 0; i < run.pots.length; i++) {
    const pot = run.pots[i]!;
    pot.water = Math.max(0, pot.water - drink * delta);
    if (inside(run, i)) {
      run.drunk += delta;
      pot.droop = Math.max(0, pot.droop - delta / RECOVER);
      continue;
    }
    all = false;
    if (run.time > grace) pot.droop = Math.min(run.rules.safe ? SAFE_DROOP : 1, pot.droop + delta / patience);
  }
  run.streak = all ? run.streak + delta : 0;
  run.best = Math.max(run.best, Math.floor(run.streak / SIP));
}
