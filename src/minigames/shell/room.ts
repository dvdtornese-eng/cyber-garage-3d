// La stanza vera dietro a un gioco: arriva dalla memoria del mondo, con la sua luce cotta.

import * as THREE from 'three';
import { withBakedLight } from '../../rendering/baked';
import { disposeTree } from '../../rendering/dispose';
import { withSurfaces } from '../../rendering/surfaces';
import type { ShellContext } from './types';

/** Toglie dalla forma i triangoli il cui centro cade dove il gioco mette del suo. */
export function cutAway(
  geometry: THREE.BufferGeometry,
  matrix: THREE.Matrix4,
  hide: (point: THREE.Vector3) => boolean,
): void {
  const position = geometry.getAttribute('position');
  const index = geometry.index;
  const count = index ? index.count : position.count;
  const at = (i: number) => (index ? index.getX(i) : i);
  const kept: number[] = [];
  const centre = new THREE.Vector3();
  const corner = new THREE.Vector3();
  for (let i = 0; i < count; i += 3) {
    centre.set(0, 0, 0);
    for (let j = 0; j < 3; j++) centre.add(corner.fromBufferAttribute(position, at(i + j)));
    if (!hide(centre.divideScalar(3).applyMatrix4(matrix))) kept.push(at(i), at(i + 1), at(i + 2));
  }
  geometry.setIndex(kept);
}

export function addRoom(
  scene: THREE.Scene,
  models: ShellContext['models'],
  room: {
    model: string;
    light: string;
    scale: number;
    at: readonly [number, number, number];
    /** Punti (nelle misure della stanza) da non disegnare. */
    hide?: (point: THREE.Vector3) => boolean;
    /** Quanto brillano le lampade: da vicino va abbassato. */
    glow?: number;
  },
): () => void {
  let gone = false;
  let sheet: THREE.Texture | undefined;
  let root: THREE.Object3D | undefined;
  void Promise.all([models.load(room.model), new THREE.TextureLoader().loadAsync(room.light)]).then(
    ([loadedModel, loaded]) => {
      if (gone) return loaded.dispose();
      root = loadedModel.root;
      sheet = loaded;
      sheet.flipY = false;
      sheet.channel = 1;
      sheet.anisotropy = 4;
      sheet.colorSpace = THREE.SRGBColorSpace;
      const lamps = new THREE.MeshBasicMaterial({ vertexColors: true });
      lamps.color.setScalar(room.glow ?? 1.7);
      const glass = new THREE.MeshBasicMaterial({ color: '#2b3350' });
      root.updateMatrixWorld(true);
      root.traverse((node) => {
        if (!(node instanceof THREE.Mesh)) return;
        node.visible = true;
        // Le forme si copiano: la vista dall'alto ne mostra solo una parte.
        node.geometry = (node.geometry as THREE.BufferGeometry).clone();
        node.geometry.setDrawRange(0, Infinity);
        if (room.hide) cutAway(node.geometry as THREE.BufferGeometry, node.matrixWorld, room.hide);
        if (node.name.startsWith('vetro')) node.material = glass;
        else if (node.name === 'luci') node.material = lamps;
        else {
          const painted = node.name.endsWith('colori');
          const material = painted
            ? withSurfaces(new THREE.MeshStandardMaterial({ vertexColors: true }))
            : ((node.material as THREE.Material).clone() as THREE.MeshStandardMaterial);
          if (painted) node.geometry.setAttribute('surface', node.geometry.getAttribute('_surface'));
          node.material = withBakedLight(
            material,
            room.scale,
            node.name.startsWith('foglio') ? sheet : undefined,
          );
          node.receiveShadow = true;
        }
      });
      root.position.set(...room.at);
      scene.add(root);
    },
  );
  return () => {
    gone = true;
    if (root) disposeTree(root);
    sheet?.dispose();
  };
}
