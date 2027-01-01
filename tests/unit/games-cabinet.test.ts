import { Box3, type Material, Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { loadModel } from './glb';

describe('il mobile dei giochi', () => {
  const load = async () => {
    const { scene } = await loadModel('prop-games-cabinet');
    scene.updateMatrixWorld(true);
    const mesh = (name: string) => {
      const node = scene.getObjectByName(name)!;
      return (node instanceof Mesh ? node : node.children[0]) as Mesh;
    };
    return { scene, mesh };
  };

  it('ha le misure di un mobile, appoggiato a terra e centrato', async () => {
    const { scene } = await load();
    const box = new Box3().setFromObject(scene);
    const size = box.getSize(new Vector3());
    expect(box.min.y).toBeCloseTo(0, 2);
    expect(size.x).toBeGreaterThan(0.68);
    expect(size.x).toBeLessThan(0.75);
    expect(size.y).toBeGreaterThan(1.6);
    expect(size.y).toBeLessThan(1.7);
    expect(size.z).toBeLessThan(0.65);
  });

  it('usa due materiali', async () => {
    const { scene } = await load();
    const materials = new Set<string>();
    scene.traverse((node) => {
      if (node instanceof Mesh) materials.add((node.material as Material).name);
    });
    expect([...materials].sort()).toEqual(['mobile-luci', 'mobile-superficie']);
  });

  it('numera 40 tasti in un solo nodo, da sinistra in alto', async () => {
    const { mesh } = await load();
    const keys = mesh('tasti');
    const { position, _index, color } = keys.geometry.attributes;
    expect(color).toBeDefined();
    const centres = Array.from({ length: 40 }, () => ({ sum: new Vector3(), count: 0 }));
    for (let i = 0; i < position!.count; i++) {
      const centre = centres[_index!.getX(i)]!;
      centre.sum.add(keys.localToWorld(new Vector3().fromBufferAttribute(position!, i)));
      centre.count++;
    }
    const at = centres.map(({ sum, count }) => sum.divideScalar(count));
    for (const { count } of centres) expect(count).toBeGreaterThan(20);
    for (let i = 0; i < 40; i++) {
      // Otto per fila: si va verso destra, e la fila dopo sta più in basso.
      if (i % 8) expect(at[i]!.x - at[i - 1]!.x).toBeGreaterThan(0.03);
      if (i >= 8) expect(at[i - 8]!.y - at[i]!.y).toBeGreaterThan(0.008);
    }
  });

  it('ha lo schermo che si può ridipingere per intero', async () => {
    const { mesh } = await load();
    const { uv } = mesh('schermo').geometry.attributes;
    const values = Array.from({ length: uv!.count }, (_, i) => [uv!.getX(i), uv!.getY(i)]);
    for (const axis of [0, 1]) {
      expect(Math.min(...values.map((v) => v[axis]!))).toBeCloseTo(0, 3);
      expect(Math.max(...values.map((v) => v[axis]!))).toBeCloseTo(1, 3);
    }
  });
});
