// Il drone: catena del segnale, eliche, controlli a terra, comandi di volo e una rotta programmata.
// Il campo di volo è una griglia 5×5: colonne da ovest a est, righe da nord (0) a sud (4).

import type { Id, SimAction, SimResult, Simulation } from '../../contracts';

export const SIGNAL = ['radio', 'receiver', 'flight-controller', 'esc', 'motor'] as const;
export const POWER = ['battery', 'esc', 'motor'] as const;
export const PARTS = ['radio', 'receiver', 'flight-controller', 'esc', 'motor', 'battery', 'camera', 'frame'];

export type Corner = 'fl' | 'fr' | 'rl' | 'rr';
export type Spin = 'cw' | 'ccw';
export const CORNERS: readonly Corner[] = ['fl', 'fr', 'rl', 'rr'];
/** Le diagonali hanno lo stesso verso: davanti a sinistra gira in senso orario. */
export const NEEDS: Record<Corner, Spin> = { fl: 'cw', fr: 'ccw', rl: 'ccw', rr: 'cw' };

export const HOME = { x: 2, z: 4 } as const;
export const GATE = { x: 1, z: 2 } as const;
export const PAD = { x: 1, z: 1 } as const;
export const PYLON = { x: 2, z: 2 } as const;
export const SIZE = 5;

export type Fly = 'up' | 'down' | 'left' | 'right' | 'forward';
export const COMMANDS: readonly Fly[] = ['forward', 'left', 'down', 'up', 'right'];
export const SOLUTION: readonly Fly[] = [
  'up',
  'left',
  'forward',
  'right',
  'forward',
  'forward',
  'forward',
  'down',
];
export const MAX_PROGRAM = 10;

/** Posizione in volo: `heading` 0 nord, 1 est, 2 sud, 3 ovest. */
export type Flight = { x: number; z: number; alt: number; heading: number };
export type Crash = 'pylon' | 'edge' | 'ground' | 'low';

export type DroneState = Flight & {
  signal: number;
  power: number;
  props: Record<Corner, Spin | ''>;
  frame: boolean;
  cell: boolean;
  radio: boolean;
  battery: boolean;
  motors: boolean;
  field: boolean;
  turned: boolean;
  moved: boolean;
  program: string[];
  ran: boolean;
  failedAt: number;
  gate: boolean;
};

const START: Flight = { ...HOME, alt: 0, heading: 0 };
const AHEAD = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

/** Un comando di volo: la nuova posizione, o il motivo per cui il drone resta dov'è. */
export function fly(at: Flight, command: string): { at: Flight; problem?: Crash } {
  if (command === 'up') return at.alt ? { at, problem: 'low' } : { at: { ...at, alt: 1 } };
  if (!at.alt) return { at, problem: 'ground' };
  if (command === 'down') return { at: { ...at, alt: 0 } };
  if (command === 'left') return { at: { ...at, heading: (at.heading + 3) % 4 } };
  if (command === 'right') return { at: { ...at, heading: (at.heading + 1) % 4 } };
  const [dx, dz] = AHEAD[at.heading]!;
  const x = at.x + dx;
  const z = at.z + dz;
  if (x < 0 || z < 0 || x >= SIZE || z >= SIZE) return { at, problem: 'edge' };
  if (x === PYLON.x && z === PYLON.z) return { at, problem: 'pylon' };
  return { at: { ...at, x, z } };
}

export interface Route {
  /** Il drone dopo ogni riga eseguita, a partire dalla piazzola di partenza. */
  path: Flight[];
  failedAt: number;
  problem?: Crash;
  gate: boolean;
}

export function execute(program: readonly string[]): Route {
  let at: Flight = { ...START };
  const path = [at];
  let gate = false;
  for (const [line, command] of program.entries()) {
    const result = fly(at, command);
    if (result.problem) return { path, failedAt: line, problem: result.problem, gate };
    at = result.at;
    path.push(at);
    gate ||= at.x === GATE.x && at.z === GATE.z;
  }
  return { path, failedAt: -1, gate };
}

export const mounted = (state: DroneState) => CORNERS.some((c) => state.props[c] !== '');
export const propsRight = (state: DroneState) => CORNERS.every((c) => state.props[c] === NEEDS[c]);
export const onPad = (at: Flight) => at.x === PAD.x && at.z === PAD.z && at.alt === 0;

function apply(state: DroneState, action: SimAction): SimResult<DroneState> {
  const no = (feedbackKey?: string): SimResult<DroneState> => ({
    state,
    accepted: false,
    ...(feedbackKey && { feedbackKey }),
  });
  const yes = (change: Partial<DroneState>, feedbackKey?: string): SimResult<DroneState> => ({
    state: { ...state, ...change },
    accepted: true,
    ...(feedbackKey && { feedbackKey }),
  });

  switch (action.type) {
    case 'touch': {
      const part = String(action.part);
      if (!PARTS.includes(part)) return no();
      const chain = state.signal < SIGNAL.length ? SIGNAL : POWER;
      const done = chain === SIGNAL ? state.signal : state.power;
      // Il ricordo di che cosa fa il pezzo vale sia quando è giusto sia quando non lo è ancora.
      if (chain[done] !== part) return no(`drone.part.${part}`);
      return yes(chain === SIGNAL ? { signal: done + 1 } : { power: done + 1 }, `drone.part.${part}`);
    }
    case 'mount': {
      const corner = String(action.corner) as Corner;
      const spin = String(action.spin) as Spin;
      if (!CORNERS.includes(corner) || (spin !== 'cw' && spin !== 'ccw')) return no();
      if (state.battery) return no('drone.hint.unplug');
      if (state.props[corner] === spin) return no();
      const props = { ...state.props, [corner]: spin };
      const full = CORNERS.every((c) => props[c] !== '');
      const wrong = CORNERS.some((c) => props[c] !== '' && props[c] !== NEEDS[c]);
      return yes(
        { props },
        spin !== NEEDS[corner]
          ? 'drone.hint.wrong-spin'
          : full && wrong
            ? 'drone.hint.some-wrong'
            : undefined,
      );
    }
    case 'unmount':
      if (state.battery) return no('drone.hint.unplug');
      if (!mounted(state)) return no();
      return yes({ props: { fl: '', fr: '', rl: '', rr: '' } });
    case 'check':
      if (action.item !== 'frame' && action.item !== 'cell') return no();
      return yes({ [action.item]: true }, `drone.check.${action.item}`);
    case 'radio':
      return state.radio ? no() : yes({ radio: true });
    case 'battery': {
      const on = action.on === true;
      if (on === state.battery) return no();
      if (!on) return state.alt ? no('drone.hint.land-first') : yes({ battery: false });
      if (mounted(state) && !state.field) return no(`drone.hint.${state.motors ? 'field' : 'props-on'}`);
      if (!state.radio) return no('drone.hint.radio-first');
      return yes({ battery: true });
    }
    case 'motors':
      if (mounted(state)) return no('drone.hint.props-on');
      if (!state.battery) return no('drone.hint.no-power');
      return yes({ motors: true }, 'drone.check.motors');
    case 'field':
      return state.field ? no() : yes({ field: true }, 'drone.check.field');
    case 'fly': {
      if (!state.field) return no('drone.hint.field');
      if (!propsRight(state)) return no('drone.hint.wrong-spin');
      if (!state.battery) return no('drone.hint.no-power');
      const result = fly(state, String(action.command));
      if (result.problem) return no(`drone.hint.${result.problem}`);
      return yes({
        ...result.at,
        turned: state.turned || action.command === 'left' || action.command === 'right',
        moved: state.moved || action.command === 'forward',
      });
    }
    case 'add': {
      const command = String(action.command);
      if (!(COMMANDS as readonly string[]).includes(command)) return no();
      if (state.program.length >= MAX_PROGRAM) return no('drone.hint.long');
      return yes({ program: [...state.program, command], ran: false, failedAt: -1 });
    }
    case 'remove':
      if (state.program.length === 0) return no();
      return yes({ program: state.program.slice(0, -1), ran: false, failedAt: -1 });
    case 'run': {
      if (!state.field) return no('drone.hint.field');
      if (!propsRight(state)) return no('drone.hint.wrong-spin');
      if (!state.battery) return no('drone.hint.no-power');
      if (state.program.length === 0) return no('drone.hint.no-program');
      const route = execute(state.program);
      const end = route.path.at(-1)!;
      const done = route.failedAt < 0 && onPad(end) && route.gate;
      const short = !route.gate ? 'drone.hint.no-gate' : 'drone.hint.no-pad';
      return yes(
        { ...end, ran: true, failedAt: route.failedAt, gate: route.gate },
        route.problem ? `drone.hint.${route.problem}` : done ? undefined : short,
      );
    }
    default:
      return no();
  }
}

const GOALS: Record<string, (state: DroneState) => boolean> = {
  signal: (s) => s.signal >= SIGNAL.length,
  power: (s) => s.power >= POWER.length,
  mounted: propsRight,
  stripped: (s) => !mounted(s) && !s.battery,
  frame: (s) => s.frame,
  bench: (s) => !mounted(s) && s.frame && s.cell,
  radio: (s) => s.radio,
  powered: (s) => s.radio && s.battery,
  motors: (s) => s.motors,
  unplugged: (s) => !s.battery,
  field: (s) => s.field,
  turned: (s) => s.turned,
  moved: (s) => s.turned && s.moved,
  ready: (s) => propsRight(s) && !s.battery && s.motors,
  airborne: (s) => s.alt > 0,
  hopped: (s) => s.turned && s.moved && s.alt === 0,
  route: (s) => s.ran && s.failedAt < 0 && s.gate && onPad(s),
};

export default {
  id: 'drone-build',
  version: 1,
  goalIds: Object.keys(GOALS),
  initial: (): DroneState => ({
    ...START,
    signal: 0,
    power: 0,
    props: { fl: '', fr: '', rl: '', rr: '' },
    frame: false,
    cell: false,
    radio: false,
    battery: false,
    motors: false,
    field: false,
    turned: false,
    moved: false,
    program: [],
    ran: false,
    failedAt: -1,
    gate: false,
  }),
  apply,
  check(state: DroneState, goalId: Id) {
    return { reached: GOALS[goalId]?.(state) ?? false, feedbackKeys: [] };
  },
} satisfies Simulation<DroneState>;
