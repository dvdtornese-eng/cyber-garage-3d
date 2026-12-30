// Ciò che le superfici riflettono: piccoli ambienti disegnati all'avvio, senza immagini da scaricare.
// Danno anche la luce diffusa, quindi con un ambiente bastano pochissime luci di riempimento.

import {
  BackSide,
  BoxGeometry,
  BufferAttribute,
  Color,
  Mesh,
  MeshBasicMaterial,
  PMREMGenerator,
  Scene,
  SphereGeometry,
  Vector3,
  type Object3D,
  type Texture,
  type WebGLRenderer,
} from 'three';
import type { EnvironmentName } from '../contracts';
import { shared } from './dispose';

type Vec = readonly [number, number, number];

const box = new BoxGeometry();

/** Blocco luminoso o opaco: `power` oltre 1 è una sorgente di luce. */
function block(scene: Scene, color: string, power: number, size: Vec, at: Vec, inside = false): void {
  const material = new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power) });
  if (inside) material.side = BackSide;
  const mesh = new Mesh(box, material);
  mesh.scale.set(...size);
  mesh.position.set(...at);
  scene.add(mesh);
}

const BUILD: Record<EnvironmentName, (scene: Scene) => void> = {
  /** Pomeriggio limpido: sole caldo, cielo blu, prato e facciate all'orizzonte. */
  day(scene) {
    const dome = new SphereGeometry(50, 48, 32);
    const position = dome.getAttribute('position');
    const colors = new Float32Array(position.count * 3);
    const [ground, horizon, zenith] = [new Color('#8b8267'), new Color('#e3eef2'), new Color('#3f86d8')];
    const color = new Color();
    for (let i = 0; i < position.count; i++) {
      const up = position.getY(i) / 50;
      if (up < 0) color.lerpColors(horizon, ground, Math.min(1, -up * 9)).multiplyScalar(0.55);
      else color.lerpColors(horizon, zenith, Math.min(1, up * 1.9) ** 0.7).multiplyScalar(1.25);
      color.toArray(colors, i * 3);
    }
    dome.setAttribute('color', new BufferAttribute(colors, 3));
    scene.add(new Mesh(dome, new MeshBasicMaterial({ vertexColors: true, side: BackSide })));
    block(scene, '#ffe2b0', 26, [6, 6, 6], [20, 30, 24]);
    // Sagome che danno un disegno ai riflessi nei vetri.
    for (const [x, z, w, h, tint] of [
      [-30, 12, 14, 9, '#cdbfa6'],
      [-24, 28, 10, 6, '#5d7d45'],
      [2, 36, 16, 5, '#55763f'],
      [26, 22, 8, 7, '#d8cbb2'],
      [32, -6, 10, 6, '#5d7d45'],
      [-34, -14, 9, 11, '#bfb29b'],
    ] as const)
      block(scene, tint, 0.8, [w, h * 2, w], [x, 0, z]);
  },

  /** Officina: finestre alte, neon a soffitto, maxischermo ciano. */
  workshop(scene) {
    block(scene, '#8d8272', 0.42, [22, 8, 18], [0, 1.6, 0], true);
    block(scene, '#8a857d', 0.4, [22, 0.1, 18], [0, -2.3, 0]);
    for (const x of [-7.4, 7.4]) block(scene, '#d4ebff', 7, [2.6, 1.5, 0.1], [x, 2, -8.8]);
    for (const z of [-6, -2, 2, 6])
      for (const x of [-10.8, 10.8]) block(scene, '#dcefff', 7, [0.1, 1.5, 2.6], [x, 2, z]);
    for (const x of [-4, 4])
      for (const z of [-5.2, 0.2, 5.6]) block(scene, '#ffe9c8', 9, [2.4, 0.1, 0.5], [x, 3.8, z]);
    block(scene, '#3fd0ee', 1.6, [5.4, 2.2, 0.1], [0, 1.2, -8.7]);
  },

  /** Studio fotografico: grandi pannelli morbidi e strisce ai lati, per guardare un oggetto da vicino. */
  studio(scene) {
    block(scene, '#54647c', 0.5, [20, 20, 20], [0, 0, 0], true);
    block(scene, '#2a3346', 0.5, [20, 0.1, 20], [0, -6, 0]);
    block(scene, '#fff6ea', 7, [9, 0.1, 6], [0, 8, 1]);
    block(scene, '#dcebff', 5, [0.1, 7, 3], [-9, 2, 2]);
    block(scene, '#ffe6c8', 5, [0.1, 7, 2], [9, 2, 3]);
    block(scene, '#bfe6ff', 3, [8, 1.2, 0.1], [0, 5, -9]);
  },
};

/** Ogni ambiente si prepara la prima volta che serve e resta pronto. */
export function createEnvironments(renderer: WebGLRenderer): (name: EnvironmentName) => Texture {
  const ready = new Map<EnvironmentName, Texture>();
  return (name) => {
    let texture = ready.get(name);
    if (!texture) {
      const scene = new Scene();
      BUILD[name](scene);
      const generator = new PMREMGenerator(renderer);
      texture = generator.fromScene(scene, 0.015).texture;
      generator.dispose();
      scene.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        (node.material as MeshBasicMaterial).dispose();
        if (node.geometry !== box) node.geometry.dispose();
      });
      shared.add(texture);
      ready.set(name, texture);
    }
    return texture;
  };
}

/** Riflessi di una stanza vera: la guarda da un punto, prima che entri nella scena. */
export function createPhotographer(renderer: WebGLRenderer) {
  // Uno per tutte le stanze: i suoi shader si compilano una volta sola.
  const generator = new PMREMGenerator(renderer);
  return (objects: readonly Object3D[], at: Vec): Texture => {
    const scene = new Scene();
    const parents = objects.map((object) => object.parent);
    scene.add(...objects);
    const target = generator.fromScene(scene, 0.02, 0.05, 60, { size: 128, position: new Vector3(...at) });
    objects.forEach((object, i) => (parents[i] ? parents[i].add(object) : object.removeFromParent()));
    target.texture.addEventListener('dispose', () => target.dispose());
    return target.texture;
  };
}
