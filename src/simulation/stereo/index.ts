// Banco «Visore»: due telecamere, due immagini, e il rilievo che nasce dal confronto.
// Le forme arrivano dall'attività (`setup`); qui ci sono solo le regole.

import type { Id, SimAction, SimResult, Simulation, TextKey } from '../../contracts';

export type StereoEye = 'left' | 'right';
export type StereoObject = { id: Id; nome: string; distance: number };

export type StereoState = {
  view: StereoEye | 'both';
  /** Occhi con cui si è già guardato da soli. */
  eyes: StereoEye[];
  picked: string;
  /** Distanza fra le telecamere, in millimetri. */
  sep: number;
  /** Si è già visto il mondo piatto. */
  sawFlat: boolean;
  objects: StereoObject[];
};

const GOALS = ['looked', 'nearest', 'flat', 'depth'] as const;
type Goal = (typeof GOALS)[number];

const SEPARATIONS: readonly number[] = [0, 63, 200];
const EYE_DISTANCE = 63;
const NEAREST = 'cubo';
/** Spostamento di una forma a distanza 1 con le telecamere distanti come due occhi (unità di scena). */
const SHIFT = 0.3;

const MISSING: Record<Goal, TextKey> = {
  looked: 'sim.stereo.look-both',
  nearest: 'sim.stereo.pick-near',
  flat: 'sim.stereo.to-zero',
  depth: 'sim.stereo.to-eyes',
};

/** Spostamento orizzontale di una forma sullo schermetto di un occhio. */
export const eyeShift = (sep: number, distance: number, eye: StereoEye): number =>
  ((eye === 'left' ? 1 : -1) * (SHIFT * (sep / EYE_DISTANCE))) / distance / 2;

const yes = (state: StereoState, feedbackKey?: TextKey): SimResult<StereoState> => ({
  state,
  accepted: true,
  ...(feedbackKey && { feedbackKey }),
});

const no = (state: StereoState, feedbackKey: TextKey = 'sim.stereo.invalid'): SimResult<StereoState> => ({
  state,
  accepted: false,
  feedbackKey,
});

const stereo: Simulation<StereoState> = {
  id: 'stereo',
  version: 1,
  goalIds: GOALS,
  initial: () => ({ view: 'both', eyes: [], picked: '', sep: EYE_DISTANCE, sawFlat: false, objects: [] }),
  apply(state, action: SimAction) {
    const { type, value, id } = action;
    if (type === 'eye') {
      if (value === 'both') return yes({ ...state, view: value });
      const eye = value === 'left' ? 'left' : value === 'right' ? 'right' : null;
      if (!eye) return no(state);
      const eyes: StereoEye[] = state.eyes.includes(eye) ? state.eyes : [...state.eyes, eye];
      return yes({ ...state, view: eye, eyes });
    }
    if (type === 'pick') {
      if (id === NEAREST) return yes({ ...state, picked: id });
      return no(state, state.objects.some((object) => object.id === id) ? 'sim.stereo.far' : undefined);
    }
    if (type !== 'separation' || typeof value !== 'number' || !SEPARATIONS.includes(value)) return no(state);
    const next = { ...state, sep: value, sawFlat: state.sawFlat || value === 0 };
    if (value === 0) return yes(next, 'sim.stereo.flat');
    return yes(next, value > EYE_DISTANCE ? 'sim.stereo.wide' : undefined);
  },
  check(state, goalId) {
    const goal = GOALS.find((candidate) => candidate === goalId);
    const reached =
      goal === 'looked'
        ? state.eyes.includes('left') && state.eyes.includes('right')
        : goal === 'nearest'
          ? state.picked === NEAREST
          : goal === 'flat'
            ? state.sep === 0
            : goal === 'depth' && state.sep === EYE_DISTANCE && state.sawFlat;
    return { reached, feedbackKeys: reached ? [] : [goal ? MISSING[goal] : 'sim.stereo.invalid'] };
  },
};

export default stereo;
