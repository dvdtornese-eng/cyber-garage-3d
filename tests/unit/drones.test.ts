import { describe, expect, it } from 'vitest';
import { CAGE } from '../../src/content/rooms/garage-drones';
import { createFlight, flyAt, HOOP_RADIUS, HOOPS, LAP } from '../../src/world/garage/rooms/drones/flight';
import { DONE, missingLayers, TALL, vaseRadius } from '../../src/world/garage/rooms/printing/vase';

/** Colonne e pali di scripts/stanze/droni.py: centro e raggio. */
const COLUMNS = [
  [3.75, -0.1, 0.17],
  [6.35, 0.5, 0.17],
] as const;
const DRONE = 0.45;

describe('volo nella gabbia', () => {
  const flight = createFlight();
  const steps = Array.from({ length: 400 }, (_, i) => {
    const { position, roll } = flyAt((i / 400) * LAP, flight);
    return { ...position, roll };
  });

  it('passa al centro di ogni anello', () => {
    for (const { at } of HOOPS) {
      const near = Math.min(...steps.map(({ x, y, z }) => Math.hypot(x - at[0], y - at[1], z - at[2])));
      expect(near).toBeLessThan(HOOP_RADIUS - DRONE);
    }
  });

  it('non tocca rete, pareti, soffitto né colonne', () => {
    for (const { x, y, z } of steps) {
      expect(x).toBeGreaterThan(CAGE.min[0] + DRONE);
      expect(x).toBeLessThan(CAGE.max[0] - DRONE);
      expect(Math.abs(z)).toBeLessThan(CAGE.max[1] - DRONE);
      expect(y).toBeGreaterThan(1);
      expect(y).toBeLessThan(4);
      for (const [cx, cz, radius] of COLUMNS)
        expect(Math.hypot(x - cx, z - cz)).toBeGreaterThan(radius + DRONE);
    }
  });

  it('torna da dove è partito senza scatti', () => {
    const start = flyAt(0, flight).position.clone();
    expect(flyAt(LAP - 0.01, flight).position.distanceTo(start)).toBeLessThan(0.05);
  });
});

describe('vaso in stampa', () => {
  it('sta nel piatto, e la rete di luce copre solo ciò che manca', () => {
    for (let t = 0; t <= 1; t += 0.05)
      for (let angle = 0; angle < 6.3; angle += 0.1) expect(vaseRadius(t, angle)).toBeLessThan(0.75);
    const { array } = missingLayers().geometry.getAttribute('position');
    const heights = Array.from(array).filter((_, i) => i % 3 === 1);
    expect(Math.min(...heights)).toBeGreaterThan(DONE * TALL);
    expect(Math.max(...heights)).toBeCloseTo(TALL, 1);
  });
});
