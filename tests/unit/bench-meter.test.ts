import { describe, expect, test } from 'vitest';
import {
  actionFor,
  actionTargets,
  FULL_SCALE,
  KETTLE_WH,
  lampWh,
  needleAngle,
  power,
  type Touch,
} from '../../src/activities/meter/logic';
import meter, { type MeterState } from '../../src/simulation/meter';
import texts from '../../src/content/texts/it/bench-meter';

const start: MeterState = {
  ...meter.initial(),
  appliances: [
    { id: 'led', watts: 10 },
    { id: 'portatile', watts: 50 },
    { id: 'bollitore', watts: 2000 },
    { id: 'forno', watts: 2000 },
  ],
};

/** Tocca le cose in ordine, come farebbe chi gioca. */
const touch = (from: MeterState, ...picks: Touch[]) =>
  picks.reduce<MeterState>((state, pick) => meter.apply(state, actionFor(pick, state)).state, from);

describe('banco del contatore', () => {
  test('la spina attacca se è fuori e stacca se è dentro', () => {
    expect(actionFor({ plug: 'led' }, start)).toEqual({ type: 'plug', id: 'led' });
    const lit = touch(start, { plug: 'led' });
    expect(actionFor({ plug: 'led' }, lit)).toEqual({ type: 'unplug', id: 'led' });
  });

  test('levetta, ore e colonna diventano le azioni della simulazione', () => {
    expect(actionFor({ lever: true }, start)).toEqual({ type: 'reset' });
    expect(actionFor({ hours: 5 }, start)).toEqual({ type: 'hours', value: 5 });
    expect([1, 5, 10].map((hours) => actionFor({ column: 'lamp' }, { ...start, hours }).value)).toEqual([
      5, 10, 1,
    ]);
  });

  test('toccando il banco si raggiungono i cinque traguardi', () => {
    const lit = touch(start, { plug: 'led' });
    expect(meter.check(lit, 'lit').reached).toBe(true);
    const boil = touch(lit, { plug: 'bollitore' });
    expect(power(boil)).toBe(2010);
    const off = touch(boil, { plug: 'forno' });
    expect(meter.check(off, 'tripped').reached).toBe(true);
    expect(power(off)).toBe(0);
    const back = touch(off, { plug: 'forno' }, { lever: true });
    expect(meter.check(back, 'restored').reached).toBe(true);
    const equal = touch(back, { column: 'lamp' }, { column: 'lamp' });
    expect(meter.check(equal, 'equal').reached).toBe(true);
    expect(lampWh(equal)).toBe(KETTLE_WH);
  });

  test('l’ago cresce verso destra e non esce dal quadrante', () => {
    expect(needleAngle(0)).toBeGreaterThan(needleAngle(3000));
    expect(needleAngle(3000)).toBeGreaterThan(needleAngle(4010));
    expect(needleAngle(9000)).toBe(needleAngle(FULL_SCALE));
  });

  test('la dimostrazione indica il tasto giusto', () => {
    expect(actionTargets({ type: 'unplug', id: 'forno' })).toEqual(['unplug-forno']);
    expect(actionTargets({ type: 'reset' })).toEqual(['reset']);
    expect(actionTargets({ type: 'hours', value: 10 })).toEqual(['hours-10']);
  });

  test('ogni apparecchio ha il suo nome', () => {
    for (const { id } of start.appliances) expect(texts).toHaveProperty([`bench.meter.appliance.${id}`]);
  });
});
