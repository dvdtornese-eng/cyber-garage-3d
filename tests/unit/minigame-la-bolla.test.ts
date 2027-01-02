import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  done,
  fill,
  flow,
  placeOf,
  route,
  type Glass,
  type Level,
} from '../../src/minigames/la-bolla/logic';
import { seeded } from '../../src/minigames/shell/random';

const news = { bump: 0, lost: false, merged: false };

/** Chi gioca con calma: inclina verso la prossima casella della strada, e frena quando va troppo forte. */
function steer(glass: Glass, level: Level, which: number, seconds: number): number {
  const all = Array.from({ length: 40 }, (_, i) => [i % 8, Math.floor(i / 8)] as const);
  let clock = 0;
  let path: ReturnType<typeof route> = [];
  let lost = glass.lost;
  for (; clock < seconds && !done(glass); clock += 1 / 30) {
    const one = glass.bubbles[Math.min(which, glass.bubbles.length - 1)]!;
    const near = (spot: readonly [number, number]) =>
      Math.hypot(placeOf(spot).x - one.x, placeOf(spot).z - one.z);
    if (!path.length || glass.lost > lost) {
      path = route(
        level,
        all.reduce((best, spot) => (near(spot) < near(best) ? spot : best)),
        level.target,
      );
      lost = glass.lost;
    }
    if (path.length > 1 && near(path[0]!) < 0.05) path.shift();
    const goal = placeOf(path[0] ?? level.target);
    const pull = (to: number, at: number, speed: number) =>
      Math.max(-1, Math.min(1, (to - at) * 7 - speed * 2.2));
    flow(glass, { x: pull(goal.x, one.x, one.vx), z: pull(goal.z, one.z, one.vz) }, 1 / 30, news);
  }
  return clock;
}

describe('La bolla', () => {
  it('da ogni partenza c’è una strada fino al cerchio', () => {
    for (const level of LEVELS)
      for (const start of level.starts) expect(route(level, start, level.target).length).toBeGreaterThan(2);
  });

  it('chi inclina con calma ci arriva senza perdere bolle, in meno di mezzo minuto', () => {
    for (const level of LEVELS.filter(({ starts }) => starts.length === 1)) {
      const glass = fill(level);
      expect(steer(glass, level, 0, 30)).toBeLessThan(30);
      expect(glass.lost).toBe(0);
    }
  });

  it('due bolle si uniscono spingendole nello stesso angolo, e da sole non bastano', () => {
    for (const level of LEVELS.filter(({ starts }) => starts.length === 2)) {
      const glass = fill(level);
      expect(glass.bubbles).toHaveLength(2);
      // Ferma nel cerchio, una bolla sola non vince.
      Object.assign(glass.bubbles[0]!, placeOf(level.target));
      for (let i = 0; i < 60; i++) flow(glass, { x: 0, z: 0 }, 1 / 30, news);
      expect(done(glass)).toBe(false);
    }
    const level = LEVELS[4]!;
    const glass = fill(level);
    for (const tilt of [
      { x: 0, z: -1 },
      { x: -1, z: -0.2 },
    ])
      for (let i = 0; i < 150; i++) flow(glass, tilt, 1 / 30, news);
    expect(glass.bubbles).toHaveLength(1);
    expect(steer(glass, level, 0, 30)).toBeLessThan(30);
  });

  it('nell’ultimo livello si uniscono senza perderne nessuna, e poi si arriva al cerchio', () => {
    const level = LEVELS[5]!;
    const sides = [
      { x: 1, z: 0 },
      { x: -1, z: 0 },
      { x: 0, z: 1 },
      { x: 0, z: -1 },
    ];
    // Anche chi inclina a caso, quasi una volta su due, ci riesce: chi guarda ci riesce prima.
    const joined = Array.from({ length: 60 }, (_, seed) => {
      const random = seeded(seed + 1);
      const glass = fill(level);
      for (let n = 0; n < 24 && glass.bubbles.length > 1; n++) {
        const tilt = sides[Math.floor(random() * 4)]!;
        for (let i = 0; i < 30 && glass.bubbles.length > 1; i++) flow(glass, tilt, 1 / 30, news);
      }
      return glass;
    }).filter(({ bubbles, lost }) => bubbles.length === 1 && !lost);
    expect(joined.length).toBeGreaterThan(15);
    expect(steer(joined[0]!, level, 0, 30)).toBeLessThan(30);
  });

  it('uno sfiato si beve la bolla, e ne entra un’altra dalla partenza', () => {
    const level = LEVELS[3]!;
    const glass = fill(level);
    Object.assign(glass.bubbles[0]!, placeOf(level.vents[0]!));
    flow(glass, { x: 0, z: 0 }, 1 / 60, news);
    expect(glass.lost).toBe(1);
    expect(glass.bubbles[0]!.x).toBeCloseTo(placeOf(level.starts[0]!).x);
  });
});
