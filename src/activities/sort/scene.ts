// La scena di «Smista»: gli scomparti sul banco, i pezzi in attesa davanti e quelli già al loro posto.

import * as THREE from 'three';
import { createKit, type Detail } from '../../explorer/kit';
import type { SortItem, SortState } from '../../simulation/sort';
import { createLabel } from '../label';
import { createWall } from '../workshop';

const BIN = { width: 1.7, depth: 1.5, gap: 0.25, z: -0.75 };
const WAITING = { z: 1.15, step: 0.8 };
const LIFT = 0.28;
export const CARD = { width: 0.72, height: 0.5 };

/** Dove sta il pezzo `n` di `total` dentro uno scomparto, rispetto al suo centro. */
export function seat(look: SortItem['look'], n: number, total: number): number {
  const from = n - (total - 1) / 2;
  // I biglietti non si devono coprire: sopra c'è scritto ciò che serve leggere.
  if (look === 'card') return from * (CARD.width + 0.04);
  // I LED lasciano libero il «+».
  return from * 0.55 + 0.1;
}

export interface SortView {
  state: SortState;
  selected: string;
}

export interface SortScene {
  group: THREE.Group;
  set(view: SortView): void;
  pick(ray: THREE.Raycaster): { item: string } | { bin: string } | null;
  update?(delta: number): void;
  focus(): { center: THREE.Vector3; radius: number; direction: THREE.Vector3 };
}

/** Un LED coricato, con le gambe verso chi guarda: quella lunga sta a sinistra, dalla parte del «+». */
function buildLed(item: SortItem, detail: Detail): THREE.Group {
  const group = new THREE.Group();
  const kit = createKit(1, detail);
  const round = detail === 'high' ? 20 : 12;
  const color = Number(`0x${item.color.slice(1)}`);
  kit.add(
    new THREE.CylinderGeometry(0.2, 0.2, 0.34, round).rotateX(Math.PI / 2),
    color,
    [0, 0.22, -0.2],
    'gloss',
  );
  kit.add(
    new THREE.SphereGeometry(0.2, round, round / 2, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(-Math.PI / 2),
    color,
    [0, 0.22, -0.37],
    'gloss',
  );
  // Il collarino, fra il corpo e le gambe.
  kit.add(
    new THREE.CylinderGeometry(0.23, 0.23, 0.05, round).rotateX(Math.PI / 2),
    0xd8d2c4,
    [0, 0.22, -0.02],
  );
  group.add(kit.build('led'));
  const legs = createKit(1, detail);
  for (const [side, length] of [
    [-1, 0.74],
    [1, 0.34],
  ] as const)
    legs.box([0.065, 0.065, length], 0xc9ced4, [side * 0.09, 0.2, -0.03 + length / 2], 'metal', 0);
  group.add(legs.build('gambe'));
  return group;
}

function buildCard(text: string): THREE.Group {
  const group = new THREE.Group();
  const card = createLabel(CARD.width, CARD.height);
  card.write(text);
  card.mesh.rotation.x = -Math.PI / 2;
  card.mesh.position.y = 0.06;
  group.add(card.mesh);
  return group;
}

export function createSortScene(detail: Detail, state: SortState, name: (key: string) => string): SortScene {
  const group = new THREE.Group();
  const wall = createWall(detail);
  wall.position.set(0, -0.35, -3.2);
  const mat = createKit(1, detail);
  mat.box([7.4, 0.1, 4.4], 0x2f3b36, [0, -0.06, 0.1], 'rubber', 0.04);
  group.add(wall, mat.build('tappetino'));

  // Il «+» riguarda i LED: con i biglietti non si disegna.
  const polar = state.items.some((item) => item.look === 'led');
  const targets: THREE.Object3D[] = [];
  const binAt = new Map<string, number>();
  const width = state.bins.length * (BIN.width + BIN.gap) - BIN.gap;
  state.bins.forEach((bin, i) => {
    const x = -width / 2 + BIN.width / 2 + i * (BIN.width + BIN.gap);
    binAt.set(bin.id, x);
    const kit = createKit(1, detail);
    kit.box([BIN.width, 0.08, BIN.depth], 0x6b4a2c, [x, 0.04, BIN.z], 'matte', 0.02);
    for (const side of [-1, 1]) {
      kit.box(
        [0.08, 0.26, BIN.depth],
        0x4a3220,
        [x + side * (BIN.width / 2 - 0.04), 0.13, BIN.z],
        'matte',
        0.02,
      );
      kit.box(
        [BIN.width, 0.26, 0.08],
        0x4a3220,
        [x, 0.13, BIN.z + side * (BIN.depth / 2 - 0.04)],
        'matte',
        0.02,
      );
    }
    const tray = kit.build(`scomparto-${bin.id}`);
    tray.userData.pick = { bin: bin.id };
    targets.push(tray);
    const plate = createLabel(1.1, 0.3);
    plate.write(name(bin.nameKey));
    // Appoggiata davanti allo scomparto, inclinata verso chi guarda.
    plate.mesh.position.set(x, 0.2, BIN.z + BIN.depth / 2 + 0.18);
    plate.mesh.rotation.x = -1.1;
    const plus = createLabel(0.26, 0.26, '#f3e7c9', '#241a10');
    plus.write('+');
    plus.mesh.rotation.x = -Math.PI / 2;
    plus.mesh.position.set(x - BIN.width / 2 + 0.28, 0.09, BIN.z + 0.35);
    group.add(tray, plate.mesh);
    if (polar) group.add(plus.mesh);
  });
  // Il «+» anche per i pezzi in attesa.
  const plus = createLabel(0.34, 0.34, '#f3e7c9', '#241a10');
  plus.write('+');
  plus.mesh.rotation.x = -Math.PI / 2;
  plus.mesh.position.set(-((state.items.length - 1) * WAITING.step) / 2 - 0.6, 0.01, WAITING.z + 0.2);
  if (polar) group.add(plus.mesh);

  const pieces = new Map<string, THREE.Group>();
  for (const item of state.items) {
    const piece = item.look === 'led' ? buildLed(item, detail) : buildCard(name(item.nameKey));
    piece.userData.pick = { item: item.id };
    piece.scale.setScalar(item.look === 'led' ? 1.15 : 1);
    pieces.set(item.id, piece);
    targets.push(piece);
    group.add(piece);
  }

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.34, 0.025, 8, 40).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xb8ff3a, toneMapped: false }),
  );
  ring.raycast = () => {};
  group.add(ring);

  return {
    group,
    set({ state: now, selected }) {
      const inside = new Map<string, number>();
      let waiting = 0;
      const free = now.items.filter((item) => !now.placed[item.id]).length;
      for (const item of now.items) {
        const piece = pieces.get(item.id)!;
        const bin = now.placed[item.id];
        if (bin === undefined) {
          piece.position.set((waiting++ - (free - 1) / 2) * WAITING.step, 0, WAITING.z);
        } else {
          const n = inside.get(bin) ?? 0;
          inside.set(bin, n + 1);
          const total = now.items.filter((other) => now.placed[other.id] === bin).length;
          piece.position.set(binAt.get(bin)! + seat(item.look, n, total), 0.08, BIN.z - 0.1);
        }
        // Girato: le gambe si scambiano di posto.
        piece.children.at(-1)!.scale.x = now.turned[item.id] ? -1 : 1;
        const up = item.id === selected;
        if (up) {
          piece.position.y += LIFT;
          ring.position.set(piece.position.x, piece.position.y - LIFT + 0.03, piece.position.z);
        }
      }
      ring.visible = pieces.has(selected);
    },
    pick(ray) {
      const hit = ray.intersectObjects(targets, true)[0];
      let node: THREE.Object3D | null = hit?.object ?? null;
      while (node && !node.userData.pick) node = node.parent;
      return (node?.userData.pick as { item: string } | { bin: string } | undefined) ?? null;
    },
    focus: () => ({
      center: new THREE.Vector3(0, 0.25, 0.15),
      radius: Math.max(2.6, width / 2 + 0.2),
      direction: new THREE.Vector3(0, 1.45, 0.75),
    }),
  };
}
