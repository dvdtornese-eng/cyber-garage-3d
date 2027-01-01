// Le finestre: quando da una di esse si vede fuori, e i muri esterni del Garage che si intravedono di lato.

import {
  Box3,
  Color,
  Float32BufferAttribute,
  FrontSide,
  Frustum,
  InstancedBufferAttribute,
  InstancedMesh,
  Line,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Plane,
  PlaneGeometry,
  Points,
  Sphere,
  Triangle,
  Vector3,
  type BufferAttribute,
  type BufferGeometry,
  type Material,
  type Object3D,
  type PerspectiveCamera,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PlacedRoom } from '../../contracts';
import { CONCRETE } from '../campus/facade-kit';

/** I muri finiscono dietro i vetri; in cima un filo di parapetto. */
const THICK = 0.45;
const HEIGHT = 5.6;

/**
 * Il Garage è più grande del palazzo che si vede dalla piazza: le stanze davanti e quelle dietro la guardano da due
 * posizioni, ognuna a filo della sua facciata. Quanto la piazza si sposta lungo Z.
 */
export const FACADES = { front: 27, back: 5.2 } as const;
export type Facade = keyof typeof FACADES;

interface Lookout {
  /** `Infinity`: nessun vetro in vista. */
  distance: number;
  facade: Facade;
}

/** Un pezzo di vetro: da dove a dove sta e da che parte guarda dentro. */
interface Pane {
  box: Box3;
  inward: Vector3;
  at: Vector3;
}

/** Ogni triangolo del vetro conta da sé: una stanza può avere finestre su più pareti in una mesh sola. */
export function panesOf(glass: Mesh): Pane[] {
  glass.updateWorldMatrix(true, false);
  const { index, attributes } = glass.geometry as BufferGeometry;
  const position = attributes.position!;
  const panes: Pane[] = [];
  const triangle = new Triangle();
  for (let i = 0; i < (index ?? position).count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => index?.getX(i + k) ?? i + k) as [number, number, number];
    triangle.setFromAttributeAndIndices(position, a, b, c);
    // Un vertice alla volta: in un modello compresso le posizioni sono interi e in metri non ci starebbero.
    for (const corner of [triangle.a, triangle.b, triangle.c]) corner.applyMatrix4(glass.matrixWorld);
    panes.push({
      box: new Box3().setFromPoints([triangle.a, triangle.b, triangle.c]),
      inward: triangle.getNormal(new Vector3()),
      at: triangle.a.clone(),
    });
  }
  return panes;
}

/** Il vetro più vicino da cui si vede fuori: quanto dista e da che parte dà. */
export function createLookout() {
  const matrix = new Matrix4();
  const frustum = new Frustum();
  const out: Lookout = { distance: Infinity, facade: 'front' };
  return (
    camera: PerspectiveCamera,
    rooms: readonly { id: string; group: Object3D; panes: readonly Pane[]; facade?: Facade | undefined }[],
    /** Se dai varchi attraversati quel vetro si vede. */
    through: (id: string, box: Box3) => boolean,
  ): Readonly<Lookout> => {
    const { x, y, z } = camera.position;
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(matrix);
    out.distance = Infinity;
    for (const { id, group, panes, facade } of rooms)
      if (group.visible)
        for (const { box, inward, at } of panes)
          // Da dietro un vetro non si guarda: lo copre il suo muro.
          if (
            inward.x * (x - at.x) + inward.y * (y - at.y) + inward.z * (z - at.z) > 0 &&
            frustum.intersectsBox(box) &&
            through(id, box)
          ) {
            const distance = box.distanceToPoint(camera.position);
            if (distance < out.distance) {
              out.distance = distance;
              out.facade = facade ?? 'front';
            }
          }
    return out;
  };
}

/** Ciò che sta più basso di così è terreno: la piazza si abbassa di tanto e lo copre il pavimento delle stanze. */
const FLAT = 0.15;
/** Un marciapiede a filo del pavimento lo bucherebbe: sotto deve restare almeno questo margine. */
const BELOW = -0.02;
/** Più in alto di così la camera non sale. */
const EYES = 5;
/** Lato sotto il quale, a un metro di distanza, un triangolo sta in un punto dello schermo. */
const POINT = 0.007;

/**
 * Prepara l'esterno per le due facciate: toglie ciò che finirebbe dentro le stanze e ciò che da nessuna stanza si può
 * vedere, cioè le facce girate dall'altra parte e i triangoli grandi un punto. Si fa una volta; poi la funzione che
 * restituisce lo mette al suo posto senza altri conti.
 */
export function placeOutside(outside: Object3D, rooms: readonly PlacedRoom[]): (facade: Facade) => void {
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
  /** L'aria delle stanze: un triangolo grande può attraversarla anche con il centro fuori. */
  const air = rooms.map(
    ({ min, max }) =>
      new Box3(new Vector3(min[0] + 0.1, BELOW, min[1] + 0.1), new Vector3(max[0] - 0.1, EYES, max[1] - 0.1)),
  );
  const triangle = new Triangle();
  const { a, b, c } = triangle;
  const plane = new Plane();

  const trees = (mesh: InstancedMesh): (() => void) => {
    const kept: number[] = [];
    const matrix = new Matrix4();
    // Il fusto fuori non basta: le fronde attraverserebbero il muro.
    mesh.geometry.computeBoundingBox();
    const { min, max } = mesh.geometry.boundingBox!;
    const wide = Math.max(-min.x, max.x, -min.z, max.z);
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      a.setFromMatrixPosition(matrix).applyMatrix4(mesh.matrixWorld);
      if (away(a.x, a.z) > wide * matrix.getMaxScaleOnAxis()) kept.push(i);
    }
    const pick = ({ array, itemSize }: InstancedBufferAttribute) => {
      const data = new Float32Array(kept.length * itemSize);
      kept.forEach((from, to) =>
        data.set(array.subarray(from * itemSize, (from + 1) * itemSize), to * itemSize),
      );
      return new InstancedBufferAttribute(data, itemSize);
    };
    const matrices = pick(mesh.instanceMatrix);
    const colors = mesh.instanceColor && pick(mesh.instanceColor);
    return () => {
      mesh.count = kept.length;
      mesh.instanceMatrix = matrices;
      mesh.instanceColor = colors;
    };
  };

  const faces = (mesh: Mesh, index: BufferAttribute | null): number[] => {
    const position = (mesh.geometry as BufferGeometry).getAttribute('position');
    const oneSided = (mesh.material as Material).side === FrontSide;
    const kept: number[] = [];
    for (let i = 0; i < (index ?? position).count; i += 3) {
      const corners = [0, 1, 2].map((k) => index?.getX(i + k) ?? i + k);
      [a, b, c].forEach((corner, k) =>
        corner.fromBufferAttribute(position, corners[k]!).applyMatrix4(mesh.matrixWorld),
      );
      const far = away((a.x + b.x + c.x) / 3, (a.z + b.z + c.z) / 3);
      const size = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
      if (far === 0 ? Math.max(a.y, b.y, c.y) >= BELOW : size < far * POINT) continue;
      if (far < size && air.some((box) => box.intersectsTriangle(triangle))) continue;
      plane.setFromCoplanarPoints(a, b, c);
      if (oneSided && eyes.every((eye) => plane.distanceToPoint(eye) <= 0)) continue;
      kept.push(...corners);
    }
    return kept;
  };

  const meshes: Mesh[] = [];
  /** Linee e punti luminosi, come il globo: non hanno facce da togliere, o si vedono interi o niente. */
  const glows: (Line | Points)[] = [];
  outside.traverse((node) => {
    if (node instanceof Mesh) meshes.push(node);
    else if (node instanceof Line || node instanceof Points) glows.push(node);
  });
  const sphere = new Sphere();
  const indices = new Map(meshes.map((mesh) => [mesh, (mesh.geometry as BufferGeometry).index]));
  const shared = new Map<Mesh, number[]>();
  const show: Record<Facade, (() => void)[]> = { front: [], back: [] };
  outside.position.y = -FLAT;
  for (const facade of ['front', 'back'] as const) {
    outside.position.z = FACADES[facade];
    outside.updateMatrixWorld(true);
    for (const glow of glows) {
      glow.geometry.computeBoundingSphere();
      sphere.copy(glow.geometry.boundingSphere!).applyMatrix4(glow.matrixWorld);
      const clear = !air.some((box) => box.intersectsSphere(sphere));
      show[facade].push(() => (glow.visible = clear));
    }
    for (const mesh of meshes) {
      if (mesh instanceof InstancedMesh) {
        show[facade].push(trees(mesh));
        continue;
      }
      // Le due scelte stanno in fila negli stessi indici: cambiare facciata è cambiare tratto.
      const list = shared.get(mesh) ?? [];
      shared.set(mesh, list);
      const start = list.length;
      for (const corner of faces(mesh, indices.get(mesh)!)) list.push(corner);
      const count = list.length - start;
      show[facade].push(() => mesh.geometry.setDrawRange(start, count));
    }
  }
  for (const [mesh, list] of shared) mesh.geometry.setIndex(list);
  let shown: Facade | null = null;
  // shortcut: una facciata per volta, quella del vetro più vicino; due insieme servono se una stanza dà su entrambe.
  return (facade) => {
    if (facade === shown) return;
    shown = facade;
    outside.position.z = FACADES[facade];
    for (const change of show[facade]) change();
  };
}

/** Lato dei pannelli di cemento, come sulla facciata, e fondo scuro dei giunti. */
const PANEL = 1.4;
const JOINT = '#6c655a';

/** Dietro il cortile di Elettronica, sopra il muretto, si vedono cielo e campus: lì niente muro. */
const OPEN = [{ x: [-13, -10], z: [-16.4, -8.4] }] as const;

/** I muri visti da fuori, solo dove non c'è un'altra stanza. Guardano in fuori: da dentro non si disegnano. */
export function outerWalls(rooms: readonly PlacedRoom[]): Mesh {
  const inRoom = (x: number, z: number) =>
    rooms.some(
      ({ min, max }) => x > min[0] - THICK && x < max[0] + THICK && z > min[1] - THICK && z < max[1] + THICK,
    );
  const walls: PlaneGeometry[] = [];
  const tint = new Color();
  const add = (width: number, height: number, color: string, move: (plane: PlaneGeometry) => void) => {
    const plane = new PlaneGeometry(width, height);
    tint.set(color);
    plane.setAttribute(
      'color',
      new Float32BufferAttribute(
        [0, 1, 2, 3].flatMap(() => tint.toArray()),
        3,
      ),
    );
    move(plane);
    walls.push(plane);
  };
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
          if (OPEN.some((o) => x > o.x[0] && x < o.x[1] && z > o.z[0] && z < o.z[1])) continue;
          const turn = along === 0 ? (out > 0 ? 0 : Math.PI) : (out * Math.PI) / 2;
          add(b - a, HEIGHT, JOINT, (plane) => plane.rotateY(turn).translate(x, HEIGHT / 2, z));
          const columns = Math.max(1, Math.round((b - a) / PANEL));
          const wide = (b - a) / columns;
          const rows = HEIGHT / PANEL;
          for (let n = 0; n < columns * rows; n++) {
            const [column, row] = [n % columns, Math.floor(n / columns)];
            const tone = CONCRETE[(column * 7 + row * 5 + walls.length) % CONCRETE.length]!;
            add(wide - 0.03, PANEL - 0.03, tone, (plane) =>
              plane
                .translate((column + 0.5) * wide - (b - a) / 2, (row + 0.5) * PANEL, 0.02)
                .rotateY(turn)
                .translate(x, 0, z),
            );
          }
        }
    }
  const mesh = new Mesh(mergeGeometries(walls), new MeshStandardMaterial({ vertexColors: true }));
  for (const wall of walls) wall.dispose();
  // Fino al terreno della piazza.
  mesh.position.y = -FLAT;
  return mesh;
}
