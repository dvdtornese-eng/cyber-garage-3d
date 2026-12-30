import { describe, expect, it } from 'vitest';
import type { Collider } from '../../src/contracts';
import campus, { layout } from '../../src/content/areas/campus';

const PLAYER = 0.4;

/** Distanza sul piano tra un punto e il bordo di un ostacolo (negativa o zero: dentro). */
function distance(collider: Collider, x: number, z: number): number {
  const [cx, cz] = collider.center;
  if (collider.kind === 'circle') return Math.hypot(x - cx, z - cz) - collider.radius;
  const a = collider.rotation ?? 0;
  const dx = Math.cos(a) * (x - cx) - Math.sin(a) * (z - cz);
  const dz = Math.sin(a) * (x - cx) + Math.cos(a) * (z - cz);
  return Math.hypot(
    Math.max(Math.abs(dx) - collider.size[0] / 2, 0),
    Math.max(Math.abs(dz) - collider.size[1] / 2, 0),
  );
}

const free = (x: number, z: number, margin = PLAYER) =>
  campus.colliders.every((collider) => distance(collider, x, z) > margin);

describe('piazza del campus', () => {
  it('lascia liberi i punti di arrivo e il viale', () => {
    for (const { position } of Object.values(campus.spawns))
      expect(free(position[0], position[2], 1)).toBe(true);
    for (let x = -2.5; x <= 2.5; x += 0.25)
      for (let z = -17; z <= 14; z += 0.25) expect(free(x, z, 0), `${x}, ${z}`).toBe(true);
  });

  it('tiene un anello libero di 5 m attorno a globo e fontana', () => {
    for (const [cx, cz] of [layout.globe, layout.fountain]) {
      const others = campus.colliders.filter((c) => c.center[0] !== cx || c.center[1] !== cz);
      for (const other of others)
        expect(distance(other, cx, cz), String(other.center)).toBeGreaterThanOrEqual(5);
    }
  });

  it('permette di arrivare alla porta del garage', () => {
    const door = campus.interactables.find(({ id }) => id === 'garage-door')!;
    const [sx, , sz] = campus.spawns.default.position;
    const seen = new Set<string>();
    const queue: [number, number][] = [[sx * 2, sz * 2]];
    let reached = false;
    while (queue.length && !reached) {
      const [i, j] = queue.pop()!;
      const x = i / 2;
      const z = j / 2;
      if (seen.has(`${i},${j}`) || Math.abs(x) > 30 || Math.abs(z) > 30 || !free(x, z)) continue;
      seen.add(`${i},${j}`);
      reached = Math.hypot(x - door.position[0], z - door.position[2]) < 1;
      queue.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
    }
    expect(reached).toBe(true);
  });
});
