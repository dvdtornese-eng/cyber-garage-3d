// Ciò che in una scena di gioco non si muove si disegna in una volta sola per materiale.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Unisce le forme dentro `root` che hanno lo stesso materiale. I gruppi in `moving`, e ciò che contengono, restano come
 * sono: si uniscono a parte, chiamando la stessa funzione su ognuno.
 */
export function mergeStill(
  root: THREE.Object3D,
  moving: readonly THREE.Object3D[],
  keep: <T extends { dispose(): void }>(item: T) => T,
): void {
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  const groups = new Map<THREE.Material, THREE.Mesh[]>();
  const visit = (node: THREE.Object3D) => {
    if (moving.includes(node)) return;
    if (node instanceof THREE.Mesh && node.visible && !(node.material as THREE.Material).transparent) {
      const same = groups.get(node.material as THREE.Material) ?? [];
      same.push(node);
      groups.set(node.material as THREE.Material, same);
    }
    node.children.forEach(visit);
  };
  root.children.forEach(visit);
  for (const [material, meshes] of groups) {
    if (meshes.length < 2) continue;
    const parts = meshes.map((mesh) => {
      const source = mesh.geometry as THREE.BufferGeometry;
      const part = source.index ? source.toNonIndexed() : source.clone();
      return part.applyMatrix4(inverse.clone().multiply(mesh.matrixWorld));
    });
    const merged = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(keep(merged), material);
    mesh.castShadow = meshes.some(({ castShadow }) => castShadow);
    mesh.receiveShadow = true;
    root.add(mesh);
    for (const old of meshes) {
      // I figli che si muovono restano attaccati: il vecchio oggetto perde solo la sua forma.
      if (old.children.length) old.geometry = keep(new THREE.BufferGeometry());
      else old.removeFromParent();
    }
  }
}
