// Three.js calcola una volta sola l'ingombro di un corpo animato, nella posa di quel momento. Da
// seduti o mentre si saluta viso e capelli escono da lì e da vicino spariscono: si lascia un margine.

import { SkinnedMesh, type Object3D } from 'three';

/** Di quanto una posa può portare una parte lontano da dove sta da fermi, in metri. */
const REACH = 1.3;

export function allowForPoses(root: Object3D): void {
  root.updateMatrixWorld(true);
  root.traverse((node) => {
    if (!(node instanceof SkinnedMesh)) return;
    node.computeBoundingSphere();
    node.boundingSphere!.radius += REACH;
  });
}
