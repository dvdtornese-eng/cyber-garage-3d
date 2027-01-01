// Il sole del tramonto senza lampade: l'esterno visto dalle finestre sta nella stessa scena delle stanze, ma la loro
// luce non lo riguarda. Si calcola per vertice, quindi costa quanto un colore pieno.

import { Color, Mesh, MeshBasicMaterial, MeshStandardMaterial, type Object3D, type Vector3 } from 'three';

const SUN = new Color('#ffbd74').multiplyScalar(1.45);
const SKY = new Color('#8fa6e0').multiplyScalar(0.42);
const GROUND = new Color('#7d6256').multiplyScalar(0.3);

function daylight(from: MeshStandardMaterial, sun: Vector3): MeshBasicMaterial {
  const material = new MeshBasicMaterial({
    map: from.map,
    color: from.color,
    vertexColors: from.vertexColors,
    side: from.side,
    alphaTest: from.alphaTest,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      sunWay: { value: sun },
      sunLight: { value: SUN },
      skyLight: { value: SKY },
      groundLight: { value: GROUND },
      ownLight: { value: from.emissive.clone().multiplyScalar(from.emissiveIntensity) },
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 sunWay, sunLight, skyLight, groundLight;
        varying vec3 vDaylight;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 facing = normal;
        #ifdef USE_INSTANCING
          facing = mat3(instanceMatrix) * facing;
        #endif
        facing = normalize(mat3(modelMatrix) * facing);
        vDaylight = mix(groundLight, skyLight, facing.y * 0.5 + 0.5) + sunLight * max(dot(facing, sunWay), 0.0);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 ownLight;\nvarying vec3 vDaylight;')
      .replace(
        '#include <opaque_fragment>',
        'outgoingLight = outgoingLight * vDaylight + ownLight;\n#include <opaque_fragment>',
      );
  };
  material.customProgramCacheKey = () => 'daylight';
  return material;
}

/** Mette sotto il sole tutto ciò che aspettava le lampade. I materiali già luminosi restano come sono. */
export function underTheSun(root: Object3D, sun: Vector3): void {
  const made = new Map<MeshStandardMaterial, MeshBasicMaterial>();
  root.traverse((node) => {
    node.castShadow = node.receiveShadow = false;
    if (!(node instanceof Mesh) || !(node.material instanceof MeshStandardMaterial)) return;
    const before = node.material;
    if (!made.has(before)) made.set(before, daylight(before, sun));
    node.material = made.get(before)!;
  });
  for (const before of made.keys()) before.dispose();
}
