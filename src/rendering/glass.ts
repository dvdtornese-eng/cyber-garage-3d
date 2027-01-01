// Vetro di finestra: lascia vedere fuori e riflette la stanza, sempre di più quanto più lo si guarda di taglio.

import { MeshStandardMaterial, type Texture } from 'three';

/** Luce che il vetro trattiene guardandolo di fronte: poca, o molta se è schermato. */
const TINT = 0.08;
const SCREENED = 0.45;

export function windowGlass(room: Texture, screened = false): MeshStandardMaterial {
  const glass = new MeshStandardMaterial({
    color: '#000000',
    roughness: screened ? 0.3 : 0.05,
    envMap: room,
    envMapIntensity: 2,
    transparent: true,
    depthWrite: false,
    // Il riflesso si somma a ciò che sta dietro, non lo sostituisce.
    premultipliedAlpha: true,
    opacity: screened ? SCREENED : TINT,
  });
  glass.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      // Le lampade della scena servono ai personaggi: sul vetro farebbero una palla bianca. Resta il riflesso della stanza.
      .replace(
        '#include <lights_fragment_maps>',
        'reflectedLight.directSpecular = vec3(0.0);\n#include <lights_fragment_maps>',
      )
      .replace(
        '#include <premultiplied_alpha_fragment>',
        `float edge = pow(1.0 - saturate(dot(normal, geometryViewDir)), 5.0);
        gl_FragColor.a = mix(gl_FragColor.a, 1.0, edge * 0.8);`,
      );
  };
  glass.customProgramCacheKey = () => 'window-glass';
  return glass;
}
