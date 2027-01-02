import { Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { panesOf } from '../../src/world/garage/windows';
import { loadModel } from './glb';

/** Le stanze già rifatte con il vetro a parte, e il verso «dentro la stanza» delle loro finestre. */
const ROOMS = [
  {
    id: 'room-break',
    mesh: 'vetro',
    windows: 2,
    inward: new Vector3(0, 0, -1),
    depth: 6.355,
    // La terza finestra guarda a est.
    side: { windows: 1, inward: new Vector3(-1, 0, 0), depth: 5.355 },
  },
  { id: 'room-hangar', mesh: 'vetro', windows: 2, inward: new Vector3(0, 0, -1), depth: 8.355 },
  { id: 'room-ideas', mesh: 'vetro', windows: 2, inward: new Vector3(0, 0, -1), depth: 6.355 },
  { id: 'room-network', mesh: 'vetro-satinato', windows: 1, inward: new Vector3(-1, 0, 0), depth: 5.105 },
  { id: 'room-printing', mesh: 'vetro', windows: 2, inward: new Vector3(1, 0, 0), depth: -4.355 },
  { id: 'room-electronics', mesh: 'vetro', windows: 2, inward: new Vector3(1, 0, 0), depth: -5.355 },
  { id: 'room-robotics', mesh: 'vetro', windows: 2, inward: new Vector3(0, 0, 1), depth: -4.355 },
  {
    id: 'room-drones',
    mesh: 'vetro',
    windows: 2,
    inward: new Vector3(0, 0, 1),
    depth: -3.855,
    // Finestre su due pareti.
    side: { windows: 1, inward: new Vector3(-1, 0, 0), depth: 7.355 },
  },
];

describe.each(ROOMS)('il vetro di $id', ({ id, mesh, windows, inward, depth, side }) => {
  const walls = [{ windows, inward, depth }, ...(side ? [side] : [])];
  const total = walls.reduce((sum, wall) => sum + wall.windows, 0);

  it('è una mesh sola di piani nudi, con la normale verso la stanza', async () => {
    const { scene } = await loadModel(id);
    const glass = scene.getObjectByName(mesh) as Mesh;
    expect(glass).toBeInstanceOf(Mesh);
    const { geometry } = glass;
    expect(Object.keys(geometry.attributes).sort()).toEqual(['normal', 'position']);
    expect(geometry.index!.count).toBe(total * 6);
    const normal = geometry.getAttribute('normal');
    for (let i = 0; i < normal.count; i++) {
      const facing = new Vector3().fromBufferAttribute(normal, i);
      expect(walls.some((wall) => facing.dot(wall.inward) > 0.99)).toBe(true);
    }
  });

  it('arriva al gioco dove sta davvero: è da lì che si decide se disegnare l’esterno', async () => {
    const { scene } = await loadModel(id);
    const panes = panesOf(scene.getObjectByName(mesh) as Mesh);
    expect(panes).toHaveLength(total * 2);
    for (const wall of walls) {
      const own = panes.filter((pane) => pane.inward.dot(wall.inward) > 0.99);
      expect(own).toHaveLength(wall.windows * 2);
      const [along, across] = wall.inward.x ? (['z', 'x'] as const) : (['x', 'z'] as const);
      for (const { box } of own) {
        expect(box.max[along] - box.min[along]).toBeGreaterThan(1.8);
        expect(box.min[across]).toBeCloseTo(wall.depth, 2);
      }
    }
  });
});
