import { describe, expect, it } from 'vitest';
import { content } from '../../src/content';
import { BENCH_X } from '../../src/content/rooms/garage-hangar';

const area = content.areas.get('garage')!;
/** Raggio del giocatore. */
const PLAYER = 0.35;

function blocked(x: number, z: number): boolean {
  return area.colliders.some((c) => {
    const [cx, cz] = c.center;
    if (c.kind === 'circle') return Math.hypot(x - cx, z - cz) < c.radius + PLAYER;
    return Math.abs(x - cx) < c.size[0] / 2 + PLAYER && Math.abs(z - cz) < c.size[1] / 2 + PLAYER;
  });
}

const line = (from: number, to: number) =>
  Array.from({ length: Math.round((to - from) / 0.1) + 1 }, (_, i) => from + i * 0.1);

describe('pianta del garage', () => {
  it('lascia libero il punto di arrivo', () => {
    const [x, , z] = area.spawns.default.position;
    expect(blocked(x, z)).toBe(false);
  });

  it.each(Object.values(BENCH_X))("davanti e dietro ai banchi dell'officina si sta in piedi: x = %s", (x) => {
    expect(blocked(x, -2.6)).toBe(false);
    expect(blocked(x, -5.2)).toBe(false);
  });

  it.each(['printing-bench', 'drone-bench'])('davanti a %s si sta in piedi, entro il raggio', (id) => {
    const { position, radius } = area.interactables.find((item) => item.id === id)!;
    const side = id === 'drone-bench' ? 1 : -1;
    const [x, z] = [position[0], position[2] + side * 0.7];
    expect(blocked(x, z)).toBe(false);
    expect(Math.hypot(x - position[0], z - position[2])).toBeLessThan(radius);
  });

  it('davanti al banco del LED si sta in piedi, entro il raggio', () => {
    const { position, radius } = area.interactables.find((item) => item.id === 'electronics-bench')!;
    const [x, z] = [position[0] - 0.8, position[2] + 0.75];
    expect(blocked(x, z)).toBe(false);
    expect(Math.hypot(x - position[0], z - position[2])).toBeLessThan(radius);
  });

  it("si arriva alla porta d'uscita", () => {
    const door = area.interactables.find((item) => item.id === 'campus-door')!;
    expect(blocked(door.position[0], door.position[2])).toBe(false);
  });

  it('tiene libere le corsie', () => {
    const points = [
      ...line(-8.6, 8.6).flatMap((x) => [
        [x, -2],
        [x, 3.5],
      ]),
      ...line(-7.6, 7.6).map((z) => [-4, z]),
      // A est la corsia piega verso la porta della robotica, fra la pianta e gli attrezzi.
      ...line(-6.5, 7.6).map((z) => [4, z]),
      ...line(4.7, 6.3).map((x) => [x, -7.4]),
    ];
    expect(points.filter(([x, z]) => blocked(x!, z!))).toEqual([]);
  });
});
