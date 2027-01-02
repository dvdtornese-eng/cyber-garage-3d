// La scena di «Decidi»: la cosa di cui si parla, sul tappetino, e lo schermo con le letture.

import * as THREE from 'three';
import type { SimAction } from '../../contracts';
import { createKit, softDisc, type Detail } from '../../explorer/kit';
import { createLabel } from '../label';
import { createWall } from '../workshop';
import { createEvidence, hasEvidence, type Card } from './evidence';
import { createForgottenBag, createHook, createLampModels, type Prop } from './props';

/** Ciò che serve ai banchi con una cosa vera davanti: i cartellini e com'è andata la scelta. */
export interface Facts {
  cards: readonly Card[];
  right: boolean | null;
}

export interface DecideScene {
  group: THREE.Group;
  /** `screen`: una riga per lettura. `mood`: come si vede la scena. */
  set(mood: string, screen: readonly string[], seen: readonly string[], facts: Facts): void;
  /** Una lettura toccata nella scena. */
  pick?(ray: THREE.Raycaster): SimAction | null;
  update(delta: number): void;
  focus(): { center: THREE.Vector3; radius: number; direction: THREE.Vector3 };
}

/** Quanto pendono le foglie, di che colore sono, com'è la terra. */
const MOODS: Record<string, { droop: number; leaf: number; soil: number; water: boolean }> = {
  dry: { droop: 0.55, leaf: 0x6f8f3a, soil: 0x9a7650, water: false },
  wilted: { droop: 1.15, leaf: 0x8a8436, soil: 0xab8a62, water: false },
  good: { droop: -0.15, leaf: 0x3f9a3c, soil: 0x3d2a1a, water: false },
  flooded: { droop: 0.35, leaf: 0x93a23a, soil: 0x2a1d12, water: true },
};

const PROPS: Record<string, (detail: Detail) => Prop> = {
  hook: createHook,
  plan: createLampModels,
  bag: createForgottenBag,
};
/** Quanto dura una reazione, in secondi. */
const REACTION = 1.1;

/** `calm`: con «riduci movimento» si passa subito alla posa finale. */
export function createDecideScene(detail: Detail, look: string, calm: boolean): DecideScene {
  if (hasEvidence(look)) {
    const { show, ...evidence } = createEvidence(detail, look, calm);
    return { ...evidence, set: (mood, _screen, _seen, facts) => show({ mood, ...facts }) };
  }
  const high = detail === 'high';
  const group = new THREE.Group();
  const wall = createWall(detail);
  wall.position.set(0, -0.35, -3);
  const still = createKit(1, detail);
  still.box([7, 0.1, 4], 0x2f3b36, [0, -0.06, 0.1], 'rubber', 0.04);
  group.add(wall);

  // Foglie, terra e acqua cambiano con le scelte: stanno fuori dal disegno unito.
  const leafMaterial = new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide });
  const soilMaterial = new THREE.MeshStandardMaterial({ roughness: 1 });
  const leaves: THREE.Group[] = [];
  let water: THREE.Mesh | null = null;

  if (look === 'plant') {
    const x = -0.9;
    still.lathe(
      [
        [0, 0],
        [0.62, 0],
        [0.8, 1.05],
        [0.9, 1.08],
        [0.9, 1.22],
        [0.78, 1.22],
        [0.76, 1.08],
        [0, 1.08],
      ],
      0xb4572c,
      [x, 0, 0],
      'matte',
      40,
    );
    const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.06, high ? 40 : 20), soilMaterial);
    soil.position.set(x, 1.12, 0);
    soil.receiveShadow = true;
    water = new THREE.Mesh(
      new THREE.CylinderGeometry(0.74, 0.74, 0.02, high ? 40 : 20),
      new THREE.MeshStandardMaterial({ color: 0x6fa9c9, roughness: 0.08, transparent: true, opacity: 0.7 }),
    );
    water.position.set(x, 1.17, 0);
    group.add(soil, water);

    const blade = new THREE.SphereGeometry(0.22, high ? 16 : 10, high ? 10 : 6);
    blade.scale(1, 0.14, 0.62);
    blade.translate(0.24, 0, 0);
    const stem = new THREE.MeshStandardMaterial({ color: 0x5c7a2e, roughness: 0.8 });
    const stalk = new THREE.CylinderGeometry(0.018, 0.028, 1, 8);
    stalk.translate(0, 0.5, 0);
    const plants: [number, number, number][] = [
      [0, 0, 0.85],
      [-0.28, 0.15, 0.6],
      [0.3, -0.1, 0.68],
      [0.05, 0.3, 0.45],
      [-0.1, -0.3, 0.55],
    ];
    plants.forEach(([dx, dz, height], i) => {
      const rod = new THREE.Mesh(stalk, stem);
      rod.scale.y = height;
      rod.position.set(x + dx, 1.12, dz);
      rod.castShadow = true;
      group.add(rod);
      for (const [level, count] of [
        [1, 4],
        [0.62, 2],
      ] as const)
        for (let n = 0; n < count; n++) {
          const leaf = new THREE.Group();
          leaf.position.set(x + dx, 1.12 + height * level, dz);
          leaf.rotation.y = (n / count) * Math.PI * 2 + i * 0.9 + level;
          const mesh = new THREE.Mesh(blade, leafMaterial);
          mesh.castShadow = mesh.receiveShadow = true;
          leaf.add(mesh);
          leaves.push(leaf);
          group.add(leaf);
        }
    });
    // La sonda infilata nella terra, con il filo fino allo strumento.
    for (const side of [-0.07, 0.07])
      still.box([0.04, 0.4, 0.02], 0xc9ced4, [x + 0.5 + side, 1.3, 0.35], 'metal', 0);
    still.box([0.24, 0.16, 0.06], 0x1f5c3a, [x + 0.5, 1.56, 0.35], 'gloss', 0.02);
    still.tube(
      [
        [x + 0.5, 1.64, 0.35],
        [x + 0.9, 1.9, 0.4],
        [x + 1.3, 0.2, 0.6],
        [0.9, 0.1, 0.4],
      ],
      0.025,
      0x2a2622,
      'rubber',
    );
  }

  // Lo strumento con lo schermo.
  still.box([2.3, 1.5, 0.35], 0xe8740c, [1.4, 0.78, 0.15], 'gloss', 0.08);
  still.box([2.05, 1.18, 0.04], 0x11160c, [1.4, 0.84, 0.34], 'matte', 0.02);
  still.cylinder(0.08, 0.06, 0x221e19, [0.6, 0.15, 0.34], 'gloss', 20);
  group.add(still.build('banco'));
  const lines = [0, 1, 2].map(() => {
    const line = createLabel(1.9, 0.34, '#b8ff3a', '#11160c');
    line.mesh.position.set(1.4, 0.84, 0.37);
    group.add(line.mesh);
    return line;
  });

  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: softDisc(0xffd9a0, 0.5), transparent: true, depthWrite: false }),
  );
  halo.scale.set(2.6, 2.6, 1);
  halo.position.set(-0.9, 1.9, -0.6);
  if (look === 'plant') group.add(halo);

  const prop = PROPS[look]?.(detail) ?? null;
  if (prop) group.add(prop.group);
  let now = 'start';
  let latest = '';
  let amount = 1;
  let time = 0;
  const pose = () => prop?.pose(now, amount, calm ? 0 : time, latest);

  return {
    group,
    update(delta) {
      time += delta;
      amount = Math.min(1, amount + delta / REACTION);
      pose();
    },
    set(mood, screen, seen) {
      if (mood !== now) {
        now = mood;
        amount = calm ? 1 : 0;
      }
      latest = seen.at(-1) ?? '';
      pose();
      const shown = MOODS[mood] ?? MOODS.dry!;
      leafMaterial.color.set(shown.leaf);
      soilMaterial.color.set(shown.soil);
      if (water) water.visible = shown.water;
      for (const leaf of leaves) leaf.rotation.z = -shown.droop;
      // Le letture stanno al centro dello schermo: due larghe, tre più vicine.
      const gap = screen.length > 2 ? 0.36 : 0.46;
      lines.forEach((line, i) => {
        line.mesh.visible = i < screen.length;
        if (!line.mesh.visible) return;
        line.mesh.position.y = 0.85 + ((screen.length - 1) / 2 - i) * gap;
        line.write(screen[i]!);
      });
    },
    focus: () => ({
      center: new THREE.Vector3(0.1, 1, 0),
      radius: 2.2,
      direction: new THREE.Vector3(0.05, 0.45, 1),
    }),
  };
}
