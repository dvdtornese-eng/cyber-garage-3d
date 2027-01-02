// La parte pura del banco «Contatore»: da ciò che si tocca all'azione della simulazione, e i numeri da mostrare.

import type { SimAction } from '../../contracts';
import type { MeterState } from '../../simulation/meter';

/** Ciò che si può toccare sul banco. */
export type Touch =
  /** Una spina, la sua presa o il suo apparecchio. */
  { plug: string } | { lever: true } | { hours: number } | { column: 'lamp' };

export const HOURS = [1, 5, 10] as const;
export const LED_WATTS = 10;
/** Il bollitore in 3 minuti: 2000 W × 3/60 h. */
export const KETTLE_WH = 100;
/** Fondo scala del contatore. */
export const FULL_SCALE = 4500;

export const actionFor = (pick: Touch, state: MeterState): SimAction => {
  if ('plug' in pick) return { type: state.plugged.includes(pick.plug) ? 'unplug' : 'plug', id: pick.plug };
  if ('lever' in pick) return { type: 'reset' };
  if ('hours' in pick) return { type: 'hours', value: pick.hours };
  // Toccando la colonna si passa al valore dopo, e in cima si ricomincia.
  const next = HOURS[(HOURS.indexOf(state.hours as (typeof HOURS)[number]) + 1) % HOURS.length]!;
  return { type: 'hours', value: next };
};

/** I comandi (e gli oggetti) da indicare mentre la dimostrazione compie un'azione. */
export const actionTargets = (action: SimAction): string[] => {
  if (action.type === 'plug' || action.type === 'unplug') return [`${action.type}-${action.id}`];
  if (action.type === 'hours') return [`hours-${action.value}`];
  return [action.type];
};

/** Somma di ciò che è attaccato, anche a contatore staccato. */
export const requested = (state: MeterState): number =>
  state.appliances.reduce((sum, a) => (state.plugged.includes(a.id) ? sum + a.watts : sum), 0);

/** Potenza che passa adesso. */
export const power = (state: MeterState): number => (state.tripped ? 0 : requested(state));

export const lampWh = (state: MeterState): number => LED_WATTS * state.hours;

/** Angolo dell'ago in radianti: 0 è in alto, i valori crescono verso destra. */
export const needleAngle = (watts: number): number =>
  (0.5 - Math.min(watts, FULL_SCALE) / FULL_SCALE) * ((Math.PI * 4) / 3);
