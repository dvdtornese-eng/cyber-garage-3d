// La stampa 3D di un gancio per le cuffie: taglio a strati, scelte, avvio e due difetti da correggere.

import type { Id, SimAction, SimResult, Simulation } from '../../contracts';

/** Strati del pezzo cresciuto sul piatto, i più in alto sono il braccio che sporge. */
export const LAYERS = 20;

export const HEIGHTS = {
  fine: { millimetres: 0.1, minutes: 300 },
  medium: { millimetres: 0.2, minutes: 150 },
  coarse: { millimetres: 0.3, minutes: 100 },
} as const;
export type Height = keyof typeof HEIGHTS;

export const INFILLS = { none: 0, light: 20, full: 100 } as const;
export type Infill = keyof typeof INFILLS;

export const SPOTS = ['corners', 'gap', 'top'] as const;
export type Spot = (typeof SPOTS)[number];
export type Defect = 'warp' | 'strings';
export const FIXES: Record<Defect, readonly string[]> = {
  warp: ['faster', 'bed', 'infill'],
  strings: ['bed', 'cooler', 'height'],
};
const PLACE: Record<Defect, Spot> = { warp: 'corners', strings: 'gap' };
const CURE: Record<Defect, string> = { warp: 'bed', strings: 'cooler' };

export type PrintState = {
  sliced: boolean;
  /** Strati visibili nell'anteprima. */
  layer: number;
  height: Height | '';
  infill: Infill | '';
  supports: boolean;
  clean: boolean;
  loaded: boolean;
  started: boolean;
  cooled: boolean;
  removed: boolean;
  /** Difetti trovati e corretti. */
  spotted: Defect | '';
  warp: boolean;
  strings: boolean;
};

/** Il difetto che si sta studiando: prima gli angoli, poi i fili. */
export const current = (state: PrintState): Defect => (state.warp ? 'strings' : 'warp');

function apply(state: PrintState, action: SimAction): SimResult<PrintState> {
  const no = (feedbackKey?: string): SimResult<PrintState> => ({
    state,
    accepted: false,
    ...(feedbackKey && { feedbackKey }),
  });
  const yes = (change: Partial<PrintState>, feedbackKey?: string): SimResult<PrintState> => ({
    state: { ...state, ...change },
    accepted: true,
    ...(feedbackKey && { feedbackKey }),
  });

  switch (action.type) {
    case 'slice':
      return state.sliced ? no() : yes({ sliced: true, layer: 1 });
    case 'view': {
      if (!state.sliced) return no('print.hint.not-sliced');
      const layer = Math.round(Number(action.layer));
      if (!(layer >= 1 && layer <= LAYERS) || layer === state.layer) return no();
      return yes({ layer });
    }
    case 'height': {
      const height = String(action.value) as Height;
      if (!(height in HEIGHTS)) return no();
      return yes({ height }, `print.height.${height}`);
    }
    case 'infill': {
      const infill = String(action.value) as Infill;
      if (!(infill in INFILLS)) return no();
      return yes({ infill }, `print.infill.${infill}`);
    }
    case 'supports': {
      const supports = action.on === true;
      return yes({ supports }, `print.supports.${supports ? 'on' : 'off'}`);
    }
    case 'clean':
      return state.clean ? no() : yes({ clean: true });
    case 'load':
      return state.loaded ? no() : yes({ loaded: true });
    case 'start':
      if (state.started) return no();
      if (!state.clean) return no('print.hint.dirty');
      if (!state.loaded) return no('print.hint.empty');
      return yes({ started: true });
    case 'cool':
      return !state.started || state.cooled ? no() : yes({ cooled: true });
    case 'take':
      if (!state.started || state.removed) return no();
      return state.cooled ? yes({ removed: true }) : no('print.hint.hot');
    case 'spot': {
      const defect = current(state);
      if (state[defect]) return no();
      if (action.where !== PLACE[defect]) return no(`print.hint.look-${defect}`);
      return yes({ spotted: defect }, `print.found.${defect}`);
    }
    case 'fix': {
      const defect = current(state);
      if (state[defect]) return no();
      if (state.spotted !== defect) return no('print.hint.spot-first');
      const how = String(action.how);
      if (!FIXES[defect].includes(how)) return no();
      if (how !== CURE[defect]) return no(`print.hint.${defect}-${how}`);
      return yes({ [defect]: true }, `print.fixed.${defect}`);
    }
    default:
      return no();
  }
}

const GOALS: Record<string, (state: PrintState) => boolean> = {
  sliced: (s) => s.sliced && s.layer === LAYERS,
  height: (s) => s.height === 'medium',
  infill: (s) => s.infill === 'light',
  supports: (s) => s.supports,
  ready: (s) => s.clean && s.loaded,
  printed: (s) => s.started,
  removed: (s) => s.removed,
  'warp-found': (s) => s.spotted === 'warp' || s.warp,
  warp: (s) => s.warp,
  'strings-found': (s) => s.spotted === 'strings' || s.strings,
  strings: (s) => s.strings,
};

export default {
  id: 'print-3d',
  version: 1,
  goalIds: Object.keys(GOALS),
  initial: (): PrintState => ({
    sliced: false,
    layer: LAYERS,
    height: '',
    infill: '',
    supports: false,
    clean: false,
    loaded: false,
    started: false,
    cooled: false,
    removed: false,
    spotted: '',
    warp: false,
    strings: false,
  }),
  apply,
  check(state: PrintState, goalId: Id) {
    return { reached: GOALS[goalId]?.(state) ?? false, feedbackKeys: [] };
  },
} satisfies Simulation<PrintState>;
