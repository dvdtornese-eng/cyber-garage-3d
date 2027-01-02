// Gli oggetti che trasmettono, piccoli ma veri, ognuno con la sua lucina. Origine dove poggiano.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type PropKind = 'remote' | 'thermometer' | 'bottle' | 'key' | 'beacon' | 'toaster' | 'walkie';

/** La lucina a `since` secondi dall'ultimo ticchettio: uno o due lampi. */
export const blink = (since: number, beats: 1 | 2): boolean =>
  since < 0.06 || (beats === 2 && since >= 0.09 && since < 0.15);

type Part = [THREE.BufferGeometry, string];

const box = (w: number, h: number, d: number, x: number, y: number, z: number) =>
  new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const rod = (top: number, bottom: number, height: number, x: number, y: number, z: number) =>
  new THREE.CylinderGeometry(top, bottom, height, 12).translate(x, y, z);

/** I pezzi di ogni oggetto e il punto in cui sta la lucina. */
function shape(kind: PropKind): { parts: Part[]; lamp: [number, number, number] } {
  const dark = '#232938';
  const metal = '#cfd6df';
  switch (kind) {
    case 'remote':
      return {
        lamp: [0, 0.075, -0.12],
        parts: [
          [box(0.14, 0.06, 0.32, 0, 0.03, 0), dark],
          [box(0.07, 0.02, 0.05, 0, 0.065, -0.04), '#ff8a1e'],
          ...[-0.03, 0.03].flatMap((x): Part[] =>
            [0.03, 0.09].map((z) => [box(0.035, 0.02, 0.035, x, 0.065, z), metal]),
          ),
        ],
      };
    case 'thermometer':
      return {
        lamp: [0, 0.54, 0],
        parts: [
          [rod(0.018, 0.012, 0.22, 0, 0.11, 0), metal],
          [box(0.11, 0.3, 0.03, 0, 0.36, 0), '#f4f1e8'],
          [box(0.025, 0.2, 0.04, 0, 0.36, 0), '#d8402f'],
          [new THREE.SphereGeometry(0.035, 10, 8).translate(0, 0.255, 0), '#d8402f'],
        ],
      };
    case 'bottle':
      return {
        lamp: [0, 0.41, 0],
        parts: [
          [rod(0.08, 0.08, 0.26, 0, 0.13, 0), '#1f9bb5'],
          [rod(0.04, 0.08, 0.05, 0, 0.285, 0), '#1f9bb5'],
          [rod(0.045, 0.045, 0.06, 0, 0.34, 0), dark],
          [rod(0.082, 0.082, 0.06, 0, 0.14, 0), '#f4f1e8'],
        ],
      };
    case 'key':
      return {
        lamp: [0, 0.43, 0],
        parts: [
          [new THREE.TorusGeometry(0.09, 0.025, 8, 20).translate(0, 0.28, 0), '#e8a31e'],
          [box(0.04, 0.2, 0.04, 0, 0.1, 0), '#e8a31e'],
          [box(0.08, 0.035, 0.04, 0.055, 0.02, 0), '#e8a31e'],
          [box(0.06, 0.035, 0.04, 0.045, 0.09, 0), '#e8a31e'],
        ],
      };
    case 'toaster':
      return {
        lamp: [0.19, 0.16, 0],
        parts: [
          [box(0.34, 0.2, 0.2, 0, 0.13, 0), metal],
          [box(0.36, 0.03, 0.22, 0, 0.015, 0), dark],
          [box(0.26, 0.012, 0.035, 0, 0.232, -0.04), dark],
          [box(0.26, 0.012, 0.035, 0, 0.232, 0.04), dark],
          [box(0.2, 0.12, 0.025, 0, 0.27, 0.04), '#c98a45'],
          [box(0.03, 0.08, 0.05, -0.185, 0.13, 0), dark],
        ],
      };
    case 'walkie':
      return {
        lamp: [0.03, 0.27, 0],
        parts: [
          [box(0.13, 0.24, 0.07, 0, 0.12, 0), '#3f5b3a'],
          [box(0.09, 0.07, 0.01, 0, 0.17, 0.04), dark],
          [rod(0.009, 0.012, 0.2, -0.04, 0.34, 0), dark],
        ],
      };
    case 'beacon':
      return { lamp: [0, 0.16, 0], parts: [[rod(0.03, 0.06, 0.13, 0, 0.065, 0), dark]] };
  }
}

export function createProp(kind: PropKind) {
  const { parts, lamp } = shape(kind);
  const colour = new THREE.Color();
  const pieces = parts.map(([geometry, paint]) => {
    const count = geometry.getAttribute('position').count;
    colour.set(paint);
    const colours = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) colour.toArray(colours, i * 3);
    return geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  });
  const geometry = mergeGeometries(pieces);
  for (const piece of pieces) piece.dispose();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.15 });

  const bulb = new THREE.SphereGeometry(0.035, 10, 8);
  const off = new THREE.Color('#6a2016');
  const on = new THREE.Color('#ff5a36');
  const glass = new THREE.MeshBasicMaterial({ color: off, toneMapped: false });
  // L'alone fa notare il lampo anche a qualche metro.
  const halo = new THREE.MeshBasicMaterial({
    color: on,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const light = new THREE.Mesh(bulb, glass);
  const glow = new THREE.Mesh(bulb, halo);
  glow.scale.setScalar(3.4);
  glow.visible = false;
  light.position.set(...lamp);
  glow.position.set(...lamp);

  const group = new THREE.Group();
  group.name = `segnale-${kind}`;
  const body = new THREE.Mesh(geometry, material);
  body.castShadow = true;
  group.add(body, light, glow);

  return {
    group,
    lamp(lit: boolean): void {
      if (glow.visible === lit) return;
      glow.visible = lit;
      glass.color.copy(lit ? on : off);
    },
    dispose(): void {
      group.removeFromParent();
      for (const item of [geometry, material, bulb, glass, halo]) item.dispose();
    },
  };
}
