// Luce calcolata in Blender (scripts/stanze/) al posto di quella delle lampade in scena: rimbalzi, penombra e
// ombre di contatto uguali in ogni livello di qualità, senza costo. I pezzi grandi la leggono da un foglio,
// quelli minuti da un colore per vertice (`_luce`).

import type { Color, MeshStandardMaterial, Texture, Vector3 } from 'three';

/** Quanto un personaggio scurisce ciò che ha sotto: la luce cotta arriva da più parti. */
const SHADE = 0.45;

const DECLARE_VERTEX = /* glsl */ `#include <common>
#ifdef ROOM_LOOK
  varying vec3 vRoom;
#endif
#ifndef USE_LIGHTMAP
  attribute vec3 _luce;
  varying vec3 vBaked;
#endif`;
const DECLARE_FRAGMENT = /* glsl */ `#include <common>
// Oltre KNEE una superficie illuminata cresce sempre meno e mai oltre FULL: da 1 in su comincerebbe a brillare.
#define KNEE 0.7
#define FULL 0.95
#ifdef ROOM_LOOK
  uniform vec3 roomMin;
  uniform vec3 roomMax;
  uniform vec3 roomEye;
  uniform float gloss;
  uniform float contrast;
  uniform vec3 tint;
  varying vec3 vRoom;
#endif
#ifndef USE_LIGHTMAP
  uniform float bakedScale;
  varying vec3 vBaked;
#endif`;
const VERTEX = /* glsl */ `#include <begin_vertex>
#ifndef USE_LIGHTMAP
  vBaked = mix(pow(_luce * 0.9478672986 + 0.0521327014, vec3(2.4)), _luce * 0.0773993808, lessThanEqual(_luce, vec3(0.04045)));
#endif`;

/** Il carattere di una stanza intera, sopra la luce calcolata in Blender. */
export interface RoomLook {
  /** La stanza come scatola, in metri nel mondo, e il punto da cui sono stati fotografati i suoi riflessi. */
  min: Vector3;
  max: Vector3;
  eye: Vector3;
  /** Quanto specchia il pavimento visto dall'alto: 0.04 opaco, 0.25 resina lucida. */
  gloss: number;
  /** Oltre 1 le zone illuminate staccano dal resto; sotto 1 la luce è diffusa. */
  contrast: number;
  tint: Color;
}

/**
 * Accende un materiale con la luce cotta. `scale`: valore pieno della luce, scritto da Blender in luce.json.
 * `sheet`: il foglio della luce, assente per i pezzi minuti. Senza `look` resta la luce così com'è.
 */
export function withBakedLight<T extends MeshStandardMaterial>(
  material: T,
  scale: number,
  sheet?: Texture,
  look?: RoomLook,
): T {
  const inherited = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  if (sheet) {
    material.lightMap = sheet;
    material.lightMapIntensity = scale;
  }
  // Le stanze usano tutte gli stessi shader: a cambiare sono i valori.
  if (look) material.defines = { ...material.defines, ROOM_LOOK: '' };
  material.onBeforeCompile = (shader, renderer) => {
    inherited.call(material, shader, renderer);
    // Un valore e non una costante nel testo: così le stanze usano gli stessi shader.
    shader.uniforms.bakedScale = { value: scale };
    if (look) {
      shader.uniforms.roomMin = { value: look.min };
      shader.uniforms.roomMax = { value: look.max };
      shader.uniforms.roomEye = { value: look.eye };
      shader.uniforms.gloss = { value: look.gloss };
      shader.uniforms.contrast = { value: look.contrast };
      shader.uniforms.tint = { value: look.tint };
    }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', DECLARE_VERTEX)
      .replace('#include <begin_vertex>', VERTEX)
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\n#ifdef ROOM_LOOK\n  vRoom = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#endif',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', DECLARE_FRAGMENT)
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
        #ifdef ROOM_LOOK
          // Scava le ombre e basta: dove la luce è già piena non ne aggiunge, o i banchi si brucerebbero.
          baked *= tint * pow(clamp(dot(baked, vec3(0.2126, 0.7152, 0.0722)), 0.01, 1.0), contrast - 1.0);
        #endif
        // Al sole una parete bianca è bianca e basta: brillare spetta a ciò che fa luce.
        float full = RECIPROCAL_PI * dot(baked * diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        if (full > KNEE) baked *= (FULL - (FULL - KNEE) * exp((KNEE - full) / (FULL - KNEE))) / full;
        baked *= mix(${(1 - SHADE).toFixed(2)}, 1.0, getShadowMask());
        irradiance = baked;
        #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
          #ifdef ROOM_LOOK
          // Il pavimento è lucidato; i tappeti, molto ruvidi, no.
          float waxed = step(vRoom.y, 0.04) * (1.0 - smoothstep(0.75, 0.95, material.roughness));
          material.roughness *= 1.0 - 0.65 * waxed;
          material.specularColor = mix(material.specularColor, vec3(gloss), waxed);
          // Ciò che si specchia non si diffonde: senza, i pavimenti chiari coprono il riflesso.
          material.diffuseContribution *= 1.0 - gloss * waxed;
          // La resina riempie i buchi: sotto si vedono, nel riflesso molto meno.
          vec3 facing = normalize(mix(geometryNormal, normalize(vNormal), 0.7 * waxed));
          // Il raggio riflesso arriva fino ai muri: le lampade si specchiano dove stanno davvero.
          vec3 way = reflect(-geometryViewDir, facing);
          way = normalize(mix(way, facing, pow4(material.roughness)));
          way = transformDirectionByInverseViewMatrix(way, viewMatrix);
          vec3 walls = (mix(roomMin, roomMax, step(0.0, way)) - vRoom) / way;
          way = vRoom + way * max(0.0, min(min(walls.x, walls.y), walls.z)) - roomEye;
          vec3 mirrored = textureLod(envMap, envMapRotation * way, roughnessToMip(material.roughness)).rgb * envMapIntensity;
          #else
          vec3 mirrored = getIBLRadiance(geometryViewDir, geometryNormal, material.roughness);
          #endif
          // Negli angoli bui la stanza non si riflette.
          radiance += mirrored
            * smoothstep(0.0, 1.2, dot(baked, vec3(0.2126, 0.7152, 0.0722)));
        #endif`,
      );
  };
  material.customProgramCacheKey = () => `${key}|baked`;
  return material;
}
