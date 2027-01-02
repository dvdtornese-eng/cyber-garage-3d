// La scena di «Smista» quando i pezzi sono biglietti: in fondo i cassetti di legno, davanti i biglietti in piedi,
// ognuno con il suo disegno. Si toccano il biglietto e poi il cassetto.

import * as THREE from 'three';
import { createKit, type Detail } from '../../explorer/kit';
import type { SortState } from '../../simulation/sort';
import { drawIcon } from '../icons';
import { CREAM, createSheet, INK, NIGHT, ORANGE, rounded, write } from '../paper';
import { createWall } from '../workshop';
import type { SortScene } from './scene';

const TICKET = { width: 1, height: 0.86 };
/** La fila davanti: se i biglietti sono tanti si rimpiccioliscono per starci tutti. */
const ROW = { y: 0.42, z: 1.15, step: 1.06, tilt: -0.5, span: 5.5 };
const TRAY = { y: 1.08, z: -0.45, height: 1.34, tilt: -0.22, span: 6 };
/** Quanto si rimpicciolisce un biglietto nel suo cassetto. */
const FILED = 0.62;

/** Dove va il biglietto `n` di `total` in un cassetto largo `width`, rispetto al suo centro. */
export function filed(n: number, total: number, width: number): number {
  const step = Math.min(
    TICKET.width * FILED + 0.04,
    (width - 0.2 - TICKET.width * FILED) / Math.max(1, total - 1),
  );
  return (n - (total - 1) / 2) * step;
}

export function createCardScene(
  detail: Detail,
  state: SortState,
  name: (key: string) => string,
  calm: boolean,
): SortScene {
  const group = new THREE.Group();
  const wall = createWall(detail);
  wall.position.set(0, -0.35, -3.2);
  const desk = createKit(1, detail);
  desk.box([7.4, 0.1, 4.4], 0x2f3b36, [0, -0.06, 0.1], 'rubber', 0.04);
  group.add(wall);

  const targets: THREE.Object3D[] = [];
  const width = TRAY.span / state.bins.length - 0.14;
  const binAt = new Map<string, number>();
  state.bins.forEach((bin, i) => {
    const x = (i - (state.bins.length - 1) / 2) * (width + 0.14);
    binAt.set(bin.id, x);
    const kit = createKit(1, detail);
    kit.box([width, TRAY.height, 0.08], 0x5d3d22, [0, 0, -0.06], 'matte', 0.02);
    for (const side of [-1, 1])
      kit.box(
        [0.08, TRAY.height + 0.06, 0.34],
        0x8a5a30,
        [side * (width / 2 - 0.04), 0, 0.07],
        'matte',
        0.02,
      );
    for (const side of [-1, 1])
      kit.box([width, 0.08, 0.34], 0x8a5a30, [0, side * (TRAY.height / 2), 0.07], 'matte', 0.02);
    const tray = kit.build(`cassetto-${bin.id}`);
    const plate = createSheet(width - 0.2, 0.4, 520);
    plate.mesh.position.set(0, TRAY.height / 2 - 0.27, 0.03);
    plate.draw((pen, w, h) => {
      rounded(pen, 0, 0, w, h, 14, NIGHT);
      if (bin.picture) drawIcon(pen, bin.picture, h * 0.62, h / 2, h * 0.68, CREAM);
      pen.fillStyle = CREAM;
      const from = bin.picture ? h * 1.15 : 24;
      const words = name(bin.nameKey);
      const two = words.length > 13 && state.bins.length > 3;
      write(pen, words, {
        x: from,
        y: h * (two ? 0.14 : 0.26),
        width: w - from - 16,
        size: two ? 46 : 62,
        lines: two ? 2 : 1,
      });
    });
    tray.add(plate.mesh);
    tray.position.set(x, TRAY.y, TRAY.z);
    tray.rotation.x = TRAY.tilt;
    tray.userData.pick = { bin: bin.id };
    targets.push(tray);
    group.add(tray);
    desk.box([0.16, 0.5, 0.3], 0x4a3220, [x - width * 0.32, 0.2, TRAY.z - 0.05], 'matte', 0.02);
    desk.box([0.16, 0.5, 0.3], 0x4a3220, [x + width * 0.32, 0.2, TRAY.z - 0.05], 'matte', 0.02);
  });
  group.add(desk.build('banco'));

  const backShape = new THREE.BoxGeometry(TICKET.width, TICKET.height, 0.03);
  const backPaint = new THREE.MeshStandardMaterial({ color: 0xd8c49a, roughness: 0.7 });
  const tickets = state.items.map((item) => {
    const ticket = new THREE.Group();
    const back = new THREE.Mesh(backShape, backPaint);
    back.position.z = -0.018;
    back.castShadow = true;
    const face = createSheet(TICKET.width, TICKET.height, 380);
    face.draw((pen, w, h) => {
      rounded(pen, 0, 0, w, h, 16, CREAM);
      rounded(pen, 0, 0, w, 14, 0, ORANGE);
      const text = { x: 16, width: w - 32, align: 'center' as const };
      if (item.picture) drawIcon(pen, item.picture, w / 2, h * 0.35, h * 0.52);
      pen.fillStyle = INK;
      write(pen, name(item.nameKey), { ...text, y: h * (item.picture ? 0.66 : 0.3), size: 52, lines: 2 });
    });
    ticket.add(back, face.mesh);
    ticket.userData.pick = { item: item.id };
    targets.push(ticket);
    group.add(ticket);
    return { id: item.id, ticket, at: new THREE.Vector3(), tilt: 0, scale: 1 };
  });
  // La cornice lime del biglietto scelto.
  const frame = new THREE.Mesh(
    new THREE.PlaneGeometry(TICKET.width + 0.12, TICKET.height + 0.12),
    new THREE.MeshBasicMaterial({ color: 0xb8ff3a, toneMapped: false }),
  );
  frame.position.z = -0.04;
  frame.raycast = () => {};
  frame.visible = false;
  group.add(frame);

  let placedOnce = false;
  const settle = (u: number) => {
    for (const { ticket, at, tilt, scale } of tickets) {
      ticket.position.lerp(at, u);
      ticket.rotation.x += (tilt - ticket.rotation.x) * u;
      ticket.scale.setScalar(ticket.scale.x + (scale - ticket.scale.x) * u);
    }
  };

  return {
    group,
    set({ state: now, selected }) {
      const free = now.items.filter((item) => !now.placed[item.id]).length;
      const inside = new Map<string, number>();
      let waiting = 0;
      frame.visible = false;
      now.items.forEach((item, i) => {
        const slot = tickets[i]!;
        const bin = now.placed[item.id];
        if (bin === undefined) {
          slot.scale = Math.min(1, ROW.span / (free * ROW.step));
          slot.at.set((waiting++ - (free - 1) / 2) * ROW.step * slot.scale, ROW.y, ROW.z);
          slot.tilt = ROW.tilt;
        } else {
          const n = inside.get(bin) ?? 0;
          inside.set(bin, n + 1);
          const total = now.items.filter((other) => now.placed[other.id] === bin).length;
          slot.at.set(binAt.get(bin)! + filed(n, total, width), TRAY.y - 0.22, TRAY.z + 0.16 + n * 0.02);
          slot.tilt = TRAY.tilt;
          slot.scale = FILED;
        }
        if (item.id === selected && bin === undefined) {
          slot.at.y += 0.16;
          slot.at.z += 0.12;
          slot.ticket.add(frame);
          frame.visible = true;
        }
      });
      if (!placedOnce || calm) settle(1);
      placedOnce = true;
    },
    update: (delta) => settle(1 - Math.exp(-delta * 9)),
    pick(ray) {
      let node: THREE.Object3D | null = ray.intersectObjects(targets, true)[0]?.object ?? null;
      while (node && !node.userData.pick) node = node.parent;
      return (node?.userData.pick as { item: string } | { bin: string } | undefined) ?? null;
    },
    focus: () => ({
      center: new THREE.Vector3(0, 0.95, 0.2),
      radius: 1.72,
      direction: new THREE.Vector3(0, 0.34, 1),
    }),
  };
}
