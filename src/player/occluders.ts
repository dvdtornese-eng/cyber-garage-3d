import { InstancedMesh, Matrix4, Mesh, Vector3, type Object3D } from 'three';
import type { Collider } from '../contracts';

/** Altezza della «fetta» di scena: ciò che la attraversa può coprire la camera. */
const SLICE = 2.2;
const EDGE = 0.3;

export function inside(c: Collider, x: number, z: number, edge = EDGE): boolean {
  const dx = x - c.center[0];
  const dz = z - c.center[1];
  if (c.kind === 'circle') return Math.hypot(dx, dz) <= c.radius + edge;
  const cos = Math.cos(c.rotation ?? 0);
  const sin = Math.sin(c.rotation ?? 0);
  return (
    Math.abs(dx * cos - dz * sin) <= c.size[0] / 2 + edge &&
    Math.abs(dx * sin + dz * cos) <= c.size[1] / 2 + edge
  );
}

/**
 * Gli ostacoli non hanno altezza: si guarda la scena, una volta all'ingresso. È alto quello con un triangolo
 * che attraversa i 2,2 m dentro la sua pianta. Pali e tronchi sottili non contano.
 */
export function occluders(scene: Object3D, colliders: readonly Collider[]): Collider[] {
  const left = new Set(
    colliders.filter((c) => (c.kind === 'circle' ? c.radius >= 0.6 : Math.max(...c.size) >= 1)),
  );
  const tall: Collider[] = [];
  const corners = [new Vector3(), new Vector3(), new Vector3()] as const;
  const instance = new Matrix4();
  const world = new Matrix4();
  scene.updateMatrixWorld(true);
  scene.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const position = node.geometry.getAttribute('position');
    if (!position) return;
    const index = node.geometry.index;
    const count = index ? index.count : position.count;
    const copies = node instanceof InstancedMesh ? node.count : 1;
    for (let copy = 0; copy < copies; copy++) {
      world.copy(node.matrixWorld);
      if (node instanceof InstancedMesh) {
        node.getMatrixAt(copy, instance);
        world.multiply(instance);
      }
      for (let i = 0; i + 2 < count; i += 3) {
        for (let k = 0; k < 3; k++)
          corners[k]!.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(world);
        const [a, b, c] = corners;
        if (Math.min(a.y, b.y, c.y) >= SLICE || Math.max(a.y, b.y, c.y) <= SLICE) continue;
        for (const collider of left)
          if (corners.some((p) => inside(collider, p.x, p.z))) {
            left.delete(collider);
            tall.push(collider);
          }
      }
    }
  });
  return tall;
}
