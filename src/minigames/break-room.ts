// La stanza vera dell'Area pausa, con la sua luce cotta, per i giochi che si fanno lì.

import * as THREE from 'three';
import lightUrl from '../assets/rooms/break-light.webp?url';
import light from '../assets/rooms/break-light.json';
import { withBakedLight } from '../rendering/baked';
import { withSurfaces } from '../rendering/surfaces';
import type { ShellContext } from './shell/types';

const GLASS = '#2b3350';

/** Mette la stanza in `scene`. Restituisce come liberare ciò che `disposeTree` non raggiunge. */
export function addBreakRoom(scene: THREE.Object3D, models: ShellContext['models']): () => void {
  let gone = false;
  let sheet: THREE.Texture | undefined;
  // La stanza arriva dalla memoria del gioco; le forme si copiano perché la vista dall'alto ne mostra solo una parte.
  void Promise.all([models.load('room-break'), new THREE.TextureLoader().loadAsync(lightUrl)]).then(
    ([{ root }, loaded]) => {
      if (gone) return loaded.dispose();
      sheet = loaded;
      sheet.flipY = false;
      sheet.channel = 1;
      sheet.anisotropy = 4;
      sheet.colorSpace = THREE.SRGBColorSpace;
      const lamps = new THREE.MeshBasicMaterial({ vertexColors: true });
      lamps.color.setScalar(1.7);
      const glass = new THREE.MeshBasicMaterial({ color: GLASS });
      root.traverse((node) => {
        if (!(node instanceof THREE.Mesh)) return;
        node.visible = true;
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
            light.scala,
            node.name.startsWith('foglio') ? sheet : undefined,
          );
          node.receiveShadow = true;
        }
      });
      scene.add(root);
    },
  );

  return () => {
    gone = true;
    sheet?.dispose();
  };
}
