// Ciò che sta fra la camera e il giocatore (chiome, pali, stendardi, lampade appese) si dirada a puntini in un
// cono stretto attorno a lui. Niente trasparenze vere e niente raggi: lo decide ogni materiale, punto per punto,
// da un solo valore che il giocatore aggiorna.

import { Box3, InstancedMesh, Mesh, SkinnedMesh, Vector4, type Material, type Object3D } from 'three';

/** Quanto è largo il cono all'altezza del personaggio. */
export const REACH = 1.15;
/** Solo ciò che sale oltre questa altezza può coprire: pavimenti e arredi bassi restano come sono. */
const TALL = 1.6;

/** Petto del giocatore (xyz) e larghezza del cono (w, zero: spento). Lo leggono tutti i materiali. */
export const seeThrough = { value: new Vector4() };

const VERTEX = /* glsl */ `#include <project_vertex>
{
  vec4 seen = vec4(transformed, 1.0);
  #ifdef USE_BATCHING
    seen = batchingMatrix * seen;
  #endif
  #ifdef USE_INSTANCING
    seen = instanceMatrix * seen;
  #endif
  vSeen = (modelMatrix * seen).xyz;
}`;

const DECLARE = /* glsl */ `#include <common>
uniform vec4 seeThrough;
varying vec3 vSeen;
float seeDot(vec2 at) {
  const float grid[16] = float[](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
  ivec2 cell = ivec2(at) & 3;
  return (grid[cell.y * 4 + cell.x] + 0.5) / 16.0;
}`;

const FRAGMENT = /* glsl */ `#include <clipping_planes_fragment>
if (seeThrough.w > 0.0) {
  vec3 line = seeThrough.xyz - cameraPosition;
  float far = length(line);
  line /= far;
  vec3 here = vSeen - cameraPosition;
  float along = dot(here, line);
  // Solo davanti al personaggio e dalla vita in su: tavoli, banchi e panchine restano pieni.
  if (along > 0.0 && along < far - 0.45 && vSeen.y > seeThrough.y + 0.1) {
    float wide = seeThrough.w * mix(0.45, 1.0, along / far);
    float keep = max(0.1, smoothstep(0.65 * wide, wide, length(here - line * along)));
    if (keep < seeDot(gl_FragCoord.xy)) discard;
  }
}`;

const done = new WeakSet<Material>();

/** Insegna a un materiale a farsi da parte, senza perdere ciò che sapeva già fare. */
export function thin(material: Material): void {
  if (done.has(material)) return;
  const kind = material as Material & {
    isMeshStandardMaterial?: boolean;
    isMeshBasicMaterial?: boolean;
    isMeshLambertMaterial?: boolean;
  };
  if (!kind.isMeshStandardMaterial && !kind.isMeshBasicMaterial && !kind.isMeshLambertMaterial) return;
  done.add(material);
  const inherited = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    inherited.call(material, shader, renderer);
    shader.uniforms.seeThrough = seeThrough;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSeen;')
      .replace('#include <project_vertex>', VERTEX);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', DECLARE)
      .replace('#include <clipping_planes_fragment>', FRAGMENT);
  };
  material.customProgramCacheKey = () => `${key}|thin`;
  material.needsUpdate = true;
}

/** Una volta all'ingresso in un'area, prima di aggiungere il giocatore: tutto ciò che è alto impara a diradarsi. */
export function thinScene(scene: Object3D, ground: number): void {
  const box = new Box3();
  scene.updateMatrixWorld(true);
  scene.traverse((node) => {
    if (!(node instanceof Mesh) || node instanceof SkinnedMesh) return;
    if (node instanceof InstancedMesh) {
      node.computeBoundingBox();
      box.copy(node.boundingBox!);
    } else {
      node.geometry.computeBoundingBox();
      box.copy(node.geometry.boundingBox!);
    }
    if (box.applyMatrix4(node.matrixWorld).max.y < ground + TALL) return;
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) thin(material);
  });
}
