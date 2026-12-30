// Attrezzi per costruire modelli in codice: pochi materiali, colori nei vertici, geometrie unite.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** 'matte' plastica e vetroresina, 'metal' riflette, 'glow' brilla di luce propria. */
export type Finish = 'matte' | 'metal' | 'glow';

type Vec = readonly [number, number, number];

export interface Kit {
  /** Aggiunge una geometria già pronta; la geometria diventa del kit. */
  add(geometry: THREE.BufferGeometry, color: number, at?: Vec, finish?: Finish): void;
  box(size: Vec, color: number, at?: Vec, finish?: Finish, radius?: number): void;
  cylinder(radius: number, height: number, color: number, at?: Vec, finish?: Finish, segments?: number): void;
  /** Gruppo con una mesh per ogni finitura usata. Il kit resta vuoto. */
  build(name: string): THREE.Group;
}

/** `scale` converte le misure di disegno in metri. */
export function createKit(scale = 1): Kit {
  const layers: Record<Finish, THREE.BufferGeometry[]> = { matte: [], metal: [], glow: [] };

  const add: Kit['add'] = (geometry, color, at = [0, 0, 0], finish = 'matte') => {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    if (flat !== geometry) geometry.dispose();
    flat.deleteAttribute('uv');
    flat.clearGroups();
    flat.translate(at[0], at[1], at[2]).scale(scale, scale, scale);
    const { r, g, b } = new THREE.Color(color);
    const count = flat.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3);
    flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    layers[finish].push(flat);
  };

  return {
    add,
    box(size, color, at, finish, radius = 0) {
      const [w, h, d] = size;
      const rounded = Math.min(radius, w / 2.1, h / 2.1, d / 2.1);
      add(
        rounded > 0 ? new RoundedBoxGeometry(w, h, d, 2, rounded) : new THREE.BoxGeometry(w, h, d),
        color,
        at,
        finish,
      );
    },
    cylinder(radius, height, color, at, finish, segments = 16) {
      add(new THREE.CylinderGeometry(radius, radius, height, segments), color, at, finish);
    },
    build(name) {
      const group = new THREE.Group();
      group.name = name;
      for (const finish of Object.keys(layers) as Finish[]) {
        const list = layers[finish];
        if (list.length === 0) continue;
        const merged = mergeGeometries(list)!;
        list.forEach((geometry) => geometry.dispose());
        layers[finish] = [];
        const mesh = new THREE.Mesh(merged, material(finish));
        mesh.userData.finish = finish;
        group.add(mesh);
      }
      return group;
    },
  };
}

function material(finish: Finish): THREE.Material {
  if (finish === 'metal') {
    return new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: 0x8899aa });
  }
  if (finish === 'glow') return new THREE.MeshBasicMaterial({ vertexColors: true });
  return new THREE.MeshLambertMaterial({ vertexColors: true });
}

/** Alone tondo sfumato, disegnato senza canvas: serve per ombre morbide e bagliori. */
export function softDisc(color: number, strength = 1): THREE.DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  const { r, g, b } = new THREE.Color(color).convertLinearToSRGB();
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const distance = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2);
      const alpha = Math.max(0, 1 - distance) ** 2 * strength;
      data.set([r * 255, g * 255, b * 255, Math.min(255, alpha * 255)], (y * size + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
