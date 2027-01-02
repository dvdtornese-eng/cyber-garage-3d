import { describe, expect, it } from 'vitest';
import {
  alongDrain,
  course,
  LEG,
  LEVELS,
  press,
  release,
  startRun,
  takeoffFor,
  tickRun,
  TURN,
  WEST,
  type Course,
} from '../../src/minigames/salta-la-canalina/logic';
import { followDrain } from '../../src/world/campus/hunts';

const FRAME = 1 / 60;

/** Gioca un percorso: `wants` dice a ogni fotogramma se il tasto è giù. */
function play(run: Course, wants: (time: number, distance: number, next: number) => boolean, from = 0) {
  const state = startRun(run, from);
  let down = false;
  for (let time = 0; time < 400 && !state.sitting && !state.arrived; time += FRAME) {
    const now = wants(time, state.distance, state.next);
    if (now && !down) press(state);
    if (!now && down) release(state);
    down = now;
    tickRun(run, state, FRAME);
  }
  return state;
}

/** Un colpo solo, al momento giusto per ogni vuoto. */
const timed = (run: Course) => (_: number, distance: number, next: number) => {
  const gap = run.gaps[next];
  if (!gap) return false;
  const off = distance - takeoffFor(gap, run.speed);
  return off >= 0 && off < run.speed * FRAME * 2;
};

describe('salta la canalina', () => {
  it('ogni livello si finisce senza inciampare saltando a tempo, anche senza fretta', () => {
    for (let level = 0; level < LEVELS.length; level++)
      for (const calm of [false, true])
        for (const seed of [1, 2, 3, 77]) {
          const run = course(level, calm, seed);
          const state = play(run, timed(run));
          expect(state.arrived, `livello ${level + 1}`).toBe(true);
          expect(state.stumbles, `livello ${level + 1}, seme ${seed}`).toBe(0);
          expect(state.jumps).toBe(run.gaps.length);
        }
  });

  it('senza saltare non si arriva', () => {
    for (let level = 1; level < LEVELS.length; level++) {
      const state = play(course(level, false, 4), () => false);
      expect(state.sitting).toBe(true);
      expect(state.stumbles).toBe(LEVELS[level]!.stumbles + 1);
    }
  });

  it('al primo livello chi sbaglia riprova lo stesso vuoto, senza perdere', () => {
    const run = course(0, false, 4);
    const state = play(run, () => false);
    expect(state.sitting).toBe(false);
    expect(state.arrived).toBe(false);
    expect(state.next).toBe(0);
    expect(state.stumbles).toBeGreaterThan(LEVELS[0]!.stumbles);
    // Dal punto a cui si torna, il salto giusto si fa ancora.
    const after = { ...state };
    for (let time = 0; time < 200 && !after.arrived; time += FRAME) {
      if (timed(run)(time, after.distance, after.next)) press(after);
      else release(after);
      tickRun(run, after, FRAME);
    }
    expect(after.arrived).toBe(true);
  });

  it('saltare a raffica non basta', () => {
    for (let level = 1; level < LEVELS.length; level++)
      for (const every of [0.2, 0.45, 0.9]) {
        let won = 0;
        for (let seed = 1; seed <= 12; seed++) {
          const run = course(level, false, seed);
          if (play(run, (time) => time % every < every / 2).arrived) won += 1;
        }
        expect(won, `livello ${level + 1}, ogni ${every}`).toBeLessThan(6);
      }
  });

  it('tenendo premuto il salto è più lungo', () => {
    const run = course(0, false, 1);
    const flight = (hold: boolean) => {
      const state = startRun(run);
      press(state);
      if (!hold) release(state);
      let time = 0;
      do {
        tickRun(run, state, FRAME);
        time += FRAME;
      } while (state.air);
      return time;
    };
    expect(flight(false)).toBeCloseTo(0.62, 1);
    expect(flight(true)).toBeCloseTo(0.82, 1);
  });

  it('da metà percorso si riparte senza un vuoto addosso', () => {
    const run = course(2, false, 9);
    const state = startRun(run, run.length / 2);
    expect(run.gaps[state.next]!.start).toBeGreaterThan(run.length / 2 + run.speed);
    expect(play(run, timed(run), run.length / 2).arrived).toBe(true);
  });

  it('nessun vuoto a cavallo di una curva o subito dopo', () => {
    for (let level = 0; level < LEVELS.length; level++)
      for (const seed of [1, 8, 21]) {
        const run = course(level, false, seed);
        for (const gap of run.gaps) {
          const local = gap.start % LEG;
          expect(local + gap.width).toBeLessThan(LEG);
          if (gap.start > LEG) expect(local).toBeGreaterThanOrEqual(LEVELS[level]!.speed * 0.9 - 1e-6);
        }
      }
  });

  it('BYTE va e torna sulla canalina', () => {
    expect(alongDrain(0)).toEqual({ x: WEST, way: 1, leg: 0 });
    expect(alongDrain(LEG + 5)).toEqual({ x: WEST + LEG - 5, way: -1, leg: 1 });
  });

  it('in fondo BYTE si ferma, si volta e non salta', () => {
    const run = course(0, false, 1);
    const state = startRun({ ...run, gaps: [] });
    tickRun({ ...run, gaps: [] }, state, LEG / run.speed + 0.05);
    expect(state.leg).toBe(1);
    expect(state.distance).toBe(LEG);
    expect(state.turn).toBeGreaterThan(0);
    expect(press(state)).toBe(false);
    tickRun({ ...run, gaps: [] }, state, TURN);
    expect(state.turn).toBe(0);
    tickRun({ ...run, gaps: [] }, state, 0.2);
    expect(state.distance).toBeGreaterThan(LEG);
  });

  it('lo stesso seme dà lo stesso percorso', () => {
    expect(course(5, false, 31)).toEqual(course(5, false, 31));
  });
});

describe('la canalina da seguire', () => {
  const walk = (points: [number, number][]) => {
    let from = 0;
    for (const [x, z] of points) {
      const next = followDrain(from, x, z);
      if (next === 'done') return true;
      from = next;
    }
    return false;
  };
  const along = Array.from({ length: 27 }, (_, i): [number, number] => [-9 + i, 8.4]);

  it('vale da un capo all’altro, in tutti e due i versi', () => {
    expect(walk(along)).toBe(true);
    expect(walk([...along].reverse())).toBe(true);
  });

  it('chi si allontana ricomincia', () => {
    expect(walk([...along.slice(0, 10), [1, 11], ...along.slice(10)])).toBe(false);
  });
});
