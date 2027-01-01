import { Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { panesOf } from '../../src/world/garage/windows';
import { loadModel } from './glb';

/** Le stanze già rifatte con il vetro a parte, e il verso «dentro la stanza» delle loro finestre. */
const ROOMS = [{ id: 'room-ideas', windows: 2, inward: new Vector3(0, 0, -1), depth: 6.355 }];

describe.each(ROOMS)('il vetro di $id', ({ id, windows, inward, depth }) => {
  it('è una mesh sola di piani nudi, con la normale verso la stanza', async () => {
    const { scene } = await loadModel(id);
    const glass = scene.getObjectByName('vetro') as Mesh;
    expect(glass).toBeInstanceOf(Mesh);
    const { geometry } = glass;
    expect(Object.keys(geometry.attributes).sort()).toEqual(['normal', 'position']);
    expect(geometry.index!.count).toBe(windows * 6);
    const normal = geometry.getAttribute('normal');
    for (let i = 0; i < normal.count; i++) {
      expect(new Vector3().fromBufferAttribute(normal, i).dot(inward)).toBeGreaterThan(0.99);
    }
  });

  it('arriva al gioco dove sta davvero: è da lì che si decide se disegnare l’esterno', async () => {
    const { scene } = await loadModel(id);
    const panes = panesOf(scene.getObjectByName('vetro') as Mesh);
    expect(panes).toHaveLength(windows * 2);
    for (const { box, inward: facing } of panes) {
      expect(facing.dot(inward)).toBeGreaterThan(0.99);
      expect(box.max.x - box.min.x).toBeGreaterThan(3.5);
      expect(box.min.z).toBeCloseTo(depth, 2);
    }
  });
});
