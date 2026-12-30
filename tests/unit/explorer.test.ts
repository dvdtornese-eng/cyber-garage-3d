import * as THREE from 'three';
import { describe, expect, test, vi } from 'vitest';
import type { ExplorableObject } from '../../src/contracts';
import electronicsBoard from '../../src/explorer/builders/electronics-board';
import { createViewer } from '../../src/explorer/viewer';
import { disposeTree } from '../../src/rendering/dispose';

const PARTS = [
  'base',
  'processor',
  'memory',
  'pins',
  'power',
  'regulator',
  'data-port',
  'clock',
  'status-light',
  'button',
];

function setup(reducedMotion = false) {
  const model = electronicsBoard();
  const object: ExplorableObject = {
    id: 'electronics-board',
    version: 1,
    nameKey: 'n',
    introKey: 'i',
    model: { kind: 'code', builder: 'electronics-board' },
    parts: PARTS.map((id) => ({
      id,
      node: id,
      nameKey: id,
      functionKey: id,
      explode: model.getObjectByName(id)!.userData.explode as [number, number, number],
    })),
    flows: [{ id: 'energy', nameKey: 'e', kind: 'energy', partIds: ['power', 'regulator', 'processor'] }],
  };
  return { model, viewer: createViewer(object, model, reducedMotion) };
}

const downOn = (x: number, z: number) =>
  new THREE.Raycaster(new THREE.Vector3(x, 1, z), new THREE.Vector3(0, -1, 0));

describe('scheda elettronica', () => {
  test('ha un nodo per parte, in scala da tavolo, leggero da disegnare', () => {
    const { model } = setup();
    expect(model.children.map((part) => part.name)).toEqual(PARTS);
    const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
    expect(size.x).toBeGreaterThan(0.25);
    expect(size.x).toBeLessThan(0.4);
    let triangles = 0;
    let meshes = 0;
    model.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      meshes++;
      triangles += node.geometry.getAttribute('position').count / 3;
    });
    expect(triangles).toBeLessThanOrEqual(150_000);
    expect(meshes).toBeLessThanOrEqual(45);
  });

  test('con poco dettaglio pesa meno, e chiudendo libera tutto', () => {
    const count = (model: THREE.Object3D) => {
      const meshes: THREE.Mesh[] = [];
      model.traverse((node) => node instanceof THREE.Mesh && meshes.push(node));
      return meshes;
    };
    const total = (meshes: THREE.Mesh[]) =>
      meshes.reduce((sum, mesh) => sum + mesh.geometry.getAttribute('position').count, 0);
    const low = count(electronicsBoard('low'));
    const model = electronicsBoard();
    const meshes = count(model);
    expect(total(low)).toBeLessThan(total(meshes));
    // La scelta di una parte tinge i suoi materiali: nessuno è condiviso tra mesh diverse.
    expect(new Set(meshes.map((mesh) => mesh.material)).size).toBe(meshes.length);
    const dispose = vi.spyOn(THREE.BufferGeometry.prototype, 'dispose');
    disposeTree(model);
    expect(dispose.mock.contexts).toEqual(expect.arrayContaining(meshes.map((mesh) => mesh.geometry)));
    dispose.mockRestore();
  });

  test('si smonta e si ricompone esattamente', () => {
    const { model, viewer } = setup();
    const before = model.children.map((part) => part.position.clone());
    viewer.setExploded(true);
    while (viewer.update(0.05)) continue;
    expect(model.getObjectByName('processor')!.position.y).toBeGreaterThan(before[1]!.y + 0.05);
    expect(model.getObjectByName('coperchio')!.position.y).toBeGreaterThan(0.02);
    viewer.setExploded(false);
    while (viewer.update(0.05)) continue;
    model.children.forEach((part, i) => expect(part.position.distanceTo(before[i]!)).toBeCloseTo(0, 6));
    expect(model.getObjectByName('coperchio')!.position.y).toBe(0);
  });

  test('con il movimento ridotto cambia subito', () => {
    const { model, viewer } = setup(true);
    viewer.setExploded(true);
    expect(model.getObjectByName('processor')!.position.y).toBeGreaterThan(0.05);
  });

  test('riconosce la parte toccata e accende solo quella', () => {
    const { model, viewer } = setup();
    expect(viewer.pick(downOn(0, 0))).toBe('processor');
    viewer.select('processor');
    const material = (name: string) =>
      (model.getObjectByName(name)!.children[0] as THREE.Mesh).material as THREE.MeshLambertMaterial;
    expect(material('processor').color.r).toBe(1);
    expect(material('memory').color.r).toBeLessThan(1);
    viewer.select(null);
    expect(material('memory').color.r).toBe(1);
  });

  test('il percorso compare e sparisce senza lasciare risorse', () => {
    const { viewer } = setup();
    const dispose = vi.spyOn(THREE.BufferGeometry.prototype, 'dispose');
    viewer.showFlow('energy');
    const lines = viewer.group.children[1]!;
    const made = lines.children.length;
    expect(made).toBeGreaterThan(0);
    viewer.showFlow(null);
    expect(lines.children).toHaveLength(0);
    expect(dispose).toHaveBeenCalledTimes(made);
    dispose.mockRestore();
  });
});
