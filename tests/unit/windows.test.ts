import {
  BoxGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
} from 'three';
import { describe, expect, it } from 'vitest';
import type { PlacedRoom } from '../../src/contracts';
import { clearRooms, createLookout, outerWalls, panesOf } from '../../src/world/garage/windows';

const room = (id: string, min: [number, number], max: [number, number]) =>
  ({ id, min, max, openings: [] }) as unknown as PlacedRoom;
// Due stanze affiancate: quella di destra sporge verso sud.
const rooms = [room('a', [-10, -4], [0, 4]), room('b', [0, -4], [10, 8])];
const triangles = (mesh: Mesh) => (mesh.geometry.index ?? mesh.geometry.attributes.position!).count / 3;

describe('finestre', () => {
  const glass = new Mesh(new PlaneGeometry(4, 2).rotateY(Math.PI).translate(-5, 2, 4.4));
  const view = (x: number, z: number, toX: number, toZ: number) => {
    const camera = new PerspectiveCamera(55, 16 / 9, 0.1, 100);
    camera.position.set(x, 2, z);
    camera.lookAt(toX, 2, toZ);
    camera.updateMatrixWorld();
    return camera;
  };

  it('si vede fuori solo guardando un vetro da dentro, in una stanza in vista', () => {
    const lookout = createLookout();
    const group = new Group();
    const windows = [{ group, panes: panesOf(glass) }];
    expect(lookout(view(-5, 0, -5, 9), windows)).toBeCloseTo(4.4);
    expect(lookout(view(-5, 0, -5, -9), windows)).toBe(Infinity);
    expect(lookout(view(-5, 9, -5, 0), windows)).toBe(Infinity);
    group.visible = false;
    expect(lookout(view(-5, 0, -5, 9), windows)).toBe(Infinity);
  });

  it('i muri esterni guardano in fuori e non attraversano le stanze', () => {
    const { position, normal } = outerWalls(rooms).geometry.attributes;
    for (let i = 0; i < position!.count; i += 4) {
      let [x, z] = [0, 0];
      for (let k = i; k < i + 4; k++) [x, z] = [x + position!.getX(k) / 4, z + position!.getZ(k) / 4];
      const [outX, outZ] = [x + normal!.getX(i) * 0.1, z + normal!.getZ(i) * 0.1];
      const inside = rooms.some(
        ({ min, max }) => outX > min[0] && outX < max[0] && outZ > min[1] && outZ < max[1],
      );
      expect(inside).toBe(false);
    }
    // Il fianco della stanza che sporge si vede dalle finestre dell'altra.
    const side = Array.from({ length: position!.count }, (_, i) => i).some(
      (i) => normal!.getX(i) < -0.9 && position!.getZ(i) > 8,
    );
    expect(side).toBe(true);
  });

  it('toglie ciò che cade nelle stanze e ciò che da dentro non si può vedere', () => {
    const outside = new Group();
    const inRoom = new Mesh(new BoxGeometry(1, 1, 1).translate(-5, 1, 0), new MeshBasicMaterial());
    const beyond = new Mesh(new BoxGeometry(2, 2, 2).translate(-5, 1, 30), new MeshBasicMaterial());
    const plants = new InstancedMesh(new PlaneGeometry(), new MeshBasicMaterial(), 2);
    plants.setMatrixAt(0, new Matrix4().makeTranslation(5, 0, 5));
    plants.setMatrixAt(1, new Matrix4().makeTranslation(5, 0, 20));
    outside.add(inRoom, beyond, plants);
    clearRooms(outside, rooms);
    expect(triangles(inRoom)).toBe(0);
    // Restano fronte, fianchi e cima: dietro e sotto no.
    expect(triangles(beyond)).toBeLessThan(12);
    expect(triangles(beyond)).toBeGreaterThanOrEqual(4);
    expect(plants.count).toBe(1);
    expect(plants.instanceMatrix.array[14]).toBe(20);
  });
});
