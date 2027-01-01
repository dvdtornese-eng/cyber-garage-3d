/**
 * Calcio balilla: una stecca a testa con tre omini, si arriva a tre gol. Un comando solo: la stecca va su e giù,
 * il tiro parte da sé quando la palla tocca un omino. Regole pure: niente grafica, orologio o numeri casuali.
 *
 * Il campo va da -HALF_WIDTH a HALF_WIDTH in x (il giocatore difende a sinistra) e da -HALF_HEIGHT a HALF_HEIGHT in y.
 */
export const HALF_WIDTH = 1;
export const HALF_HEIGHT = 0.6;
export const GOAL_HALF = 0.34;
export const BALL_RADIUS = 0.035;
export const MAN_RADIUS = 0.06;
/** Distanza fra due omini della stessa stecca. */
export const MAN_GAP = 0.34;
export const ROD_X = 0.72;
/** Quanto può scorrere la stecca dal centro. */
export const ROD_REACH = HALF_HEIGHT - MAN_GAP - MAN_RADIUS;
export const GOALS_TO_WIN = 3;
/** Velocità della stecca del giocatore, al massimo. */
export const PLAYER_SPEED = 1.3;
/** Con «Senza fretta» tutto va a questa frazione. */
export const CALM_PACE = 0.6;

export const LEVELS = [
  { ball: 0.65, rod: 0.2, aim: 0.14, cunning: 0.25 },
  { ball: 0.74, rod: 0.28, aim: 0.125, cunning: 0.3 },
  { ball: 0.83, rod: 0.36, aim: 0.11, cunning: 0.45 },
  { ball: 0.92, rod: 0.45, aim: 0.098, cunning: 0.6 },
  { ball: 1.01, rod: 0.55, aim: 0.086, cunning: 0.7 },
  { ball: 1.1, rod: 0.65, aim: 0.075, cunning: 0.8 },
] as const;

/** Pausa prima che la palla riparta, per guardare dove sta. */
const SERVE_WAIT = 0.8;
/** Angolo di un tiro colpito tutto di lato. */
const KICK_SPREAD = 0.95;
/** A ogni tocco la palla accelera un poco, così nessuno scambio dura per sempre. */
const SPEED_UP = 1.04;
const MAX_PACE = 1.6;
/** Più lo scambio dura, più l'avversario sbaglia la mira: prima o poi qualcuno segna. */
const TIRING = 0.12;
/** Angoli di battuta, a turno: sempre gli stessi, mai piatti. */
const SERVES = [0.32, -0.45, 0.18, -0.24, 0.5] as const;

export interface Match {
  level: number;
  /** Stecche: spostamento dal centro. */
  mine: number;
  theirs: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Quanto è cresciuta la velocità nello scambio in corso. */
  pace: number;
  wait: number;
  touches: number;
  serves: number;
  goals: { mine: number; theirs: number };
  winner: 'mine' | 'theirs' | null;
}

/** Che cosa fa il giocatore: una direzione (tasti) oppure il punto dove portare la stecca (mouse). */
export interface Input {
  move: -1 | 0 | 1;
  aim: number | null;
}

/** Che cosa è appena successo, per suoni e scritte. */
export type Happening = 'none' | 'wall' | 'kick' | 'goal-mine' | 'goal-theirs';

const clamp = (value: number, limit: number): number => Math.max(-limit, Math.min(limit, value));

const approach = (from: number, to: number, step: number): number => from + clamp(to - from, step);

/** Rimette la palla al centro, diretta verso `side` (-1 il giocatore, 1 l'avversario). */
function serve(match: Match, side: -1 | 1): void {
  const angle = SERVES[match.serves++ % SERVES.length]!;
  const speed = LEVELS[match.level]!.ball;
  match.x = 0;
  match.y = 0;
  match.vx = Math.cos(angle) * speed * side;
  match.vy = Math.sin(angle) * speed;
  match.pace = 1;
  match.wait = SERVE_WAIT;
  match.touches = 0;
}

export function createMatch(level: number): Match {
  const match: Match = {
    level: Math.max(0, Math.min(LEVELS.length - 1, Math.floor(level))),
    mine: 0,
    theirs: 0,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    pace: 1,
    wait: 0,
    touches: 0,
    serves: 0,
    goals: { mine: 0, theirs: 0 },
    winner: null,
  };
  serve(match, -1);
  return match;
}

/** A che altezza la palla, rimbalzi compresi, arriva alla stecca in `rodX`. Se non ci va, il centro. */
export function arrivalY(match: Pick<Match, 'x' | 'y' | 'vx' | 'vy'>, rodX: number): number {
  if (match.vx * (rodX - match.x) <= 0) return 0;
  const limit = HALF_HEIGHT - BALL_RADIUS;
  const raw = match.y + (match.vy / match.vx) * (rodX - match.x) + limit;
  const folded = ((raw % (4 * limit)) + 4 * limit) % (4 * limit);
  return (folded > 2 * limit ? 4 * limit - folded : folded) - limit;
}

/** La stecca deve portare l'omino più vicino al punto `y`. */
export const rodFor = (y: number): number =>
  clamp(y - clamp(Math.round(y / MAN_GAP), 1) * MAN_GAP, ROD_REACH);

/** Quanto di lato l'avversario colpisce quando mira: la palla esce di sbieco. */
const SLICE = 0.055;

/** Quanto resta scoperto il punto `y` davanti agli omini del giocatore. */
const openness = (y: number, rod: number): number =>
  Math.min(Math.abs(y - rod + MAN_GAP), Math.abs(y - rod), Math.abs(y - rod - MAN_GAP));

/** Da che lato colpire una palla che arriva in `at`, perché finisca lontano dagli omini del giocatore. */
function bestSlice(match: Match, at: number): number {
  const angle = (SLICE / (BALL_RADIUS + MAN_RADIUS)) * KICK_SPREAD;
  const shot = { x: ROD_X, y: at, vx: -Math.cos(angle), vy: Math.sin(angle) };
  const up = openness(arrivalY(shot, -ROD_X), match.mine);
  shot.vy = -shot.vy;
  return up > openness(arrivalY(shot, -ROD_X), match.mine) ? SLICE : -SLICE;
}

/**
 * L'avversario va dove arriverà la palla, sbagliando di poco e mai più svelto del suo livello.
 * Più è alto il livello, più spesso mira dove il giocatore è scoperto.
 */
function moveTheirs(match: Match, dt: number): void {
  const { rod, aim, cunning } = LEVELS[match.level]!;
  let target = 0;
  if (match.vx > 0) {
    const at = arrivalY(match, ROD_X);
    const turn = match.serves * 2.4 + match.touches * 1.7;
    const error = Math.sin(turn) * aim * (1 + match.touches * TIRING);
    const slice = (1 + Math.sin(turn * 3.3)) / 2 < cunning ? bestSlice(match, at) : 0;
    target = rodFor(at - slice + error);
  }
  match.theirs = approach(match.theirs, target, rod * dt);
}

/** Tocco fra la palla e gli omini di una stecca. `forward`: verso dove tira (1 destra, -1 sinistra). */
function kick(match: Match, rodX: number, rod: number, forward: -1 | 1): boolean {
  // Solo una palla che viene incontro: niente doppi tocchi.
  if (match.vx * forward >= 0) return false;
  const reach = BALL_RADIUS + MAN_RADIUS;
  if (Math.abs(match.x - rodX) > reach) return false;
  for (let man = -1; man <= 1; man++) {
    const offset = match.y - (rod + man * MAN_GAP);
    if (Math.abs(offset) > reach) continue;
    match.pace = Math.min(MAX_PACE, match.pace * SPEED_UP);
    const speed = LEVELS[match.level]!.ball * match.pace;
    // Di punta va dritta, di lato esce di sbieco.
    const angle = (offset / reach) * KICK_SPREAD + (Math.abs(offset) < 0.01 ? 0.08 : 0);
    match.vx = Math.cos(angle) * speed * forward;
    match.vy = Math.sin(angle) * speed;
    match.touches++;
    return true;
  }
  return false;
}

function score(match: Match, who: 'mine' | 'theirs'): void {
  match.goals[who]++;
  if (match.goals[who] >= GOALS_TO_WIN) {
    match.winner = who;
    match.vx = 0;
    match.vy = 0;
  } else serve(match, who === 'mine' ? 1 : -1);
}

/**
 * Porta avanti la partita di `seconds` secondi. Modifica `match`.
 * Torna la cosa più importante successa nel frattempo.
 */
export function advanceMatch(match: Match, input: Input, seconds: number, calm = false): Happening {
  if (match.winner) return 'none';
  const dt = seconds * (calm ? CALM_PACE : 1);
  // La stecca del giocatore risponde al suo passo vero, anche «senza fretta».
  const target = input.aim ?? match.mine + input.move * ROD_REACH * 2;
  match.mine = approach(match.mine, clamp(target, ROD_REACH), PLAYER_SPEED * seconds);

  // Passi piccoli, così la palla non attraversa un omino.
  const steps = Math.max(1, Math.ceil((Math.hypot(match.vx, match.vy) * dt) / BALL_RADIUS));
  const slice = dt / steps;
  let happened: Happening = 'none';
  for (let i = 0; i < steps; i++) {
    moveTheirs(match, slice);
    if (match.wait > 0) {
      match.wait -= slice;
      continue;
    }
    match.x += match.vx * slice;
    match.y += match.vy * slice;
    const limit = HALF_HEIGHT - BALL_RADIUS;
    if (Math.abs(match.y) > limit) {
      match.y = Math.sign(match.y) * limit;
      match.vy = -match.vy;
      happened = 'wall';
    }
    if (kick(match, -ROD_X, match.mine, 1) || kick(match, ROD_X, match.theirs, -1)) happened = 'kick';
    if (Math.abs(match.x) > HALF_WIDTH - BALL_RADIUS) {
      if (Math.abs(match.y) < GOAL_HALF) {
        const who = match.x > 0 ? 'mine' : 'theirs';
        score(match, who);
        return who === 'mine' ? 'goal-mine' : 'goal-theirs';
      }
      match.x = Math.sign(match.x) * (HALF_WIDTH - BALL_RADIUS);
      match.vx = -match.vx;
      happened = 'wall';
    }
  }
  return happened;
}
