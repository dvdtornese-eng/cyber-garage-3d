// Gli oggetti del banco «Visore», costruiti nel codice finché non arrivano i modelli veri:
// la mensola con le tre forme, le telecamerine sul binario, il visore aperto.

import * as THREE from 'three';
import { contactShadow, createKit, type Detail } from '../../explorer/kit';
import { wood } from '../../explorer/textures';
import { SCREEN, type ShapeId } from './screens';

const ALUMINIUM = 0x8f959c;
const SHELL = 0x24211e;
const FOAM = 0x171513;
const PLANK = 0x9a6a42;
const DARK_WOOD = 0x5d3b22;

/** La mensola parte dalla quota `SHELF`; le forme stanno a distanze diverse dalle telecamere. */
export const SHELF = 0.42;
export const ON_SHELF: Record<ShapeId, { x: number; z: number }> = {
  cubo: { x: -0.05, z: -0.85 },
  sfera: { x: -1.2, z: -1.5 },
  cono: { x: 1.15, z: -2.25 },
};

/** Venatura sulle parti di legno di un gruppo: il colore resta quello dei vertici. */
function grained(group: THREE.Group, detail: Detail): THREE.Group {
  const map = wood(5, detail === 'high' ? 512 : 256);
  group.traverse((node) => {
    if (node instanceof THREE.Mesh && node.userData.finish === 'matte') {
      const material = node.material as THREE.MeshStandardMaterial;
      material.map = map;
      material.needsUpdate = true;
    }
  });
  return group;
}

export function buildShelf(detail: Detail): THREE.Group {
  const group = new THREE.Group();
  const board = createKit(1, detail);
  board.box([3.7, 0.12, 2.25], PLANK, [0, SHELF - 0.06, -1.65], 'matte', 0.03);
  for (const x of [-1.65, 1.65])
    for (const z of [-2.6, -0.72])
      board.box([0.14, SHELF - 0.12, 0.14], DARK_WOOD, [x, (SHELF - 0.12) / 2, z], 'matte', 0.025);
  group.add(grained(board.build('mensola'), detail));
  // Le righe delle distanze e le viti.
  const marks = createKit(1, detail);
  for (const { z } of Object.values(ON_SHELF))
    marks.box([3.5, 0.004, 0.018], 0xd8cdb4, [0, SHELF + 0.002, z], 'matte', 0);
  for (const x of [-1.72, 1.72])
    for (const z of [-2.65, -0.65]) marks.cylinder(0.03, 0.02, ALUMINIUM, [x, SHELF, z], 'metal', 12);
  group.add(marks.build('righe'), contactShadow(3.9, 2.5, 0.003, 0.6));
  group.children.at(-1)!.position.z = -1.65;
  return group;
}

/** Una forma vera, poggiata sulla mensola. */
export function buildShape(id: ShapeId, detail: Detail): THREE.Group {
  const kit = createKit(1, detail);
  if (id === 'cubo') kit.box([0.5, 0.5, 0.5], 0xc4935f, [0, 0.25, 0], 'matte', 0.035);
  if (id === 'sfera') {
    // La sfera d'acciaio sta sul suo anello tornito.
    kit.lathe(
      [
        [0.13, 0],
        [0.22, 0],
        [0.2, 0.07],
        [0.15, 0.08],
        [0.13, 0.05],
      ],
      SHELL,
      [0, 0, 0],
      'gloss',
      40,
    );
    kit.add(new THREE.SphereGeometry(0.28, 40, 28), 0xd5d8dc, [0, 0.32, 0], 'metal');
  }
  if (id === 'cono') {
    kit.lathe(
      [
        [0, 0],
        [0.29, 0],
        [0.3, 0.04],
        [0.02, 0.66],
        [0, 0.67],
      ],
      0xa5533a,
      [0, 0, 0],
      'gloss',
      40,
    );
  }
  const built = kit.build(id);
  const group = id === 'cubo' ? grained(built, detail) : built;
  group.add(contactShadow(0.75, 0.75, 0.007, 0.7));
  return group;
}

/** Una telecamerina vista da dietro: scheda, viti e cavo; l'obiettivo guarda le forme. */
export function buildCamera(detail: Detail, side: number): { group: THREE.Group; led: THREE.Mesh } {
  const group = new THREE.Group();
  const kit = createKit(1, detail);
  kit.box([0.22, 0.05, 0.24], ALUMINIUM, [0, 0.025, 0], 'brushed', 0.015);
  kit.box([0.07, 0.1, 0.08], SHELL, [0, 0.09, 0], 'matte', 0.015);
  kit.box([0.3, 0.26, 0.17], 0x3b3e42, [0, 0.27, 0], 'brushed', 0.035);
  for (const [radius, length, z, color] of [
    [0.105, 0.1, -0.13, SHELL],
    [0.085, 0.08, -0.21, ALUMINIUM],
    [0.06, 0.02, -0.255, 0x12263a],
  ] as const)
    kit.add(
      new THREE.CylinderGeometry(radius, radius, length, 28).rotateX(Math.PI / 2),
      color,
      [0, 0.27, z],
      color === ALUMINIUM ? 'brushed' : 'gloss',
    );
  kit.box([0.23, 0.19, 0.015], 0x2f5a41, [0, 0.27, 0.092], 'gloss', 0.005);
  kit.box([0.09, 0.07, 0.02], SHELL, [-0.02, 0.28, 0.105], 'matte', 0.005);
  for (let i = 0; i < 5; i++)
    kit.box([0.014, 0.03, 0.008], 0xd0b063, [-0.06 + i * 0.022, 0.2, 0.104], 'metal', 0);
  for (const x of [-0.09, 0.09])
    for (const y of [0.2, 0.34])
      kit.add(
        new THREE.CylinderGeometry(0.014, 0.014, 0.012, 10).rotateX(Math.PI / 2),
        ALUMINIUM,
        [x, y, 0.105],
        'metal',
      );
  kit.tube(
    [
      [0.06 * side, 0.18, 0.1],
      [0.14 * side, 0.08, 0.17],
      [0.2 * side, 0.02, 0.12],
    ],
    0.016,
    FOAM,
    'rubber',
  );
  group.add(kit.build('telecamera'));
  const led = new THREE.Mesh(
    new THREE.SphereGeometry(0.028, 12, 8),
    new THREE.MeshBasicMaterial({ color: 0x8fdc14, toneMapped: false }),
  );
  led.position.set(0, 0.41, 0.03);
  group.add(led);
  return { group, led };
}

/** Il binario delle telecamere e, davanti, la guida del cursore. */
export function buildRail(detail: Detail): THREE.Group {
  const group = new THREE.Group();
  const kit = createKit(1, detail);
  for (const z of [-0.07, 0.07])
    kit.add(
      new THREE.CylinderGeometry(0.022, 0.022, 2.7, 12).rotateZ(Math.PI / 2),
      0xc9ced4,
      [0, 0.1, z],
      'metal',
    );
  for (const x of [-1.38, 1.38]) {
    kit.box([0.14, 0.16, 0.3], SHELL, [x, 0.08, 0], 'matte', 0.025);
    kit.cylinder(0.025, 0.02, ALUMINIUM, [x, 0.17, 0], 'metal', 10);
  }
  kit.box([2.1, 0.06, 0.4], 0x4a4d52, [0, 0.03, 0.42], 'brushed', 0.02);
  kit.box([1.76, 0.015, 0.05], FOAM, [0, 0.065, 0.34], 'rubber', 0.005);
  group.add(kit.build('binario'), contactShadow(3, 0.9, 0.004, 0.55));
  group.children.at(-1)!.position.z = 0.15;
  return group;
}

/** Il cursore: arancione, perché si può prendere. */
export function buildKnob(detail: Detail): THREE.Group {
  const kit = createKit(1, detail);
  kit.cylinder(0.095, 0.1, 0xfa9f0b, [0, 0.05, 0], 'gloss', 28);
  kit.cylinder(0.06, 0.03, ALUMINIUM, [0, 0.115, 0], 'brushed', 28);
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    kit.box(
      [0.012, 0.075, 0.012],
      0xc2620c,
      [Math.cos(angle) * 0.095, 0.05, Math.sin(angle) * 0.095],
      'matte',
      0,
    );
  }
  return kit.build('cursore');
}

/** Dove stanno i due schermetti nel visore. */
export const EYEPIECE = { x: 0.84, y: 0.66, z: 2.12, tilt: -0.68 };

/** Il visore senza coperchio: guscio, imbottitura, cavo piatto, schedina e le lenti appoggiate di fianco. */
export function buildVisor(detail: Detail): THREE.Group {
  const group = new THREE.Group();
  const kit = createKit(1, detail);
  const z = EYEPIECE.z;
  kit.box([3.5, 0.07, 1], SHELL, [0, 0.06, z], 'matte', 0.03);
  kit.box([3.5, 0.5, 0.09], SHELL, [0, 0.28, z - 0.48], 'matte', 0.04);
  for (const side of [-1, 1]) {
    kit.box([0.1, 0.38, 1], SHELL, [side * 1.72, 0.22, z], 'matte', 0.045);
    // La parte davanti, con l'incavo per il naso in mezzo.
    kit.box([1.48, 0.17, 0.1], SHELL, [side * 1.01, 0.12, z + 0.47], 'matte', 0.04);
    kit.tube(
      [
        [side * 1.68, 0.24, z + 0.52],
        [side * 0.5, 0.24, z + 0.55],
        [side * 0.28, 0.16, z + 0.55],
      ],
      0.075,
      FOAM,
      'rubber',
    );
    // Attacco e capo della fascia elastica.
    kit.box([0.12, 0.09, 0.26], 0x4a4d52, [side * 1.79, 0.26, z - 0.1], 'brushed', 0.02);
    kit.tube(
      [
        [side * 1.82, 0.26, z - 0.2],
        [side * 2.02, 0.05, z - 0.55],
        [side * 1.8, 0.04, z - 0.85],
      ],
      0.05,
      0x3d362c,
      'rubber',
    );
    // La cornice dello schermetto, inclinata come lui, con le sue viti.
    const tilt = new THREE.Matrix4().makeRotationX(EYEPIECE.tilt);
    tilt.setPosition(side * EYEPIECE.x, EYEPIECE.y, z);
    kit.place(tilt);
    kit.box([SCREEN.width + 0.09, SCREEN.height + 0.09, 0.07], 0x3b3e42, [0, 0, -0.04], 'brushed', 0.025);
    for (const x of [-1, 1])
      for (const y of [-1, 1])
        kit.add(
          new THREE.CylinderGeometry(0.018, 0.018, 0.014, 10).rotateX(Math.PI / 2),
          ALUMINIUM,
          [x * (SCREEN.width / 2 + 0.018), y * (SCREEN.height / 2 + 0.018), 0.002],
          'metal',
        );
    kit.place(null);
  }
  // Il cavo piatto arancio va dagli schermetti alla schedina.
  for (let i = 0; i < 6; i++)
    kit.tube(
      [
        [-0.07 + i * 0.022, 0.5, z - 0.2],
        [-0.07 + i * 0.022, 0.2, z - 0.1],
        [-0.07 + i * 0.022, 0.13, z + 0.12],
      ],
      0.009,
      0xc2620c,
      'matte',
    );
  kit.box([0.3, 0.03, 0.34], 0x2f5a41, [0, 0.11, z + 0.22], 'gloss', 0.008);
  kit.box([0.1, 0.03, 0.1], SHELL, [0, 0.135, z + 0.24], 'matte', 0.008);
  for (let i = 0; i < 6; i++)
    kit.box([0.03, 0.016, 0.014], 0xd0b063, [-0.11 + i * 0.044, 0.13, z + 0.34], 'metal', 0);
  group.add(kit.build('visore'), contactShadow(4.1, 1.5, 0.004, 0.7));
  group.children.at(-1)!.position.z = z;
  for (const side of [-1, 1]) group.add(buildLens(detail, side * 2.2, z + 0.1));
  return group;
}

/** Una lente tolta dal visore, appoggiata sul tappetino. */
function buildLens(detail: Detail, x: number, z: number): THREE.Group {
  const group = new THREE.Group();
  const kit = createKit(1, detail);
  kit.add(new THREE.TorusGeometry(0.22, 0.04, 12, 40).rotateX(Math.PI / 2), SHELL, [0, 0.04, 0], 'gloss');
  group.add(kit.build('ghiera'));
  const glass = new THREE.Mesh(
    new THREE.SphereGeometry(0.4, 32, 8, 0, Math.PI * 2, 0, 0.55),
    new THREE.MeshStandardMaterial({
      color: 0x9fc4c8,
      roughness: 0.06,
      metalness: 0.4,
      transparent: true,
      opacity: 0.45,
    }),
  );
  glass.position.y = -0.3;
  group.add(glass, contactShadow(0.65, 0.65, 0.005, 0.6));
  group.position.set(x, 0, z);
  return group;
}
