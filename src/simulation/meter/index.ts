// Banco «Contatore»: si attaccano e staccano apparecchi; se insieme chiedono troppo, il contatore stacca.
// Apparecchi e limite arrivano dall'attività (`setup`); qui ci sono solo le regole.

import type { SimAction, SimResult, Simulation, TextKey } from '../../contracts';

export type MeterState = {
  appliances: { id: string; watts: number; nome?: string }[];
  /** Watt oltre i quali il contatore stacca. */
  limit: number;
  plugged: string[];
  tripped: boolean;
  everTripped: boolean;
  /** Ore in cui la lampadina resta accesa. */
  hours: number;
};

const GOALS = ['lit', 'boil', 'tripped', 'restored', 'equal'] as const;
type Goal = (typeof GOALS)[number];

const HOURS: readonly number[] = [1, 5, 10];
const LED_WATTS = 10;
/** Consumo del bollitore: 2000 W per 3 minuti. */
const KETTLE_WH = 100;

/** Per ogni traguardo: quando è raggiunto e cosa dire se manca. */
const goals: Record<Goal, { reached: (state: MeterState) => boolean; missing: TextKey }> = {
  lit: { reached: (s) => s.plugged.includes('led'), missing: 'sim.meter.plug-led' },
  boil: { reached: (s) => s.plugged.includes('bollitore'), missing: 'sim.meter.plug-kettle' },
  tripped: { reached: (s) => s.everTripped, missing: 'sim.meter.not-tripped' },
  restored: { reached: (s) => s.everTripped && !s.tripped, missing: 'sim.meter.not-restored' },
  equal: { reached: (s) => LED_WATTS * s.hours === KETTLE_WH, missing: 'sim.meter.less' },
};

const total = (state: MeterState, plugged: readonly string[]): number =>
  state.appliances.reduce((sum, a) => (plugged.includes(a.id) ? sum + a.watts : sum), 0);

const no = (state: MeterState, feedbackKey: TextKey): SimResult<MeterState> => ({
  state,
  accepted: false,
  feedbackKey,
});

const meter: Simulation<MeterState> = {
  id: 'meter',
  version: 1,
  goalIds: GOALS,
  initial: () => ({
    appliances: [],
    limit: 3000,
    plugged: [],
    tripped: false,
    everTripped: false,
    hours: 1,
  }),
  apply(state, action: SimAction) {
    const { type, id, value } = action;
    if (type === 'plug') {
      if (state.tripped) return no(state, 'sim.meter.first-reset');
      const appliance = state.appliances.find((a) => a.id === id);
      if (!appliance || state.plugged.includes(appliance.id)) return no(state, 'sim.meter.invalid');
      const plugged = [...state.plugged, appliance.id];
      if (total(state, plugged) <= state.limit) return { state: { ...state, plugged }, accepted: true };
      return {
        state: { ...state, plugged, tripped: true, everTripped: true },
        accepted: true,
        feedbackKey: 'sim.meter.tripped',
      };
    }
    // Una spina si può togliere anche a contatore staccato.
    if (type === 'unplug') {
      if (!state.plugged.some((p) => p === id)) return no(state, 'sim.meter.invalid');
      return { state: { ...state, plugged: state.plugged.filter((p) => p !== id) }, accepted: true };
    }
    if (type === 'reset') {
      if (!state.tripped) return no(state, 'sim.meter.already-on');
      if (total(state, state.plugged) > state.limit) return no(state, 'sim.meter.still');
      return { state: { ...state, tripped: false }, accepted: true };
    }
    if (type === 'hours' && typeof value === 'number' && HOURS.includes(value))
      return { state: { ...state, hours: value }, accepted: true };
    return no(state, 'sim.meter.invalid');
  },
  check(state, goalId) {
    const goal = GOALS.find((candidate) => candidate === goalId);
    if (!goal) return { reached: false, feedbackKeys: ['sim.meter.invalid'] };
    const reached = goals[goal].reached(state);
    return { reached, feedbackKeys: reached ? [] : [goals[goal].missing] };
  },
};

export default meter;
