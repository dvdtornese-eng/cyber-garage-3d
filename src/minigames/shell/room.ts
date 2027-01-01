// La stanza vera dietro a un gioco: arriva dalla memoria del mondo, con la sua luce cotta.

import * as THREE from 'three';
import { withBakedLight } from '../../rendering/baked';
import { disposeTree } from '../../rendering/dispose';
import { withSurfaces } from '../../rendering/surfaces';
import type { ShellContext } from './types';

export function addRoom(
  scene: THREE.Scene,
  models: ShellContext['models'],
  room: { model: string; light: string; scale: number; at: readonly [number, number, number] },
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
      lamps.color.setScalar(1.7);
      const glass = new THREE.MeshBasicMaterial({ color: '#2b3350' });
      root.traverse((node) => {
        if (!(node instanceof THREE.Mesh)) return;
        node.visible = true;
        // Le forme si copiano: la vista dall'alto ne mostra solo una parte.
        node.geometry = (node.geometry as THREE.BufferGeometry).clone();
        node.geometry.setDrawRange(0, Infinity);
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
