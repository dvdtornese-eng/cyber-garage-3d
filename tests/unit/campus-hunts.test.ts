import { describe, expect, it } from 'vitest';
import { layout } from '../../src/content/areas/campus';
import { ducks, globeLap } from '../../src/world/campus/hunts';

const [gx, gz] = layout.globe;
const [mx, mz] = layout.secrets.droneMark;
/** Passi attorno al globo, da zero a `turns` giri. */
const walk = (turns: number, radius = 5) =>
  Array.from({ length: 65 }, (_, i) => {
    const a = (i / 64) * Math.PI * 2 * turns;
    return [gx + Math.sin(a) * radius, gz + Math.cos(a) * radius] as const;
  });

describe('scoperte della piazza', () => {
  it('il globo chiede un giro intero e da vicino', () => {
    const lap = (turns: number, radius?: number) => {
      const visited = new Set<number>();
      return walk(turns, radius).some(([x, z]) => globeLap(visited, x, z));
    };
    expect(lap(1)).toBe(true);
    expect(lap(0.75)).toBe(false);
    expect(lap(1, 9)).toBe(false);
  });

  it('allontanandosi il giro ricomincia', () => {
    const visited = new Set<number>();
    for (const [x, z] of walk(0.75)) globeLap(visited, x, z);
    globeLap(visited, gx, gz + 20);
    expect(visited.size).toBe(0);
  });

  it('il drone vale solo accovacciati sul segno, mentre passa', () => {
    // Un giro dura meno di 40 secondi.
    const passes = Array.from({ length: 40 }, (_, t) => ducks('crouch', mx, mz, t, false));
    expect(passes).toContain(true);
    expect(passes.filter(Boolean).length).toBeLessThan(10);
    expect(ducks('stand', mx, mz, passes.indexOf(true), false)).toBe(false);
    expect(ducks('crouch', mx + 3, mz, passes.indexOf(true), false)).toBe(false);
    expect(ducks('crouch', mx, mz, 20, true)).toBe(true);
  });
});
