// Braccio robotico visto di lato: spalla, gomito e pinza. Il polso tiene la pinza sempre in verticale.
// Misure in unità del disegno, con il piano di lavoro a y = 0 e il perno della spalla sopra l'origine.

import type { Id, SimAction, SimResult, Simulation } from '../../contracts';

export type Joint = 'shoulder' | 'elbow';
export type Point = [number, number];
export type Pose = { shoulder: number; elbow: number };
export type Part = 'table' | 'wall' | 'stand';

export type ArmState = Pose & {
  /** Area di lavoro libera da attrezzi. */
  cleared: boolean;
  /** Velocità di prova. */
  slow: boolean;
  closed: boolean;
  piece: 'tray' | 'held' | 'support';
  program: string[];
  /** L'ultimo programma è stato provato. */
  ran: boolean;
  /** Riga del programma a cui si è fermato, o -1. */
  failedAt: number;
};

export const BASE = 2;
export const UPPER = 4;
export const FORE = 3.5;
export const TOOL = 1;
export const STEP = 15;
export const LIMITS: Record<Joint, [number, number]> = { shoulder: [30, 105], elbow: [-135, -30] };
export const WALL = { min: [4.8, 0], max: [5.2, 2.6] } as const;
export const STAND = { min: [6.15, 0], max: [6.85, 1] } as const;

export const START: Pose = { shoulder: 90, elbow: -90 };

/** Posizioni con un nome: sono i mattoni del programma. */
export const POSES = {
  sopra: { shoulder: 60, elbow: -120 },
  pezzo: { shoulder: 45, elbow: -120 },
  alto: { shoulder: 75, elbow: -90 },
  supporto: { shoulder: 30, elbow: -60 },
} as const satisfies Record<string, Pose>;

/** Comandi del programma, nell'ordine in cui si propongono (non quello giusto). */
export const COMMANDS = ['supporto', 'chiudi', 'sopra', 'apri', 'alto', 'pezzo'] as const;
export const SOLUTION = ['sopra', 'pezzo', 'chiudi', 'alto', 'supporto', 'apri'] as const;
export const MAX_PROGRAM = 8;

const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** Spalla, gomito, polso e punta della pinza. */
export function joints({ shoulder, elbow }: Pose): [Point, Point, Point, Point] {
  const a: Point = [0, BASE];
  const b: Point = [a[0] + UPPER * Math.cos(rad(shoulder)), a[1] + UPPER * Math.sin(rad(shoulder))];
  const c: Point = [
    b[0] + FORE * Math.cos(rad(shoulder + elbow)),
    b[1] + FORE * Math.sin(rad(shoulder + elbow)),
  ];
  return [a, b, c, [c[0], c[1] - TOOL]];
}

export const tip = (pose: Pose): Point => joints(pose)[3];

const inside = ([x, y]: Point, box: typeof WALL | typeof STAND, around: number) =>
  x > box.min[0] - around && x < box.max[0] + around && y > box.min[1] && y < box.max[1];

/** Dove il braccio tocca qualcosa in una posizione, o null. */
function touching(pose: Pose): { part: Part; at: Point } | null {
  const [a, b, c, d] = joints(pose);
  for (const [from, to, width] of [
    [a, b, 0],
    [b, c, 0],
    [c, d, 0.25],
  ] as const) {
    for (let i = 0; i <= 20; i++) {
      const at: Point = [from[0] + ((to[0] - from[0]) * i) / 20, from[1] + ((to[1] - from[1]) * i) / 20];
      if (at[1] < 0.1) return { part: 'table', at };
      if (inside(at, WALL, width)) return { part: 'wall', at };
      if (inside(at, STAND, width)) return { part: 'stand', at };
    }
  }
  return null;
}

export interface Hit {
  part: Part;
  at: Point;
  /** La posizione in cui il braccio si ferma contro l'ostacolo. */
  pose: Pose;
}

/** Il primo urto andando da una posizione all'altra, muovendo insieme i due giunti. */
export function collision(from: Pose, to: Pose): Hit | null {
  const turn = Math.max(Math.abs(to.shoulder - from.shoulder), Math.abs(to.elbow - from.elbow));
  const count = Math.max(1, Math.ceil(turn / 3));
  for (let i = 1; i <= count; i++) {
    const pose = {
      shoulder: from.shoulder + ((to.shoulder - from.shoulder) * i) / count,
      elbow: from.elbow + ((to.elbow - from.elbow) * i) / count,
    };
    const found = touching(pose);
    if (found) return { ...found, pose };
  }
  return null;
}

const at = (pose: Pose, name: keyof typeof POSES) =>
  pose.shoulder === POSES[name].shoulder && pose.elbow === POSES[name].elbow;

type Arm = Pick<ArmState, 'shoulder' | 'elbow' | 'closed' | 'piece'>;

/** Chiude o apre la pinza e dice che cosa è successo al pezzo. */
function grip(arm: Arm, closed: boolean): { arm: Arm; problem?: 'empty' | 'dropped' } {
  if (closed) {
    const takes = arm.piece !== 'held' && at(arm, arm.piece === 'tray' ? 'pezzo' : 'supporto');
    const next: Arm = { ...arm, closed: true, piece: takes ? 'held' : arm.piece };
    return takes ? { arm: next } : { arm: next, problem: 'empty' };
  }
  if (arm.piece !== 'held') return { arm: { ...arm, closed: false } };
  if (at(arm, 'supporto')) return { arm: { ...arm, closed: false, piece: 'support' } };
  // Il pezzo caduto torna nel vassoio: si riprova senza perdere nulla.
  return { arm: { ...arm, closed: false, piece: 'tray' }, problem: 'dropped' };
}

export interface Run {
  /** Il braccio dopo ogni riga eseguita, a partire dalla posizione di partenza. */
  path: Arm[];
  failedAt: number;
  /** Perché si è fermato. */
  problem?: Part | 'empty' | 'dropped';
  hit?: Hit;
}

/** Esegue il programma da capo: si ferma alla prima riga che va storta. */
export function execute(program: readonly string[]): Run {
  let arm: Arm = { ...START, closed: false, piece: 'tray' };
  const path: Arm[] = [arm];
  for (const [line, command] of program.entries()) {
    if (command === 'chiudi' || command === 'apri') {
      const result = grip(arm, command === 'chiudi');
      arm = result.arm;
      path.push(arm);
      if (result.problem) return { path, failedAt: line, problem: result.problem };
      continue;
    }
    const goal = POSES[command as keyof typeof POSES];
    const hit = collision(arm, goal);
    if (hit) {
      path.push({ ...arm, ...hit.pose });
      return { path, failedAt: line, problem: hit.part, hit };
    }
    arm = { ...arm, ...goal };
    path.push(arm);
  }
  return { path, failedAt: -1 };
}

function apply(state: ArmState, action: SimAction): SimResult<ArmState> {
  const no = (feedbackKey?: string): SimResult<ArmState> => ({
    state,
    accepted: false,
    ...(feedbackKey && { feedbackKey }),
  });
  const yes = (change: Partial<ArmState>, feedbackKey?: string): SimResult<ArmState> => ({
    state: { ...state, ...change },
    accepted: true,
    ...(feedbackKey && { feedbackKey }),
  });
  const ready = state.cleared && state.slow;

  switch (action.type) {
    case 'clear':
      return state.cleared ? no() : yes({ cleared: true });
    case 'speed':
      if (action.value !== 'slow') return no('robot.hint.fast');
      return yes({ slow: true });
    case 'joint': {
      if (!ready) return no('robot.hint.not-ready');
      const joint = String(action.joint) as Joint;
      const by = Number(action.by);
      if (!(joint in LIMITS) || Math.abs(by) !== STEP) return no();
      const value = state[joint] + by;
      if (value < LIMITS[joint][0] || value > LIMITS[joint][1]) return no('robot.hint.limit');
      const hit = collision(state, { shoulder: state.shoulder, elbow: state.elbow, [joint]: value });
      return hit ? no(`robot.hint.${hit.part}`) : yes({ [joint]: value });
    }
    case 'grip': {
      if (!ready) return no('robot.hint.not-ready');
      const closed = action.closed === true;
      if (closed === state.closed) return no();
      const result = grip(state, closed);
      return yes(
        { closed: result.arm.closed, piece: result.arm.piece },
        result.problem && `robot.hint.${result.problem}`,
      );
    }
    case 'add': {
      const command = String(action.command);
      if (!(COMMANDS as readonly string[]).includes(command)) return no();
      if (state.program.length >= MAX_PROGRAM) return no('robot.hint.long');
      return yes({ program: [...state.program, command], ran: false, failedAt: -1 });
    }
    case 'remove':
      if (state.program.length === 0) return no();
      return yes({ program: state.program.slice(0, -1), ran: false, failedAt: -1 });
    case 'run': {
      if (!ready) return no('robot.hint.not-ready');
      if (state.program.length === 0) return no('robot.hint.no-program');
      const run = execute(state.program);
      const end = run.path.at(-1)!;
      // Dopo un urto il braccio torna dove era prima di toccare: l'urto resta segnato sul disegno.
      const rest = run.hit ? run.path.at(-2)! : end;
      const missing = run.failedAt < 0 && end.piece !== 'support';
      return yes(
        { ...rest, ran: true, failedAt: run.failedAt },
        run.problem ? `robot.hint.${run.problem}` : missing ? 'robot.hint.unfinished' : undefined,
      );
    }
    default:
      return no();
  }
}

const GOALS: Record<string, (state: ArmState) => boolean> = {
  cleared: (s) => s.cleared,
  ready: (s) => s.cleared && s.slow,
  over: (s) => at(s, 'sopra') && s.piece === 'tray',
  holding: (s) => s.piece === 'held',
  placed: (s) => s.piece === 'support' && !s.closed,
  programmed: (s) => s.ran && s.failedAt < 0 && s.piece === 'support',
};

export default {
  id: 'robot-arm',
  version: 1,
  goalIds: Object.keys(GOALS),
  initial: (): ArmState => ({
    ...START,
    cleared: false,
    slow: false,
    closed: false,
    piece: 'tray',
    program: [],
    ran: false,
    failedAt: -1,
  }),
  apply,
  check(state: ArmState, goalId: Id) {
    return { reached: GOALS[goalId]?.(state) ?? false, feedbackKeys: [] };
  },
} satisfies Simulation<ArmState>;
