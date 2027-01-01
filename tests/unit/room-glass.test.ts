import { Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { loadModel } from './glb';

/** Le stanze già rifatte con il vetro a parte, e il verso «dentro la stanza» delle loro finestre. */
const ROOMS = [{ id: 'room-ideas', windows: 2, inward: new Vector3(0, 0, -1) }];

describe.each(ROOMS)('il vetro di $id', ({ id, windows, inward }) => {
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
});
