// Le finestre: quando da una di esse si vede fuori, e i muri esterni del Garage che si intravedono di lato.

import {
  Box3,
  Color,
  FrontSide,
  Frustum,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Plane,
  PlaneGeometry,
  Triangle,
  Vector3,
  type BufferGeometry,
  type Material,
  type Object3D,
  type PerspectiveCamera,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PlacedRoom } from '../../contracts';

/** I muri finiscono dietro i vetri; in cima un filo di parapetto. */
const THICK = 0.45;
const HEIGHT = 5.6;

/** Un pezzo di vetro: da dove a dove sta e da che parte guarda dentro. */
interface Pane {
  box: Box3;
  inward: Vector3;
  at: Vector3;
}

/** Ogni triangolo del vetro conta da sé: una stanza può avere finestre su più pareti in una mesh sola. */
export function panesOf(glass: Mesh): Pane[] {
  glass.updateWorldMatrix(true, false);
  const { index, attributes } = (glass.geometry as BufferGeometry).clone().applyMatrix4(glass.matrixWorld);
  const position = attributes.position!;
  const panes: Pane[] = [];
  const triangle = new Triangle();
  for (let i = 0; i < (index ?? position).count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => index?.getX(i + k) ?? i + k) as [number, number, number];
    triangle.setFromAttributeAndIndices(position, a, b, c);
    panes.push({
      box: new Box3().setFromPoints([triangle.a, triangle.b, triangle.c]),
      inward: triangle.getNormal(new Vector3()),
      at: triangle.a.clone(),
    });
  }
  return panes;
}

/** Quanto dista il vetro più vicino da cui si vede fuori. */
export function createLookout() {
  const matrix = new Matrix4();
  const frustum = new Frustum();
  return (
    camera: PerspectiveCamera,
    rooms: readonly { group: Object3D; panes: readonly Pane[] }[],
  ): number => {
    const { x, y, z } = camera.position;
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(matrix);
    let nearest = Infinity;
    for (const { group, panes } of rooms)
      if (group.visible)
        for (const { box, inward, at } of panes)
          // Da dietro un vetro non si guarda: lo copre il suo muro.
          if (
            inward.x * (x - at.x) + inward.y * (y - at.y) + inward.z * (z - at.z) > 0 &&
            frustum.intersectsBox(box)
          )
            nearest = Math.min(nearest, box.distanceToPoint(camera.position));
    return nearest;
  };
}

/** Ciò che sta più basso di così è terreno: lo copre il pavimento delle stanze. */
const FLAT = 0.12;
/** Più in alto di così la camera non sale. */
const EYES = 5;
/** Lato sotto il quale, a un metro di distanza, un triangolo sta in un punto dello schermo. */
const POINT = 0.007;

/**
 * Toglie dall'esterno ciò che finirebbe dentro le stanze, più grandi della loro facciata, e ciò che da nessuna stanza
 * si può vedere: le facce girate dall'altra parte e i triangoli grandi un punto. Si fa una volta: poi non costa niente.
 */
export function clearRooms(outside: Object3D, rooms: readonly PlacedRoom[]): void {
  /** Distanza dal muro più vicino; zero dentro una stanza. */
  const away = (x: number, z: number) =>
    rooms.reduce((least, { min, max }) => {
      const dx = Math.max(min[0] - THICK - x, x - max[0] - THICK, 0);
      const dz = Math.max(min[1] - THICK - z, z - max[1] - THICK, 0);
      return Math.min(least, Math.hypot(dx, dz));
    }, Infinity);
  /** Gli angoli dello spazio in cui può stare chi guarda. */
  const eyes = rooms.flatMap(({ min, max }) =>
    [0, EYES].flatMap((y) =>
      [min[0], max[0]].flatMap((x) => [min[1], max[1]].map((z) => new Vector3(x, y, z))),
    ),
  );
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  const plane = new Plane();
  outside.updateMatrixWorld(true);
  outside.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    if (node instanceof InstancedMesh) {
      const matrix = new Matrix4();
      const color = new Color();
      let kept = 0;
      for (let i = 0; i < node.count; i++) {
        node.getMatrixAt(i, matrix);
        a.setFromMatrixPosition(matrix).applyMatrix4(node.matrixWorld);
        if (away(a.x, a.z) === 0) continue;
        node.setMatrixAt(kept, matrix);
        if (node.instanceColor) {
          node.getColorAt(i, color);
          node.setColorAt(kept, color);
        }
        kept++;
      }
      node.count = kept;
      return;
    }
    const geometry = node.geometry as BufferGeometry;
    const { position } = geometry.attributes;
    const { index } = geometry;
    const kept: number[] = [];
    const oneSided = (node.material as Material).side === FrontSide;
    for (let i = 0; i < (index ?? position!).count; i += 3) {
      const corners = [0, 1, 2].map((k) => index?.getX(i + k) ?? i + k);
      [a, b, c].forEach((corner, k) =>
        corner.fromBufferAttribute(position!, corners[k]!).applyMatrix4(node.matrixWorld),
      );
      const far = away((a.x + b.x + c.x) / 3, (a.z + b.z + c.z) / 3);
      const size = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
      if (far === 0 ? Math.max(a.y, b.y, c.y) >= FLAT : size < far * POINT) continue;
      plane.setFromCoplanarPoints(a, b, c);
      if (oneSided && eyes.every((eye) => plane.distanceToPoint(eye) <= 0)) continue;
      kept.push(...corners);
    }
    geometry.setIndex(kept);
  });
}

/** I muri visti da fuori, solo dove non c'è un'altra stanza. Guardano in fuori: da dentro non si disegnano. */
export function outerWalls(rooms: readonly PlacedRoom[]): Mesh {
  const inRoom = (x: number, z: number) =>
    rooms.some(
      ({ min, max }) => x > min[0] - THICK && x < max[0] + THICK && z > min[1] - THICK && z < max[1] + THICK,
    );
  const walls: PlaneGeometry[] = [];
  for (const { min, max } of rooms)
    for (const along of [0, 1] as const) {
      const across = along === 0 ? 1 : 0;
      const [start, end] = [min[along] - THICK, max[along] + THICK];
      const stops = rooms
        .flatMap((room) => [room.min[along] - THICK, room.max[along] + THICK])
        .filter((stop) => stop > start && stop < end);
      const cuts = [...new Set([start, ...stops, end])].sort((a, b) => a - b);
      for (const [wall, out] of [
        [min[across] - THICK, -1],
        [max[across] + THICK, 1],
      ] as const)
        for (let i = 1; i < cuts.length; i++) {
          const [a, b] = [cuts[i - 1]!, cuts[i]!];
          const [x, z] = along === 0 ? [(a + b) / 2, wall] : [wall, (a + b) / 2];
          if (along === 0 ? inRoom(x, z + out * 0.05) : inRoom(x + out * 0.05, z)) continue;
          const turn = along === 0 ? (out > 0 ? 0 : Math.PI) : (out * Math.PI) / 2;
          walls.push(new PlaneGeometry(b - a, HEIGHT).rotateY(turn).translate(x, HEIGHT / 2, z));
        }
    }
  const mesh = new Mesh(mergeGeometries(walls), new MeshStandardMaterial({ color: '#8d8478' }));
  for (const wall of walls) wall.dispose();
  return mesh;
}
