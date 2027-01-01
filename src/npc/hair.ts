import { Mesh, type MeshStandardMaterial, type Object3D } from 'three';

/*
 * Con una luce alle spalle il riflesso radente sbianca i capelli castani, che sembrano brizzolati.
 * La mappa del metallo li distingue (capelli fra 0,1 e 0,5; pelle e stoffe 0; metalli 0,7):
 * solo lì il riflesso si smorza.
 */
const CALM = `#include <lights_physical_fragment>
if (metalnessFactor > 0.08 && metalnessFactor < 0.55) {
  material.specularF90 = 0.08;
  material.specularColor *= 0.4;
  material.specularColorBlended *= 0.4;
}`;

export function calmHair(root: Object3D): void {
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    for (const material of [node.material].flat() as MeshStandardMaterial[]) {
      if (!material.metalnessMap) continue;
      material.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_fragment>', CALM);
      };
      material.customProgramCacheKey = () => 'calm-hair';
      material.needsUpdate = true;
    }
  });
}
