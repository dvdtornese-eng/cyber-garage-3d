import { Color, Mesh, MeshStandardMaterial, type Material, type Object3D } from 'three';

/*
 * Due ritocchi al materiale di chi parla e di chi ascolta.
 * Capelli: con una luce alle spalle il riflesso radente sbianca il castano; la mappa del metallo li
 * distingue (capelli fra 0,1 e 0,5; pelle e stoffe 0; metalli 0,7) e lì il riflesso si smorza.
 * Viso: nei dialoghi una luce calda di tre quarti, dal lato della camera, che esiste solo nel
 * materiale della persona. Così non schiarisce la stanza, non cambia il colore della pelle,
 * dà il punto di luce negli occhi e non fa ricompilare niente quando si accende.
 */
const CALM = `#ifdef USE_METALNESSMAP
if (metalnessFactor > 0.08 && metalnessFactor < 0.55) {
  material.specularF90 = 0.08;
  material.specularColor *= 0.4;
  material.specularColorBlended *= 0.4;
}
#endif`;

const FILL = `{
  IncidentLight faceLight;
  faceLight.direction = normalize(vec3(-0.45, 0.3, 0.84));
  // Una stoffa bianca ne prende quanta basta: di più brillerebbe come una lampada.
  float pale = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  faceLight.color = faceFill * min(1.0, 0.35 / max(0.01, pale * faceFill.g));
  RE_Direct(faceLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
}`;

export function patchPerson(shader: string): string {
  return `uniform vec3 faceFill;\n${shader}`
    .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${CALM}`)
    .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>\n${FILL}`);
}

/**
 * Dà alla persona materiali suoi (aggiunti a `owned`, da liberare) e restituisce il colore
 * della sua luce sul viso: nero è spenta.
 */
export function preparePerson(root: Object3D, owned: Material[]): Color {
  const fill = new Color(0, 0, 0);
  const copies = new Map<Material, Material>();
  const prepare = (material: Material) => {
    if (!(material instanceof MeshStandardMaterial)) return material;
    let copy = copies.get(material);
    if (!copy) {
      copy = material.clone();
      copy.onBeforeCompile = (shader) => {
        shader.uniforms.faceFill = { value: fill };
        shader.fragmentShader = patchPerson(shader.fragmentShader);
      };
      copy.customProgramCacheKey = () => 'person';
      copies.set(material, copy);
      owned.push(copy);
    }
    return copy;
  };
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    node.material = Array.isArray(node.material) ? node.material.map(prepare) : prepare(node.material);
  });
  return fill;
}
