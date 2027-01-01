import { describe, expect, it } from 'vitest';
import {
  canStart,
  clean,
  LEVELS,
  lift,
  move,
  SMUDGES,
  startRun,
  STEP,
  wire,
  worst,
} from '../../src/minigames/il-filo-di-pixel/logic';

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

  it('oltre cinque sbavature si riprova, e si sa dove', () => {
    const run = startRun(1, false);
    for (let i = 0; i <= SMUDGES; i++) {
      move(run, [15, 0]);
      move(run, run.wire[run.tip]!);
    }
    expect(run.state).toBe('lost');
    expect(worst(run)!.zone).toBe('right');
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
