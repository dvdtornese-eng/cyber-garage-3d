import { BoxGeometry, Group, Mesh, PlaneGeometry, SphereGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { describe, expect, it } from 'vitest';
import { detach, splitMesh } from '../../src/world/garage/pieces';

/** I triangoli di una mesh, scritti con le posizioni dei loro vertici. */
const faces = ({ geometry }: Mesh): string[] => {
  const position = geometry.getAttribute('position');
  const at = new Vector3();
  const corners = [...geometry.index!.array].map((i) => at.fromBufferAttribute(position, i).toArray().join());
  return corners.flatMap((corner, i) => (i % 3 ? [] : [[corner, corners[i + 1], corners[i + 2]].join('|')]));
};

describe('stanze divise in pezzi', () => {
  it('una mesh pesante si divide in pezzi vicini, senza perdere triangoli', () => {
    const floor = new PlaneGeometry(12, 12).rotateX(-Math.PI / 2);
    const balls = [-5, -2, 2, 5].map((x) => new SphereGeometry(0.4, 80, 60).translate(x, 1, 0));
    const mesh = new Mesh(mergeGeometries([floor, ...balls]));
    const room = new Group().add(mesh);
    const before = faces(mesh).sort();
    const pieces = splitMesh(mesh);
    expect(room.children).toEqual(pieces);
    expect(pieces.flatMap(faces).sort()).toEqual(before);
    // Il pavimento sta da solo; gli altri pezzi sono stretti.
    const widths = pieces.map(({ geometry: { boundingBox } }) => boundingBox!.max.x - boundingBox!.min.x);
    expect(widths.filter((width) => width > 11)).toHaveLength(1);
    expect(widths.filter((width) => width < 4).length).toBe(pieces.length - 1);
  });

  it('una mesh leggera resta com’è', () => {
    const mesh = new Mesh(new BoxGeometry());
    new Group().add(mesh);
    expect(splitMesh(mesh)).toEqual([mesh]);
    expect(detach(mesh, () => false)).toBeNull();
  });

  it('un arredo che si porta via diventa un pezzo a parte, e il resto non perde niente', () => {
    const bag = new BoxGeometry(0.3, 0.4, 0.3).translate(1, 0.25, 1);
    const table = new BoxGeometry(1, 0.4, 1).translate(1, 0.25, 1);
    const mesh = new Mesh(mergeGeometries([bag, table]));
    const room = new Group().add(mesh);
    const near = (x: number, y: number, z: number) => Math.hypot(x - 1, z - 1) < 0.3 && y > 0;
    const [rest, away] = detach(mesh, near)!;
    expect(faces(away).sort()).toEqual(faces(new Mesh(bag)).sort());
    expect(faces(rest).sort()).toEqual(faces(new Mesh(table)).sort());
    expect(room.children).toEqual([rest, away]);
  });
});
