// Un giorno nel quartiere in miniatura: il sole e il vento danno corrente quando vogliono loro, la batteria la tiene da
// parte, e le macchine si possono accendere quando conviene. Ore da 6 a 24, energia in unità (una lampadina del plastico).

import { seeded } from '../shell/random';

export type MachineId = 'oven' | 'laundry' | 'pump' | 'tram';

/** Quanto consuma ogni macchina e per quante ore deve lavorare. */
export const MACHINES: Readonly<Record<MachineId, { power: number; hours: number }>> = {
  oven: { power: 4, hours: 2 },
  laundry: { power: 3, hours: 2 },
  pump: { power: 2, hours: 3 },
  tram: { power: 5, hours: 1.5 },
};

export interface Rules {
  machines: readonly MachineId[];
  /** Quanto tiene la batteria. */
  battery: number;
  clouds: number;
  wind: boolean;
  /** Il pane serve entro quest'ora. */
  breadBy: number | null;
}

export const LEVELS: readonly Rules[] = [
  { machines: ['oven'], battery: 26, clouds: 0, wind: false, breadBy: null },
  { machines: ['oven', 'laundry'], battery: 26, clouds: 0, wind: false, breadBy: null },
  { machines: ['oven', 'laundry', 'pump'], battery: 25, clouds: 2, wind: false, breadBy: null },
  { machines: ['oven', 'laundry', 'tram'], battery: 24, clouds: 2, wind: true, breadBy: null },
  { machines: ['oven', 'laundry', 'tram'], battery: 23, clouds: 2, wind: true, breadBy: 14 },
  { machines: ['oven', 'laundry', 'pump', 'tram'], battery: 23, clouds: 3, wind: true, breadBy: 14 },
];

export const DAWN = 6;
export const NIGHT = 24;
/** Secondi per un'ora del plastico; senza fretta, il doppio. */
export const HOUR = 3.4;
/** Ore al buio che il quartiere sopporta in tutto. */
export const PATIENCE = 1;
/** Quanto si perde a mettere da parte. */
const KEPT = 0.9;
const CLOUD = { wide: 0.9, left: 0.2 };
/** Il sole a mezzogiorno. */
const NOON = 12;

export interface Machine {
  id: MachineId;
  on: boolean;
  /** Ore di lavoro fatte. */
  done: number;
}

export interface Day {
  hour: number;
  battery: number;
  machines: Machine[];
  /** L'ora in cui ogni nuvola è davanti al sole. */
  clouds: readonly number[];
  gusts: readonly { at: number; strength: number }[];
  /** Ore passate al buio. */
  dark: number;
  /** Energia buttata perché la batteria era piena. */
  wasted: number;
  out: boolean;
}

export function dayAt(rules: Rules, seed: number): Day {
  const random = seeded(seed);
  return {
    hour: DAWN,
    battery: rules.battery * 0.35,
    machines: rules.machines.map((id) => ({ id, on: false, done: 0 })),
    clouds: Array.from({ length: rules.clouds }, (_, i) => 9 + ((i + random() * 0.7) * 7) / rules.clouds),
    gusts: rules.wind
      ? Array.from({ length: 4 }, (_, i) => ({
          at: 7.5 + i * 4.4 + random() * 2.4,
          strength: 3 + random() * 2,
        }))
      : [],
    dark: 0,
    wasted: 0,
    out: false,
  };
}

/** Quanto copre la nuvola più vicina, da 0 a 1. */
export function cover(day: Day, hour = day.hour): number {
  let most = 0;
  for (const at of day.clouds) most = Math.max(most, 1 - Math.abs(hour - at) / CLOUD.wide);
  return Math.min(1, Math.max(0, most) * 2);
}

export const sunAt = (day: Day, hour = day.hour): number =>
  Math.max(0, Math.sin(((hour - DAWN) / 12) * Math.PI)) * NOON * (1 - cover(day, hour) * (1 - CLOUD.left));

export function windAt(day: Day, hour = day.hour): number {
  let sum = 0;
  for (const { at, strength } of day.gusts) sum += strength * Math.exp(-(((hour - at) / 0.9) ** 2));
  return sum;
}

/** Le case: poco di notte, di più a cena. */
export const homesAt = (hour: number): number =>
  hour < 7 ? 1 : hour < 9 ? 2 : hour < 17 ? 2.5 : hour < 18 ? 3 : hour < 23 ? 3.6 : 2;

export const finished = ({ id, done }: Machine): boolean => done >= MACHINES[id].hours;

/** Quanto avanza (sopra zero) o manca adesso, batteria a parte. */
export function balance(day: Day): number {
  let used = homesAt(day.hour);
  for (const machine of day.machines) if (machine.on) used += MACHINES[machine.id].power;
  return sunAt(day) + windAt(day) - used;
}

/** Accende o ferma una macchina. Una che ha finito resta ferma. */
export function toggle(day: Day, index: number): boolean {
  const machine = day.machines[index];
  if (!machine || finished(machine)) return false;
  machine.on = !machine.on;
  return true;
}

export type Event = 'none' | 'done' | 'out' | 'back' | 'dark' | 'bread' | 'unfinished' | 'won';

/** Va avanti di `hours`, poco alla volta. */
export function step(day: Day, rules: Rules, hours: number): Event {
  const extra = balance(day);
  day.hour += hours;
  let event: Event = 'none';
  const before = day.out;
  if (extra >= 0) {
    const room = rules.battery - day.battery;
    day.battery += Math.min(room, extra * KEPT * hours);
    day.wasted += Math.max(0, extra * KEPT * hours - room);
    day.out = false;
  } else {
    day.battery = Math.max(0, day.battery + extra * hours);
    day.out = day.battery === 0;
  }
  if (day.out) day.dark += hours;
  if (day.out !== before) event = day.out ? 'out' : 'back';
  for (const machine of day.machines) {
    if (!machine.on || day.out) continue;
    machine.done += hours;
    if (finished(machine)) {
      machine.on = false;
      event = 'done';
    }
  }
  if (day.dark > PATIENCE) return 'dark';
  const oven = day.machines.find(({ id }) => id === 'oven');
  if (rules.breadBy !== null && oven && !finished(oven) && day.hour >= rules.breadBy) return 'bread';
  if (day.hour >= NIGHT) return day.machines.every(finished) ? 'won' : 'unfinished';
  return event;
}
