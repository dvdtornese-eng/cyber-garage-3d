import { describe, expect, it } from 'vitest';
import {
  canStart,
  clean,
  hand,
  LEVELS,
  lift,
  move,
  SMUDGES,
  startRun,
  steer,
  STEP,
  touch,
  wire,
  worst,
} from '../../src/minigames/il-filo-di-pixel/logic';

/** Gioca da tastiera: senza frecce, o correggendo appena ci si scosta dalla linea. */
function keyboard(seed: number, correct: boolean, delta: number) {
  const run = startRun(0, false);
  const state = hand(seed);
  let pen = run.wire[0]!;
  touch(run);
  for (let frame = 0; frame < 6000 && run.state === 'playing'; frame++) {
    let near = run.wire[run.tip]!;
    for (const point of run.wire.slice(Math.max(0, run.tip - 5), run.tip + 8))
      if (Math.hypot(point[0] - pen[0], point[1] - pen[1]) < Math.hypot(near[0] - pen[0], near[1] - pen[1]))
        near = point;
    const off = (d: number) => (correct && Math.abs(d) > run.width * 0.15 ? Math.sign(d) : 0);
    pen = steer(run, state, pen, [off(near[0] - pen[0]), off(near[1] - pen[1])], delta);
    move(run, pen);
  }
  return run;
}

/** Ripassa il filo punto per punto, senza uscire. */
function follow(run: ReturnType<typeof startRun>, until = run.wire.length): void {
  for (let i = run.tip; i < until; i++) move(run, run.wire[i]!);
}

describe('il filo di PIXEL', () => {
  it('ogni disegno ha la lunghezza del livello e sta sul foglio', () => {
    LEVELS.forEach((spec, level) => {
      const points = wire(level);
      expect((points.length - 1) * STEP).toBeGreaterThan(spec.length - 2);
      expect((points.length - 1) * STEP).toBeLessThanOrEqual(spec.length + STEP);
      for (const [x, y] of points) {
        expect(Math.abs(x)).toBeLessThan(12);
        expect(Math.abs(y)).toBeLessThan(8.8);
      }
    });
  });

  it('ripassando il filo si arriva in fondo, anche dove passa sopra sé stesso', () => {
    LEVELS.forEach((_, level) => {
      const run = startRun(level, false);
      follow(run);
      expect(run.state).toBe('won');
      expect(run.smudges).toHaveLength(0);
      expect(clean(run)).toBe(Math.round((run.wire.length - 1) * STEP));
    });
  });

  it('non si salta avanti, e un’uscita tenuta conta una volta', () => {
    const run = startRun(0, false);
    move(run, run.wire.at(-1)!);
    expect(run.state).toBe('playing');
    expect(run.tip).toBeLessThan(10);
    for (let i = 0; i < 20; i++) move(run, [12, 8]);
    expect(run.smudges.length).toBe(1);
  });

  it('dove il filo va e torna sullo stesso tratto si va avanti lo stesso', () => {
    for (let level = 0; level < LEVELS.length; level++) {
      const run = startRun(level, false);
      // Come la mano da tastiera: si punta sempre un poco avanti al filo.
      for (let i = 0; i < 3000 && run.state === 'playing'; i++)
        move(run, run.wire[Math.min(run.wire.length - 1, run.tip + 3)]!);
      expect(run.state, `livello ${level + 1}`).toBe('won');
      expect(run.smudges).toHaveLength(0);
    }
  });

  it('toccare il foglio accanto alla linea non è una sbavatura', () => {
    const run = startRun(5, false);
    touch(run);
    move(run, [run.wire[0]![0] - 0.6, run.wire[0]![1]]);
    expect(run.smudges).toHaveLength(0);
    move(run, run.wire[1]!);
    move(run, [12, 8]);
    expect(run.smudges).toHaveLength(1);
  });

  it('da tastiera il primo livello è facile, ma senza correggere si sbava', () => {
    for (const delta of [1 / 60, 1 / 10])
      for (let seed = 0; seed < 97; seed++) {
        const still = keyboard(seed, false, delta);
        expect(still.state).toBe('won');
        expect(still.smudges.length).toBeGreaterThan(0);
        expect(keyboard(seed, true, delta).smudges.length).toBeLessThanOrEqual(1);
      }
  });

  it('oltre cinque sbavature si riprova, e si sa dove', () => {
    const run = startRun(1, false);
    for (let i = 0; i <= SMUDGES; i++) {
      move(run, [15, 0]);
      move(run, run.wire[run.tip]!);
    }
    expect(run.state).toBe('lost');
    expect(worst(run)!.zone).toBe('right');
  });

  it('il primo disegno non si perde, per quante sbavature si facciano', () => {
    const run = startRun(0, false);
    for (let i = 0; i <= SMUDGES * 2; i++) {
      move(run, [15, 0]);
      move(run, run.wire[run.tip]!);
    }
    expect(run.smudges.length).toBeGreaterThan(SMUDGES);
    expect(run.state).toBe('playing');
  });

  it('solo l’ultimo disegno non permette di staccare, e si riprende dalla punta', () => {
    for (const level of [0, 5]) {
      const run = startRun(level, false);
      follow(run, 40);
      expect(canStart(run, run.wire[0]!)).toBe(false);
      expect(canStart(run, run.wire[run.tip]!)).toBe(true);
      lift(run);
      expect(run.state).toBe(level === 5 ? 'lost' : 'playing');
    }
  });

  it('senza fretta il bordo è largo una volta e mezza', () => {
    expect(startRun(2, true).width).toBeCloseTo(startRun(2, false).width * 1.5);
  });
});
