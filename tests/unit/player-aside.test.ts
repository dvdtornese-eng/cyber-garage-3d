import { describe, expect, it } from 'vitest';
import { aside, ELBOW } from '../../src/player/logic/aside';

const anywhere = () => true;

describe('arrivare dove sta già qualcuno', () => {
  it('senza nessuno vicino si resta dove si è', () => {
    const point = { x: 1, z: 2 };
    expect(aside(point, 0, [[3, 0, 2]], anywhere)).toBe(false);
    expect(point).toEqual({ x: 1, z: 2 });
  });

  it('ci si mette di fianco, rispetto a dove si guarda', () => {
    const point = { x: 0, z: 0 };
    // Si guarda verso +X: di fianco vuol dire lungo Z.
    expect(aside(point, Math.PI / 2, [[0.1, 0, 0]], anywhere)).toBe(true);
    expect(point.x).toBeCloseTo(0);
    expect(Math.abs(point.z)).toBeGreaterThanOrEqual(ELBOW);
  });

  it('salta i posti occupati da muri, arredi o da un’altra persona', () => {
    const point = { x: 0, z: 0 };
    const people = [
      [0, 0, 0],
      [-0.7, 0, 0],
    ] as [number, number, number][];
    expect(aside(point, 0, people, (x) => x < 0.5)).toBe(true);
    expect(point.x).toBeLessThan(0.5);
    for (const [x, , z] of people) expect(Math.hypot(point.x - x, point.z - z)).toBeGreaterThanOrEqual(ELBOW);
  });

  it('se non c’è posto non si sposta', () => {
    const point = { x: 0, z: 0 };
    expect(aside(point, 0, [[0, 0, 0]], () => false)).toBe(false);
    expect(point).toEqual({ x: 0, z: 0 });
  });
});
