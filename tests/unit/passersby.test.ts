import { describe, expect, it } from 'vitest';
import { onRound, ROUNDS } from '../../src/world/campus/passersby';

describe('chi passa nella piazza', () => {
  it('davanti al Garage resta lontano dai vetri', () => {
    // I vetri davanti stanno a z ≈ -18,6; il retro ha i suoi a z ≈ -29.
    for (const round of ROUNDS.filter((r) => r.z > -18))
      for (let s = 0; s < 80; s += 0.25) expect(onRound(round, s)[1]).toBeGreaterThan(-6.6);
  });

  for (const along of ['x', 'z'] as const)
    it(`cammina senza salti e guarda dove va (${along})`, () => {
      const round = { x: 2, z: -3, straight: 6, radius: 1, along, speed: 1, start: 0 };
      for (let s = 0; s < 30; s += 0.05) {
        const [x, z, heading] = onRound(round, s);
        const [nx, nz] = onRound(round, s + 0.05);
        expect(Math.hypot(nx - x, nz - z)).toBeCloseTo(0.05, 2);
        const ahead = Math.sin(heading) * (nx - x) + Math.cos(heading) * (nz - z);
        expect(ahead).toBeGreaterThan(0.045);
      }
    });
});
