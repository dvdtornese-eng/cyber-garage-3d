import { describe, expect, it } from 'vitest';
import npcs from '../../src/content/texts/it/npcs';
import { canWrite, neonTubes } from '../../src/world/garage/rooms/break/neon';

describe('insegne al neon dell’area pausa', () => {
  it('sanno scrivere ogni lettera dei testi', () => {
    expect(canWrite(npcs['room.garage.break.sign'])).toBe(true);
    expect(canWrite(npcs['room.garage.break.menu'])).toBe(true);
  });

  it('piegano dei tubi per ogni lettera', () => {
    expect(neonTubes('PA', 0.3, 0.01).length).toBeGreaterThan(10);
    expect(neonTubes(' ', 0.3, 0.01)).toEqual([]);
  });
});
