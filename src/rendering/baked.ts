// Luce calcolata in Blender (scripts/stanze/) al posto di quella delle lampade in scena: rimbalzi, penombra e
// ombre di contatto uguali in ogni livello di qualità, senza costo. I pezzi grandi la leggono da un foglio,
// quelli minuti da un colore per vertice (`_luce`).

import type { MeshStandardMaterial, Texture } from 'three';

/** Quanto un personaggio scurisce ciò che ha sotto: la luce cotta arriva da più parti. */
const SHADE = 0.45;

const DECLARE_VERTEX = /* glsl */ `#include <common>
#ifndef USE_LIGHTMAP
  attribute vec3 _luce;
  varying vec3 vBaked;
#endif`;
const VERTEX = /* glsl */ `#include <begin_vertex>
#ifndef USE_LIGHTMAP
  vBaked = mix(pow(_luce * 0.9478672986 + 0.0521327014, vec3(2.4)), _luce * 0.0773993808, lessThanEqual(_luce, vec3(0.04045)));
#endif`;

/**
 * Accende un materiale con la luce cotta. `scale`: valore pieno della luce, scritto da Blender in luce.json.
 * `sheet`: il foglio della luce, assente per i pezzi minuti.
 */
export function withBakedLight<T extends MeshStandardMaterial>(
  material: T,
  scale: number,
  sheet?: Texture,
): T {
  const inherited = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  if (sheet) {
    material.lightMap = sheet;
    material.lightMapIntensity = scale;
  }
  material.onBeforeCompile = (shader, renderer) => {
    inherited.call(material, shader, renderer);
    // Un valore e non una costante nel testo: così le stanze usano gli stessi shader.
    shader.uniforms.bakedScale = { value: scale };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', DECLARE_VERTEX)
      .replace('#include <begin_vertex>', VERTEX);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\n#ifndef USE_LIGHTMAP\n  uniform float bakedScale;\n  varying vec3 vBaked;\n#endif',
      )
      .replace(
        '#include <shadowmap_pars_fragment>',
        '#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>',
      )
      .replace(
        '#include <lights_fragment_maps>',
        /* glsl */ `
        // Le lampade della scena servono ai personaggi: qui la loro luce c'è già.
        reflectedLight.directDiffuse = vec3(0.0);
        reflectedLight.directSpecular = vec3(0.0);
        #ifdef USE_LIGHTMAP
          vec3 baked = texture2D(lightMap, vLightMapUv).rgb * lightMapIntensity;
        #else
          vec3 baked = vBaked * bakedScale;
        #endif
        baked *= mix(${(1 - SHADE).toFixed(2)}, 1.0, getShadowMask());
        irradiance = baked;
        #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
          // Negli angoli bui la stanza non si riflette.
          radiance += getIBLRadiance(geometryViewDir, geometryNormal, material.roughness)
            * smoothstep(0.0, 1.2, dot(baked, vec3(0.2126, 0.7152, 0.0722)));
        #endif`,
      );
  };
  material.customProgramCacheKey = () => `${key}|baked`;
  return material;
}
