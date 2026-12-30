// La parete dell'officina dietro il banco (pannello forato, attrezzi appesi, mensola, lampada) e l'usura
// della vernice. Si usa nelle scene delle attività che hanno un banco visto di lato.

import * as THREE from 'three';
import { createKit, softDisc, type Detail, type Kit } from '../explorer/kit';
import { grayTexture } from '../explorer/textures';

/** Numeri ripetibili: la parete è la stessa a ogni visita. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

const BOARD = 0x8a6038;
const PLANK = 0x5d3b22;
const STEEL = 0x8f959c;
const DARK = 0x221e19;
const GRIP = 0xc2620c;

function ring(kit: Kit, radius: number, thick: number, color: number, x: number, y: number, z: number): void {
  kit.add(new THREE.TorusGeometry(radius, thick, 8, 32), color, [x, y, z], 'rubber');
}

/** Chiave fissa appesa: stelo e due teste aperte. */
function spanner(kit: Kit, x: number, y: number, length: number): void {
  kit.box([0.08, length, 0.05], STEEL, [x, y, 0.08], 'brushed', 0.02);
  for (const end of [-1, 1])
    kit.add(
      new THREE.TorusGeometry(0.11, 0.045, 8, 20, Math.PI * 1.5).rotateZ(end * (Math.PI / 2) + 0.8),
      STEEL,
      [x, y + (end * length) / 2, 0.08],
      'brushed',
    );
}

function hammer(kit: Kit, x: number, y: number): void {
  kit.box([0.11, 0.95, 0.09], PLANK, [x, y, 0.1], 'matte', 0.04);
  kit.box([0.13, 0.36, 0.11], DARK, [x, y - 0.32, 0.1], 'rubber', 0.04);
  kit.box([0.52, 0.17, 0.15], STEEL, [x, y + 0.52, 0.1], 'brushed', 0.04);
}

function screwdrivers(kit: Kit, x: number, y: number): void {
  kit.box([1.1, 0.09, 0.16], DARK, [x, y, 0.1], 'matte', 0.02);
  [0.5, 0.42, 0.58, 0.36].forEach((length, i) => {
    const at = x - 0.39 + i * 0.26;
    kit.cylinder(0.075, 0.3, i % 2 ? DARK : GRIP, [at, y + 0.16, 0.16], 'gloss', 16);
    kit.cylinder(0.022, length, STEEL, [at, y - length / 2, 0.16], 'metal', 10);
  });
}

function pliers(kit: Kit, x: number, y: number): void {
  for (const side of [-1, 1]) {
    kit.tube(
      [
        [x + side * 0.2, y - 0.5, 0.1],
        [x + side * 0.12, y - 0.1, 0.1],
        [x, y + 0.08, 0.1],
      ],
      0.05,
      GRIP,
      'rubber',
    );
    kit.box([0.05, 0.34, 0.05], STEEL, [x + side * 0.035, y + 0.25, 0.1], 'brushed', 0.01);
  }
  kit.cylinder(0.05, 0.05, DARK, [x, y + 0.08, 0.15], 'metal', 12);
}

/** Cassettini e barattoli sulla mensola. */
function shelf(kit: Kit, x: number, y: number, width: number, random: () => number): void {
  kit.box([width, 0.11, 0.6], PLANK, [x, y, 0.3], 'matte', 0.02);
  for (const side of [-1, 1])
    kit.box([0.07, 0.4, 0.45], DARK, [x + side * (width / 2 - 0.2), y - 0.24, 0.24], 'matte');
  const colors = [0x3d4a52, 0x7a5a2c, 0x46533a, 0x6e2f22, 0x54504a];
  for (let at = x - width / 2 + 0.3; at < x + width / 2 - 0.3;) {
    const wide = 0.3 + random() * 0.32;
    const high = 0.26 + random() * 0.34;
    const color = colors[Math.floor(random() * colors.length)]!;
    if (random() > 0.35) {
      kit.box([wide, high, 0.42], color, [at + wide / 2, y + 0.06 + high / 2, 0.3], 'matte', 0.035);
      kit.box([wide * 0.6, 0.09, 0.02], 0xd8cdb4, [at + wide / 2, y + 0.06 + high * 0.55, 0.52], 'matte', 0);
    } else {
      kit.cylinder(wide / 2, high, color, [at + wide / 2, y + 0.06 + high / 2, 0.3], 'gloss', 20);
      kit.cylinder(wide / 2 + 0.01, 0.07, STEEL, [at + wide / 2, y + 0.08 + high, 0.3], 'brushed', 20);
    }
    at += wide + 0.08;
  }
}

/**
 * La parete, larga 14 e alta 5 unità della scena: chi la usa la sposta dietro il suo banco.
 * È tutta scura e calda, così non ruba l'occhio a ciò che si tocca.
 */
export function createWall(detail: Detail): THREE.Group {
  const random = seeded(41);
  const kit = createKit(1, detail);
  kit.box([14, 0.16, 0.2], DARK, [0, 0.02, 0], 'matte');
  for (let x = -7; x < 7; x += 1.4)
    kit.box([1.37, 5, 0.12], x % 2.8 === 0 ? 0x4a3526 : 0x433022, [x + 0.7, 2.5, -0.1], 'matte', 0.02);

  // Pannelli forati con la cornice.
  for (const [cx, width] of [
    [-2.4, 3.8],
    [2.5, 3.6],
  ] as const) {
    kit.box([width, 2.3, 0.08], BOARD, [cx, 2.15, 0], 'matte', 0.02);
    for (const side of [-1, 1]) {
      kit.box([0.1, 2.4, 0.12], DARK, [cx + side * (width / 2), 2.15, 0.02], 'brushed');
      kit.box([width + 0.1, 0.1, 0.12], DARK, [cx, 2.15 + side * 1.18, 0.02], 'brushed');
    }
    for (let x = cx - width / 2 + 0.2; x < cx + width / 2 - 0.1; x += 0.24)
      for (let y = 1.16; y < 3.2; y += 0.24)
        kit.add(new THREE.CircleGeometry(0.028, 8), 0x2a1c10, [x, y, 0.045], 'matte');
  }
  spanner(kit, -3.9, 2.2, 0.9);
  spanner(kit, -3.55, 2.3, 0.72);
  spanner(kit, -3.22, 2.38, 0.56);
  hammer(kit, -2.45, 2.05);
  pliers(kit, -1.5, 2.3);
  screwdrivers(kit, 1.75, 2.55);
  for (let i = 0; i < 5; i++)
    ring(kit, 0.4 - i * 0.012, 0.028, i % 2 ? DARK : 0x39332b, 3.45, 2.15, 0.1 + i * 0.03);
  kit.cylinder(0.04, 0.2, STEEL, [3.45, 2.57, 0.1], 'metal', 10);
  ring(kit, 0.24, 0.07, 0x9c7a12, 2.55, 1.6, 0.11);

  shelf(kit, -2.3, 3.75, 3.6, random);
  shelf(kit, 2.6, 3.6, 3.2, random);
  shelf(kit, 0.1, 0.75, 1.3, random);

  // La lampada a braccio, di lato, e il suo alone.
  kit.tube(
    [
      [-5.5, 0.1, 0.3],
      [-5.2, 1.9, 0.35],
      [-4.6, 2.75, 0.6],
    ],
    0.05,
    DARK,
    'brushed',
  );
  kit.add(new THREE.ConeGeometry(0.34, 0.38, 24, 1, true).rotateZ(0.6), GRIP, [-4.45, 2.72, 0.65], 'gloss');
  kit.add(new THREE.SphereGeometry(0.11, 16, 12), 0xffe2b0, [-4.38, 2.58, 0.66], 'glow');

  const wall = kit.build('parete');
  wall.traverse((node) => {
    // Dietro a tutto: non fa ombra sul banco.
    node.castShadow = false;
  });
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: softDisc(0xffb45e, 0.55), transparent: true, depthWrite: false }),
  );
  halo.scale.set(3.4, 3.4, 1);
  halo.position.set(-4.2, 2.3, 0.75);
  wall.add(halo);
  wall.traverse((node) => (node.raycast = () => {}));
  return wall;
}

/** Vernice usata: righe sottili chiare e aloni di sporco. Il colore resta quello dei vertici. */
function wearTexture(): THREE.DataTexture {
  const size = 256;
  const random = seeded(17);
  const marks = new Float32Array(size * size);
  const put = (x: number, y: number, value: number) => {
    const [ix, iy] = [((Math.round(x) % size) + size) % size, ((Math.round(y) % size) + size) % size];
    marks[iy * size + ix] = value;
  };
  for (let i = 0; i < 26; i++) {
    const [cx, cy, radius] = [random() * size, random() * size, 5 + random() * 20];
    for (let y = -radius; y < radius; y++)
      for (let x = -radius; x < radius; x++) {
        const d = Math.hypot(x, y) / radius;
        if (d < 1 && random() > d) put(cx + x, cy + y, -0.2 * (1 - d) - random() * 0.05);
      }
  }
  for (let i = 0; i < 150; i++) {
    let [x, y] = [random() * size, random() * size];
    const angle = random() * Math.PI;
    const value = random() > 0.3 ? 0.12 : -0.3;
    for (let step = 0; step < 3 + random() * random() * 34; step++) {
      put(x, y, value);
      x += Math.cos(angle);
      y += Math.sin(angle);
    }
  }
  const texture = grayTexture(
    size,
    (u, v) => 0.88 + marks[Math.floor(v * size) * size + Math.floor(u * size)]!,
  );
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Dà alla vernice lucida di un gruppo l'usura e gli spigoli consumati, che prendono più luce. */
export function weather(group: THREE.Object3D): void {
  let map: THREE.DataTexture | null = null;
  const edge = new THREE.Color();
  const color = new THREE.Color();
  group.traverse((node) => {
    if (!(node instanceof THREE.Mesh) || node.userData.finish !== 'gloss') return;
    const geometry = node.geometry as THREE.BufferGeometry;
    const normal = geometry.getAttribute('normal');
    const colors = geometry.getAttribute('color');
    for (let i = 0; i < colors.count; i++) {
      const [x, y, z] = [Math.abs(normal.getX(i)), Math.abs(normal.getY(i)), Math.abs(normal.getZ(i))];
      // Uno smusso guarda a metà fra due assi.
      if (z < 0.25 || z > 0.9 || Math.max(x, y) < 0.2) continue;
      color.fromBufferAttribute(colors, i);
      edge.copy(color).lerp(new THREE.Color(0xffd9a0), 0.55);
      colors.setXYZ(i, edge.r, edge.g, edge.b);
    }
    colors.needsUpdate = true;
    const material = node.material as THREE.MeshStandardMaterial;
    material.map = map ??= wearTexture();
    material.roughness = 0.24;
    material.needsUpdate = true;
  });
}
