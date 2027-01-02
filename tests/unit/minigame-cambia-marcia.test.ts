import { describe, expect, it } from 'vitest';
import {
  FRONT,
  heightAt,
  LEVELS,
  needed,
  ride,
  shift,
  startRide,
  tickRide,
  type Gear,
  type GearState,
  type Ride,
  type Slope,
} from '../../src/minigames/cambia-marcia/logic';

const FRAME = 1 / 60;
/** Quanto si vede davanti alla ruota, e quanto ci mette la mano. */
const SIGHT = 3.5;
const REACTION = 0.2;
const SEEDS = Array.from({ length: 60 }, (_, i) => i * 37 + 1);

type Player = (run: Ride, state: GearState, time: number) => Gear | null;

function play(run: Ride, player: Player) {
  const state = startRide(run);
  for (let time = 0; time < 120 && !state.arrived && !state.lost; time += FRAME) {
    const gear = player(run, state, time);
    if (gear) shift(state, gear);
    tickRide(run, state, FRAME);
  }
  return state;
}

/** Guarda la prossima pendenza quando entra in vista, e dopo un attimo sceglie. */
function reader(read: (slope: Slope) => Gear = needed): Player {
  let seen = -1;
  let at = 0;
  return (run, state, time) => {
    const slope = run.slopes[state.next];
    if (!slope || slope.start - (state.distance + FRONT) > SIGHT) return null;
    if (seen !== state.next) {
      seen = state.next;
      at = time + REACTION;
    }
    return time >= at ? read(slope) : null;
  };
}

const wins = (level: number, player: () => Player) =>
  SEEDS.filter((seed) => play(ride(level, false, seed), player()).arrived).length;

describe('cambia marcia', () => {
  it('chi guarda e sceglie finisce ogni livello senza sbagliare, anche senza fretta', () => {
    for (let level = 0; level < LEVELS.length; level++)
      for (const calm of [false, true])
        for (const seed of SEEDS) {
          const run = ride(level, calm, seed);
          const state = play(run, reader());
          expect(state.arrived, `livello ${level + 1}, seme ${seed}`).toBe(true);
          expect(state.mistakes, `livello ${level + 1}, seme ${seed}`).toBe(0);
          expect(state.right).toBe(LEVELS[level]!.slopes);
          expect(state.time).toBeLessThan(60);
        }
  });

  it('al primo livello non si perde: la bici aspetta la marcia giusta', () => {
    const run = ride(0, false, 5);
    const still = play(run, () => null);
    expect(still.lost || still.arrived).toBe(false);
    expect(still.waiting).toBe(true);
    expect(still.mistakes).toBe(0);
    expect(still.distance + FRONT).toBeCloseTo(run.slopes[0]!.start);
    shift(still, needed(run.slopes[0]!));
    tickRide(run, still, FRAME);
    expect(still.waiting).toBe(false);
    expect(still.on).toBe(0);
  });

  it('senza cambiare non si arriva, e una marcia sola non basta', () => {
    for (let level = 1; level < LEVELS.length; level++) {
      expect(wins(level, () => () => null)).toBe(0);
      for (const gear of [1, 2, 3] as const) expect(wins(level, () => () => gear)).toBe(0);
    }
  });

  it('premere a caso non basta', () => {
    for (let level = 1; level < LEVELS.length; level++)
      for (const every of [0.25, 0.9, 1.7]) {
        let press = 0;
        const won = wins(level, () => (_, __, time) => {
          if (time % every >= FRAME) return null;
          press += 1;
          return ((Math.floor(Math.abs(Math.sin(press * 12.9898) * 43758)) % 3) + 1) as Gear;
        });
        expect(won, `livello ${level + 1}, ogni ${every}`).toBeLessThan(SEEDS.length * 0.25);
      }
  });

  it('dal quinto livello chi non guarda il vento non passa', () => {
    const blind = () => reader((slope) => needed({ kind: slope.kind, wind: 0 }));
    expect(wins(4, blind)).toBe(0);
    expect(wins(5, blind)).toBe(0);
  });

  it('ogni livello ha ciò che promette', () => {
    for (let level = 0; level < LEVELS.length; level++)
      for (const seed of SEEDS) {
        const { slopes, length } = ride(level, false, seed);
        const rules = LEVELS[level]!;
        expect(length).toBeLessThan(41);
        expect(slopes).toHaveLength(rules.slopes);
        expect(slopes.some((slope) => slope.kind === 'rise')).toBe(rules.gentle === true);
        const joined = slopes.filter((s, i) => i && s.start === slopes[i - 1]!.start + slopes[i - 1]!.length);
        expect(joined.length).toBe(rules.joined ?? 0);
        expect(slopes.filter((slope) => slope.hidden).length).toBe(rules.hidden ?? 0);
        expect(slopes.filter((slope) => slope.wind < 0).length).toBe(rules.headwind ?? 0);
        expect(slopes.filter((slope) => slope.wind > 0).length).toBe(rules.tailwind ?? 0);
        for (const slope of slopes) expect(Math.min(slope.from, slope.to)).toBeGreaterThanOrEqual(0);
        for (const slope of slopes) expect(Math.max(slope.from, slope.to)).toBeLessThan(1.7);
      }
  });

  it('sulla pendenza la catena non si sposta: la marcia entra dopo', () => {
    const run = ride(0, false, 1);
    const state = startRide(run);
    shift(state, 1);
    while (state.on < 0) tickRide(run, state, FRAME);
    expect(shift(state, 3)).toBe('queued');
    expect(state.gear).toBe(1);
    while (state.on >= 0) tickRide(run, state, FRAME);
    expect(state.gear).toBe(3);
  });

  it('con la marcia sbagliata le gambe si piantano o frullano', () => {
    const cadence = (gear: Gear, kind: 'climb' | 'drop') => {
      const run = ride(1, false, 3);
      const only = { ...run, allowed: 9, slopes: run.slopes.filter((s) => s.kind === kind).slice(0, 1) };
      const state = startRide(only);
      shift(state, gear);
      let turned = 0;
      let time = 0;
      while (state.on < 0) tickRide(only, state, FRAME);
      while (state.on >= 0) {
        tickRide(only, state, FRAME);
        turned += state.cadence * FRAME;
        time += FRAME;
      }
      return turned / time;
    };
    expect(cadence(3, 'climb')).toBeLessThan(cadence(1, 'climb') * 0.35);
    expect(cadence(1, 'drop')).toBeGreaterThan(cadence(3, 'drop') * 2.5);
  });

  it('il percorso è continuo e lo stesso seme dà lo stesso', () => {
    const run = ride(5, false, 11);
    for (let x = 0; x < run.length; x += 0.05)
      expect(Math.abs(heightAt(run, x + 0.05) - heightAt(run, x))).toBeLessThan(0.03);
    expect(ride(5, false, 11)).toEqual(run);
  });
});
