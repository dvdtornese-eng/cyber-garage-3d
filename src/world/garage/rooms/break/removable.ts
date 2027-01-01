// Toglie un arredo dalla stanza cotta: i triangoli che stanno tutti dentro il suo ingombro non si disegnano.

import { BufferAttribute, Mesh, Vector3, type BufferGeometry, type Object3D } from 'three';

/** Mezzo ingombro e altezza dello zaino di pausa.py. */
const HALF = 0.24;
const TOP = 0.62;
/** Sotto c'è il pavimento, che resta. */
const FLOOR = 0.015;

/** La geometria senza i triangoli interamente dentro l'ingombro, o null se non ce n'è nessuno. */
export function without(mesh: Mesh, [x, z]: readonly [number, number]): BufferGeometry | null {
  const { index } = mesh.geometry;
  const position = mesh.geometry.getAttribute('position');
  if (!index) return null;
  mesh.updateWorldMatrix(true, false);
  const point = new Vector3();
  const inside = new Uint8Array(position.count);
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
    inside[i] =
      Math.abs(point.x - x) < HALF && Math.abs(point.z - z) < HALF && point.y > FLOOR && point.y < TOP
        ? 1
        : 0;
  }
  const kept: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (!(inside[a] && inside[b] && inside[c])) kept.push(a, b, c);
  }
  if (kept.length === index.count) return null;
  const geometry = mesh.geometry.clone();
  geometry.setIndex(new BufferAttribute(new Uint32Array(kept), 1));
  geometry.clearGroups();
  return geometry;
}

/** `objects` sono ancora nelle coordinate della stanza: il taglio si prepara prima di spostarli. */
export function createRemovable(objects: readonly Object3D[], at: readonly [number, number]) {
  const parts: { mesh: Mesh; whole: BufferGeometry; cut: BufferGeometry }[] = [];
  for (const object of objects)
    object.traverse((mesh) => {
      if (!(mesh instanceof Mesh)) return;
      const cut = without(mesh, at);
      if (cut) parts.push({ mesh, whole: mesh.geometry, cut });
    });
  let removed = false;
  return {
    parts,
    set(remove: boolean): void {
      if (remove === removed) return;
      removed = remove;
      for (const { mesh, whole, cut } of parts) mesh.geometry = remove ? cut : whole;
    },
  };
}
