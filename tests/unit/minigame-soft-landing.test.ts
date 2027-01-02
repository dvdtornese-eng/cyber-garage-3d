import { describe, expect, it } from 'vitest';
import {
  createAttempts,
  descent,
  LEVELS,
  padAt,
  step,
  takeoff,
  TREE,
  type Attempt,
  type Flight,
  type LandingLevel,
  type Outcome,
} from '../../src/minigames/soft-landing/logic';

/** Un pilota con un tasto solo, che decide ogni 0,2 secondi. */
function fly(level: LandingLevel, attempt: Attempt): { outcome: Outcome; flight: Flight } {
  const flight = takeoff(level);
  let outcome: Outcome = 'flying';
  let thrust = false;
  for (let frame = 0; outcome === 'flying' && frame < 60 * 30; frame++) {
    if (frame % 12 === 0) {
      const aim = padAt(level, attempt, flight.time + 1);
      const time = Math.max(0.5, (aim - flight.x) / 8);
      const clearTree = level.tree && flight.x < TREE.to;
      const cruising = !level.tree && flight.x < aim - 24;
      const height = clearTree ? 23 : cruising ? 20 : 0;
      const wanted =
        clearTree || cruising
          ? Math.max(-level.maxDown * 0.8, Math.min(6, (height - flight.y) * 0.8))
          : -Math.max(2, Math.min(level.maxDown * 0.72, (flight.y / time) * 1.25));
      thrust = flight.vy < wanted + (thrust ? 1.4 : -1.4);
    }
    outcome = step(flight, level, attempt, thrust);
  }
  return { outcome, flight };
}

const LEVEL = LEVELS.map((level, i) => [i + 1, level] as const);

describe('Atterra sul punto', () => {
  it.each(LEVEL)('livello %i: un pilota semplice atterra', (_, level) => {
    const next = createAttempts(5);
    const all = Array.from({ length: 60 }, () => fly(level, next()));
    const landed = all.filter((r) => r.outcome === 'landed');
    expect(landed.length).toBeGreaterThanOrEqual(6);
  });

  it('lo stesso seme dà le stesse piazzole', () => {
    const a = createAttempts(3);
    const b = createAttempts(3);
    expect([a(), a()]).toEqual([b(), b()]);
  });

  it('senza spinta si cade troppo forte', () => {
    const level = LEVELS[0]!;
    const attempt = createAttempts(1)();
    const flight = takeoff(level);
    let outcome: Outcome = 'flying';
    while (outcome === 'flying') outcome = step(flight, level, attempt, false);
    expect(outcome).toBe('hard');
  });

  it('la pila finisce', () => {
    const level = LEVELS[5]!;
    const attempt = createAttempts(1)();
    const flight = takeoff(level);
    for (let i = 0; i < 60 * 7; i++) step(flight, level, attempt, true);
    expect(flight.fuel).toBeLessThanOrEqual(0);
  });

  it('la luce è verde piano, arancione quasi al limite, rossa quando si romperebbe', () => {
    const level = LEVELS[0]!;
    expect(descent(level, 3)).toBe('soft');
    expect(descent(level, -level.maxDown * 0.5)).toBe('soft');
    expect(descent(level, -level.maxDown)).toBe('near');
    expect(descent(level, -level.maxDown - 0.1)).toBe('hard');
  });
});
