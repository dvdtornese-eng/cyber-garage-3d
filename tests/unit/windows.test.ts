import {
  Box3,
  BoxGeometry,
  BufferAttribute,
  DoubleSide,
  Group,
  InstancedMesh,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  SphereGeometry,
} from 'three';
import { describe, expect, it } from 'vitest';
import type { PlacedRoom } from '../../src/contracts';
import { FACADES, createLookout, outerWalls, panesOf, placeOutside } from '../../src/world/garage/windows';

const room = (id: string, min: [number, number], max: [number, number]) =>
  ({ id, min, max, openings: [] }) as unknown as PlacedRoom;
// Due stanze affiancate: quella di destra sporge verso sud.
const rooms = [room('a', [-10, -4], [0, 4]), room('b', [0, -4], [10, 8])];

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
    const windows = [{ id: 'a', group, panes: panesOf(glass) }];
    expect(lookout(view(-5, 0, -5, 9), windows, () => true).distance).toBeCloseTo(4.4);
    expect(lookout(view(-5, 0, -5, -9), windows, () => true).distance).toBe(Infinity);
    expect(lookout(view(-5, 9, -5, 0), windows, () => true).distance).toBe(Infinity);
    group.visible = false;
    expect(lookout(view(-5, 0, -5, 9), windows, () => true).distance).toBe(Infinity);
  });

  it('legge i vetri anche da un modello con le posizioni compresse', () => {
    const small = new PlaneGeometry(2, 2);
    const values = Int8Array.from(small.attributes.position!.array, (v) => v * 127);
    small.setAttribute('position', new BufferAttribute(values, 3, true));
    const packed = new Mesh(small);
    packed.scale.set(2, 1, 1);
    packed.position.set(-5, 2, 4.4);
    expect(panesOf(packed)[0]!.box.min.toArray()).toEqual([-7, 1, 4.4]);
    expect(panesOf(packed)[0]!.box.max.toArray()).toEqual([-3, 3, 4.4]);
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

  it('toglie anche il triangolo grande che attraversa una stanza con il centro fuori', () => {
    const wall = new Mesh(
      new PlaneGeometry(30, 3).translate(-20, 1.5, -FACADES.front),
      new MeshBasicMaterial(),
    );
    wall.material.side = DoubleSide;
    placeOutside(new Group().add(wall), rooms)('front');
    expect(wall.geometry.drawRange.count).toBe(0);
  });

  it('il terreno che passa sotto le stanze resta sotto il loro pavimento', () => {
    const path = new Mesh(
      new BoxGeometry(40, 0.12, 2).translate(0, 0.06, -FACADES.front),
      new MeshBasicMaterial(),
    );
    const outside = new Group().add(path);
    placeOutside(outside, rooms)('front');
    outside.updateMatrixWorld(true);
    expect(path.geometry.drawRange.count).toBeGreaterThan(0);
    // Un marciapiede è alto 12 cm: a filo del pavimento si vedrebbe.
    expect(new Box3().setFromObject(outside).max.y).toBeLessThan(-0.01);
  });

  it('linee e punti luminosi che cadrebbero in una stanza spariscono, sull’altra facciata restano', () => {
    // A 27 m è nella prima stanza, a 5,2 sta dietro il Garage.
    const globe = new SphereGeometry(1).translate(-5, 2, -27);
    const outside = new Group().add(new Points(globe), new LineSegments(globe));
    const place = placeOutside(outside, rooms);
    place('front');
    expect(outside.children.map(({ visible }) => visible)).toEqual([false, false]);
    place('back');
    expect(outside.children.map(({ visible }) => visible)).toEqual([true, true]);
  });

  it('toglie ciò che cade nelle stanze e ciò che da dentro non si può vedere, per ogni facciata', () => {
    const outside = new Group();
    // A 27 m è nella prima stanza, a 5,2 sta dietro il Garage.
    const near = new Mesh(new BoxGeometry(1, 1, 1).translate(-5, 1, -27), new MeshBasicMaterial());
    const beyond = new Mesh(new BoxGeometry(2, 2, 2).translate(-5, 1, 3), new MeshBasicMaterial());
    const plants = new InstancedMesh(new PlaneGeometry(), new MeshBasicMaterial(), 3);
    // Fuori di poco: le foglie entrerebbero dal muro.
    plants.setMatrixAt(2, new Matrix4().makeTranslation(5, 0, -18.3));
    plants.setMatrixAt(0, new Matrix4().makeTranslation(5, 0, -22));
    plants.setMatrixAt(1, new Matrix4().makeTranslation(5, 0, 0));
    outside.add(near, beyond, plants);
    const place = placeOutside(outside, rooms);
    const drawn = (mesh: Mesh) => mesh.geometry.drawRange.count / 3;

    place('front');
    expect(outside.position.z).toBe(FACADES.front);
    expect(drawn(near)).toBe(0);
    // Restano fronte, fianchi e cima: dietro e sotto no.
    expect(drawn(beyond)).toBeLessThan(12);
    expect(drawn(beyond)).toBeGreaterThanOrEqual(4);
    expect(plants.count).toBe(1);
    expect(plants.instanceMatrix.array[14]).toBe(0);

    place('back');
    expect(outside.position.z).toBe(FACADES.back);
    expect(drawn(near)).toBeGreaterThanOrEqual(4);
    expect(plants.instanceMatrix.array[14]).toBe(-22);
    place('front');
    expect(drawn(near)).toBe(0);
  });
});
