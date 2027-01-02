import { describe, expect, it } from 'vitest';
import { seeded } from '../../src/minigames/shell/random';
import {
  balance,
  dayAt,
  finished,
  HOUR,
  LEVELS,
  MACHINES,
  step,
  sunAt,
  toggle,
  type Day,
  type Rules,
} from '../../src/minigames/sole-e-vento/logic';

const TICK = 0.02;
const ENDS = ['dark', 'bread', 'unfinished', 'won'] as const;
type End = (typeof ENDS)[number];
const ended = (event: string): event is End => (ENDS as readonly string[]).includes(event);

/** Una persona: guarda la lancetta ogni tanto, accende se ne avanza, ferma se manca e la batteria non è piena. */
function play(rules: Rules, seed: number) {
  const random = seeded(seed);
  const day = dayAt(rules, seed);
  const every = 0.9 + random() * 0.9;
  const careless = random() * 0.12;
  let look = 1 + random();
  for (let time = 0; ; time += TICK * HOUR) {
    const event = step(day, rules, TICK);
    if (ended(event)) return { end: event, day };
    if (time < look) continue;
    look = time + every * (random() < careless ? 3 : 1);
    act(day, rules);
  }
}

/** Una mossa sola per occhiata, come con un dito. */
function act(day: Day, rules: Rules) {
  const extra = balance(day);
  const full = day.battery / rules.battery;
  const last = day.machines.findLastIndex(({ on }) => on);
  if (extra < -1 && full < 0.9 && last >= 0) return toggle(day, last);
  const next = day.machines.findIndex(
    (machine) =>
      !machine.on && !finished(machine) && extra - MACHINES[machine.id].power > (full > 0.8 ? -3 : -0.5),
  );
  if (next >= 0) toggle(day, next);
  return false;
}

const people = 200;
const rate = (rules: Rules) =>
  Array.from({ length: people }, (_, i) => play(rules, i * 61 + 7)).filter(({ end }) => end === 'won')
    .length / people;

describe('Sole e vento', () => {
  it('chi guarda la lancetta vince: sempre all’inizio, spesso alla fine', () => {
    const rates = LEVELS.map(rate);
    expect(rates[0]).toBe(1);
    expect(rates[1]).toBe(1);
    for (const value of rates) expect(value).toBeGreaterThan(0.75);
  });

  it('accendere tutto all’alba o aspettare la sera non funziona', () => {
    const early = (rules: Rules) => {
      const day = dayAt(rules, 5);
      day.machines.forEach((_, i) => toggle(day, i));
      for (;;) {
        const event = step(day, rules, TICK);
        if (ended(event)) return event;
      }
    };
    const late = (rules: Rules) => {
      const day = dayAt(rules, 5);
      for (;;) {
        if (day.hour >= 18) day.machines.forEach((machine, i) => !machine.on && toggle(day, i));
        const event = step(day, rules, TICK);
        if (ended(event)) return event;
      }
    };
    for (const rules of LEVELS.slice(1)) {
      expect(early(rules)).toBe('dark');
      expect(late(rules)).not.toBe('won');
    }
  });

  it('una nuvola davanti al sole toglie quasi tutta la corrente, poi passa', () => {
    const clear = { ...dayAt(LEVELS[2]!, 3), clouds: [] };
    const cloudy = { ...clear, clouds: [11] };
    expect(sunAt(cloudy, 11)).toBeLessThan(sunAt(clear, 11) * 0.3);
    expect(sunAt(cloudy, 12.1)).toBe(sunAt(clear, 12.1));
  });

  it('una macchina che ha finito si ferma da sola e non si riaccende', () => {
    const rules = LEVELS[0]!;
    const day = dayAt(rules, 1);
    while (day.hour < 10) step(day, rules, TICK);
    expect(toggle(day, 0)).toBe(true);
    while (day.hour < 13.5) step(day, rules, TICK);
    expect(day.machines[0]!.on).toBe(false);
    expect(finished(day.machines[0]!)).toBe(true);
    expect(toggle(day, 0)).toBe(false);
  });
});
