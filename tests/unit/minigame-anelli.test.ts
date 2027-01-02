import { describe, expect, it } from 'vitest';
import {
  ALLOWED,
  createFlight,
  depth,
  FAR,
  fly,
  heightAt,
  LEVELS,
  NEAR,
  pull,
  ringsOf,
  until,
  windAt,
  won,
  type Flight,
  CALM_PACE,
} from '../../src/minigames/anelli-in-volo/logic';

type Pilot = (flight: Flight) => { z: number; y: number };

/** Vola un livello a 30 fotogrammi al secondo. */
function run(level: number, pilot: Pilot): Flight {
  const flight = createFlight(level);
  for (let i = 0; i < 3000 && !flight.over; i++) fly(flight, pilot(flight), 1 / 30);
  return flight;
}

/** Chi pilota bene: guarda il prossimo anello dopo un attimo, anticipa quelli che si muovono e l'aria. */
function good(reaction: number): Pilot {
  let seen = 0;
  let since = 0;
  let aim = { z: 0, y: 1.8 };
  return (flight) => {
    if (flight.next !== seen) {
      seen = flight.next;
      since = flight.t;
    }
    const ring = flight.rings[flight.next];
    if (ring && flight.t - since >= reaction) {
      const w = pull(flight.level);
      aim = {
        z: ring.z - windAt(flight.level, flight.t) / (w * w),
        y: heightAt(ring, flight.t + until(flight)),
      };
    }
    return aim;
  };
}

describe('Anelli in volo', () => {
  it('sei livelli come da scheda: più anelli, più stretti, un drone più pigro', () => {
    expect(LEVELS.map(({ rings }) => rings)).toEqual([5, 6, 7, 8, 9, 10]);
    expect(LEVELS.map(({ width }) => width)).toEqual([1.2, 1, 1, 0.85, 0.85, 0.75]);
    expect(LEVELS.map(({ delay }) => delay)).toEqual([0.25, 0.3, 0.3, 0.35, 0.35, 0.4]);
  });

  it('gli anelli stanno nella gabbia, lontani quanto basta l’uno dall’altro', () => {
    LEVELS.forEach((level, n) => {
      const rings = ringsOf(n);
      expect(rings).toHaveLength(level.rings);
      let last = { z: 0, y: 1.8 };
      for (const [i, ring] of rings.entries()) {
        const away = Math.hypot(ring.z - last.z, ring.y - last.y);
        expect(away).toBeGreaterThanOrEqual(i ? 0.85 : 0.55);
        expect(away).toBeLessThanOrEqual(1.6);
        expect(ring.x).toBeGreaterThanOrEqual(NEAR);
        expect(ring.x).toBeLessThanOrEqual(FAR);
        last = ring;
      }
    });
    expect(depth(0)).toBe(NEAR);
    expect(depth(FAR - NEAR)).toBeCloseTo(FAR);
    expect(depth(2 * (FAR - NEAR))).toBeCloseTo(NEAR);
  });

  it('chi guarda l’anello e reagisce in quattro decimi li prende tutti', () => {
    LEVELS.forEach((_, n) => {
      for (const reaction of [0.1, 0.4]) {
        const flight = run(n, good(reaction));
        expect([n + 1, flight.misses]).toEqual([n + 1, 0]);
        expect(won(flight)).toBe(true);
        expect(flight.best).toBe(flight.rings.length);
      }
    });
  });

  it('stando fermi in mezzo si perde, in tutti i livelli', () => {
    LEVELS.forEach((_, n) => {
      const flight = run(n, () => ({ z: 0, y: 1.8 }));
      expect([n + 1, won(flight)]).toEqual([n + 1, false]);
      expect(flight.misses).toBe(ALLOWED + 1);
    });
  });

  it('con l’aria puntare l’anello non basta: bisogna puntare controvento', () => {
    for (const n of [3, 5]) {
      const naive = run(n, (flight) => {
        const ring = flight.rings[flight.next] ?? flight.rings[0]!;
        return { z: ring.z, y: ring.y };
      });
      expect(naive.misses).toBeGreaterThan(0);
    }
  });

  it('senza andare avanti non si incontra nessun anello', () => {
    const flight = createFlight(0);
    for (let i = 0; i < 300; i++) fly(flight, { z: 1.5, y: 3 }, 1 / 30, 0);
    expect(flight.s).toBe(0);
    expect(flight.next).toBe(0);
    expect(flight.z).toBeCloseTo(1.5, 2);
  });

  it('con «Più lento» il drone va avanti da solo, solo più piano', () => {
    const normal = createFlight(0);
    const slow = createFlight(0);
    for (let i = 0; i < 60; i++) {
      fly(normal, { z: 0, y: 1.8 }, 1 / 30);
      fly(slow, { z: 0, y: 1.8 }, 1 / 30, CALM_PACE);
    }
    expect(slow.s).toBeGreaterThan(0);
    expect(slow.s).toBeCloseTo(normal.s * CALM_PACE, 5);
  });
});
