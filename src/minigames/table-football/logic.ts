// Calcio balilla: regole pure, senza scena né DOM. Due squadre, quattro stecche l'una che si muovono insieme:
// su e giù, e si calcia. Passo fisso, numeri casuali da un seme: la stessa partita si può rifare.
//
// Il campo è in metri, con il centro nell'origine: x va da porta a porta (il giocatore difende quella a -x),
// z attraversa il tavolo.

export const FIELD = { length: 1.2, width: 0.68 } as const;
export const GOAL_HALF = 0.1;
export const BALL_RADIUS = 0.017;
export const GOALS_TO_WIN = 3;
export const TIME_LIMIT = 90;
export const STEP = 1 / 120;
/** Con «Senza fretta» la palla va a questa frazione. */
export const CALM_BALL = 0.55;

const BOUNCE = 0.8;
const MAX_SPEED = 2.4;
/** Quanto la palla rallenta rotolando. */
const FRICTION = 0.35;
/** Ingombro di un omino, metà per lato. */
const MAN = { x: 0.012, z: 0.018 } as const;
/** Quanto lontano dalla stecca arriva un calcio, avanti e indietro. */
const KICK_X = 0.062;
const KICK_Z = 0.036;
const KICK_POWER = 1.7;
/** Un calcio dura poco, e fra due passa un momento. */
export const KICK_TIME = 0.14;
const KICK_PAUSE = 0.32;
/** Ferma dove nessuno arriva: dopo tanto il tavolo si inclina verso il centro. */
const STUCK_TIME = 2.5;
const SERVE_WAIT = 0.7;
/** Quanto indietro può guardare chi reagisce con ritardo, in passi. */
const MEMORY = 96;

export type Side = 0 | 1;
export interface Rod {
  x: number;
  side: Side;
  /** Dove stanno gli omini quando la stecca è al centro. */
  men: readonly number[];
  travel: number;
}

const rod = (x: number, side: Side, count: number, gap: number): Rod => {
  const men = Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * gap);
  const travel = count === 1 ? 0.12 : FIELD.width / 2 - men[count - 1]! - MAN.z - 0.002;
  return { x, side, men, travel };
};

/** Portiere, difesa, attacco avversario, centrocampo, e così via: 1-2-3-5-5-3-2-1. */
export const RODS: readonly Rod[] = [
  rod(-0.5, 0, 1, 0),
  rod(-0.36, 0, 2, 0.24),
  rod(-0.22, 1, 3, 0.2),
  rod(-0.08, 0, 5, 0.12),
  rod(0.08, 1, 5, 0.12),
  rod(0.22, 0, 3, 0.2),
  rod(0.36, 1, 2, 0.24),
  rod(0.5, 1, 1, 0),
];

export type Style = 'distracted' | 'eager' | 'wall' | 'predictable' | 'patient' | 'banks';

export interface Opponent {
  /** Secondi prima di accorgersi di che cosa fa la palla. */
  reaction: number;
  /** Lunghezze di tavolo al secondo. */
  speed: number;
  /** Di quanto sbaglia la mira, in metri. */
  error: number;
  style: Style;
}

/** I sei avversari, dal più facile: tarati con la prova delle cento partite. */
export const OPPONENTS: readonly (Opponent & { id: string })[] = [
  { id: 'lina', reaction: 0.42, speed: 0.45, error: 0.06, style: 'distracted' },
  { id: 'teo', reaction: 0.54, speed: 0.35, error: 0.05, style: 'eager' },
  { id: 'nives', reaction: 0.32, speed: 0.6, error: 0.028, style: 'wall' },
  { id: 'rocco', reaction: 0.28, speed: 0.7, error: 0.035, style: 'predictable' },
  { id: 'ada', reaction: 0.24, speed: 0.75, error: 0.017, style: 'patient' },
  { id: 'tullio', reaction: 0.2, speed: 0.85, error: 0.02, style: 'banks' },
];

interface Team {
  /** Posizione delle stecche, da -1 a 1. */
  slide: number;
  /** Secondi di calcio rimasti, poi di pausa. */
  kick: number;
  rest: number;
}

export interface Match {
  x: number;
  z: number;
  vx: number;
  vz: number;
  teams: [Team, Team];
  goals: [number, number];
  winner: Side | null;
  /** Secondi giocati, senza le attese. */
  time: number;
  wait: number;
  stuck: number;
  seed: number;
  calm: boolean;
  /** L'errore di mira di adesso, e per quanto vale ancora. */
  aim: number;
  aimFor: number;
  /** Chi si distrae resta fermo così a lungo. */
  idle: number;
  /** Passato della palla (x, z, vx, vz), a giro. */
  trail: Float32Array;
  tick: number;
  rest: number;
}

export interface Input {
  /** Tasti: -1 verso -z, 1 verso +z. */
  move: -1 | 0 | 1;
  /** Mouse: dove portare le stecche, da -1 a 1. */
  slide: number | null;
  kick: boolean;
}

export type Happening = 'none' | 'wall' | 'block' | 'kick' | 'goal-mine' | 'goal-theirs';

const PLAYER_SLIDE = 3.6;
const EAGER_X = 0.16;

const clamp = (value: number, limit: number): number => Math.max(-limit, Math.min(limit, value));
const approach = (from: number, to: number, step: number): number => from + clamp(to - from, step);

/** Numero fra 0 e 1 dal seme della partita. */
function random(match: Match): number {
  match.seed = (match.seed + 0x6d2b79f5) | 0;
  let t = match.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** La palla entra da un lato, a metà campo, verso chi ha appena preso il gol. */
function serve(match: Match, toward: Side): void {
  const edge = random(match) < 0.5 ? -1 : 1;
  match.x = 0;
  match.z = edge * (FIELD.width / 2 - BALL_RADIUS);
  match.vx = (toward === 0 ? -1 : 1) * (0.14 + random(match) * 0.14);
  match.vz = -edge * (0.35 + random(match) * 0.25);
  match.wait = SERVE_WAIT;
  match.stuck = 0;
  for (let i = 0; i < match.trail.length; i += 4) match.trail.set([match.x, match.z, 0, 0], i);
}

export function createMatch(seed: number, calm = false): Match {
  const team = (): Team => ({ slide: 0, kick: 0, rest: 0 });
  const match: Match = {
    x: 0,
    z: 0,
    vx: 0,
    vz: 0,
    teams: [team(), team()],
    goals: [0, 0],
    winner: null,
    time: 0,
    wait: 0,
    stuck: 0,
    seed: seed | 0,
    calm,
    aim: 0,
    aimFor: 0,
    idle: 0,
    trail: new Float32Array(MEMORY * 4),
    tick: 0,
    rest: 0,
  };
  serve(match, 0);
  return match;
}

function startKick(team: Team): void {
  if (team.rest > 0) return;
  team.kick = KICK_TIME;
  team.rest = KICK_TIME + KICK_PAUSE;
}

/** La stecca della squadra che la palla incontrerà: la prima davanti a lei, sulla sua strada. */
export function rodInPlay(side: Side, x: number, vx: number): Rod {
  let best: Rod | null = null;
  let score = Infinity;
  for (const candidate of RODS) {
    if (candidate.side !== side) continue;
    const ahead = (candidate.x - x) * Math.sign(vx || (side === 0 ? -1 : 1));
    // Quelle già passate contano solo se non ce n'è nessuna davanti.
    const value = ahead >= -KICK_X ? Math.abs(ahead) : 10 + Math.abs(ahead);
    if (value < score) {
      score = value;
      best = candidate;
    }
  }
  return best!;
}

/** Quanto far scorrere perché l'omino più comodo di `on` arrivi all'altezza `z`. */
export function slideFor(on: Rod, z: number, from: number): number {
  let best = from;
  let cost = Infinity;
  for (const man of on.men) {
    const wanted = (z - man) / on.travel;
    const slide = clamp(wanted, 1);
    const value = Math.abs(wanted - slide) * 10 + Math.abs(slide - from);
    if (value < cost) {
      cost = value;
      best = slide;
    }
  }
  return best;
}

/** Vero se un calcio adesso prenderebbe la palla. */
export function canKick(side: Side, slide: number, x: number, z: number): boolean {
  for (const on of RODS) {
    if (on.side !== side || Math.abs(x - on.x) > KICK_X) continue;
    for (const man of on.men) if (Math.abs(z - man - slide * on.travel) <= KICK_Z) return true;
  }
  return false;
}

/** L'avversario guarda il passato di `reaction` secondi e decide che cosa fare. */
function think(match: Match, opponent: Opponent): void {
  const team = match.teams[1];
  const back = Math.min(MEMORY - 1, Math.round(opponent.reaction / STEP));
  const at = ((match.tick - back + MEMORY * 2) % MEMORY) * 4;
  const seenX = match.trail[at]!;
  const seenZ = match.trail[at + 1]!;
  const seenVx = match.trail[at + 2]!;
  const seenVz = match.trail[at + 3]!;

  match.aimFor -= STEP;
  if (match.aimFor <= 0) {
    match.aimFor = 0.5 + random(match) * 0.5;
    match.aim = (random(match) * 2 - 1) * opponent.error * 2;
    // Lina chiacchiera: ogni tanto si ferma un secondo.
    if (opponent.style === 'distracted' && random(match) < 0.22) match.idle = 1;
  }
  if (match.idle > 0) {
    match.idle -= STEP;
    return;
  }

  const on = rodInPlay(1, seenX, seenVx);
  // Dove sarà la palla quando arriva alla stecca, per quel che se ne è visto.
  let z = seenZ;
  if (seenVx > 0.05) z = clamp(seenZ + (seenVz / seenVx) * (on.x - seenX), FIELD.width / 2 - BALL_RADIUS);
  // Rocco tira sempre dalla stessa parte, Tullio cerca la sponda: colpiscono la palla di lato.
  const near = Math.abs(match.x - on.x) < 0.09;
  const side =
    !near || opponent.style === 'wall'
      ? 0
      : opponent.style === 'predictable'
        ? -0.018
        : opponent.style === 'banks'
          ? seenZ > 0
            ? -0.022
            : 0.022
          : 0;
  const speed = (opponent.speed * FIELD.length * (match.calm ? 2 / 3 : 1)) / on.travel;
  team.slide = approach(team.slide, slideFor(on, z + side + match.aim, team.slide), speed * STEP);

  if (opponent.style === 'eager') {
    // Teo calcia sempre, anche quando non serve: spesso troppo presto.
    const gap = Math.abs(seenX - on.x);
    if (gap > KICK_X && gap < EAGER_X) startKick(team);
    return;
  }
  if (!canKick(1, team.slide, seenX, seenZ)) return;
  // Nives difende bene e attacca poco; Ada aspetta che la palla sia lenta o già ben centrata.
  if (opponent.style === 'wall' && random(match) > 0.06) return;
  if (opponent.style === 'patient' && Math.hypot(seenVx, seenVz) > 0.9) return;
  startKick(team);
}

/** Calci e parate. Torna true se qualcuno ha toccato la palla. */
function touch(match: Match): Happening {
  for (const on of RODS) {
    const dx = match.x - on.x;
    if (Math.abs(dx) > KICK_X) continue;
    const team = match.teams[on.side];
    const forward = on.side === 0 ? 1 : -1;
    const offset = team.slide * on.travel;
    for (const man of on.men) {
      const dz = match.z - man - offset;
      if (team.kick > 0 && Math.abs(dz) <= KICK_Z && match.vx * forward < KICK_POWER * 0.5) {
        match.vx = forward * KICK_POWER * (0.9 + random(match) * 0.2);
        // Di punta va dritta, di lato esce di sbieco.
        match.vz = ((dz / KICK_Z) * 0.75 + (random(match) - 0.5) * 0.12) * KICK_POWER;
        return 'kick';
      }
      // La parata ferma solo ciò che va verso la propria porta: in avanti la palla passa.
      if (
        match.vx * forward < 0 &&
        Math.abs(dx) <= MAN.x + BALL_RADIUS &&
        Math.abs(dz) <= MAN.z + BALL_RADIUS
      ) {
        match.vx = -match.vx * BOUNCE * 0.6;
        match.vz += (dz / (MAN.z + BALL_RADIUS)) * 0.25;
        match.x = on.x + forward * (MAN.x + BALL_RADIUS);
        return 'block';
      }
    }
  }
  return 'none';
}

function score(match: Match, side: Side): void {
  match.goals[side]++;
  const decided = match.goals[side] >= GOALS_TO_WIN || (!match.calm && match.time >= TIME_LIMIT);
  if (decided) {
    match.winner = side;
    match.vx = 0;
    match.vz = 0;
  } else serve(match, side === 0 ? 1 : 0);
}

function tick(match: Match, input: Input, opponent: Opponent): Happening {
  const [mine] = match.teams;
  const target = input.slide ?? mine.slide + input.move;
  mine.slide = approach(mine.slide, clamp(target, 1), PLAYER_SLIDE * STEP);
  if (input.kick) startKick(mine);
  think(match, opponent);

  match.tick = (match.tick + 1) % MEMORY;
  const at = match.tick * 4;
  match.trail[at] = match.x;
  match.trail[at + 1] = match.z;
  match.trail[at + 2] = match.vx;
  match.trail[at + 3] = match.vz;

  let happened: Happening = 'none';
  if (match.wait > 0) match.wait -= STEP;
  else {
    match.time += STEP;
    // Tempo scaduto: vince chi è avanti; in parità decide il gol dopo.
    if (!match.calm && match.time >= TIME_LIMIT && match.goals[0] !== match.goals[1]) {
      match.winner = match.goals[0] > match.goals[1] ? 0 : 1;
      return 'none';
    }
    happened = touch(match);
    // «Senza fretta» rallenta la palla in tutto, tiri compresi.
    const pace = match.calm ? CALM_BALL : 1;
    match.x += match.vx * STEP * pace;
    match.z += match.vz * STEP * pace;
    const side = FIELD.width / 2 - BALL_RADIUS;
    if (Math.abs(match.z) > side) {
      match.z = Math.sign(match.z) * side;
      match.vz *= -BOUNCE;
      happened = 'wall';
    }
    const end = FIELD.length / 2 - BALL_RADIUS;
    if (Math.abs(match.x) > end) {
      if (Math.abs(match.z) < GOAL_HALF) {
        const scorer: Side = match.x > 0 ? 0 : 1;
        score(match, scorer);
        return scorer === 0 ? 'goal-mine' : 'goal-theirs';
      }
      match.x = Math.sign(match.x) * end;
      match.vx *= -BOUNCE;
      happened = 'wall';
    }
    const speed = Math.hypot(match.vx, match.vz);
    const slow = Math.min(1, MAX_SPEED / Math.max(speed, 1e-6)) * (1 - FRICTION * STEP * pace);
    match.vx *= slow;
    match.vz *= slow;
    match.stuck = speed < 0.05 ? match.stuck + STEP : 0;
    if (match.stuck >= STUCK_TIME) {
      match.stuck = 0;
      match.vx = (match.x > 0 ? -1 : 1) * 0.3;
      match.vz = (match.z > 0 ? -1 : 1) * 0.2;
    }
  }
  for (const team of match.teams) {
    team.kick = Math.max(0, team.kick - STEP);
    team.rest = Math.max(0, team.rest - STEP);
  }
  return happened;
}

const WEIGHT: Record<Happening, number> = {
  none: 0,
  wall: 1,
  block: 2,
  kick: 3,
  'goal-mine': 4,
  'goal-theirs': 4,
};

/**
 * Porta avanti la partita di `seconds` secondi, a passi fissi. Modifica `match`.
 * Torna la cosa più importante successa, per suoni e scritte.
 */
export function advanceMatch(match: Match, input: Input, opponent: Opponent, seconds: number): Happening {
  let happened: Happening = 'none';
  match.rest += Math.min(seconds, 0.25);
  while (match.rest >= STEP - 1e-9 && match.winner === null) {
    match.rest -= STEP;
    const now = tick(match, input, opponent);
    if (WEIGHT[now] > WEIGHT[happened]) happened = now;
  }
  return happened;
}
