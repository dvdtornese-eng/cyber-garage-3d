// Il vassoio dei pezzi: un organizzatore di legno a scomparti, con la fodera in ognuno
// e il cartellino di carta sul bordo davanti.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createKit, type Kit } from '../../explorer/kit';
import { grayTexture } from '../../explorer/textures';
import { isTouch } from '../../explorer/touch';
import { terminalPoint, TOP } from './layout';
import { createCoil, createLed, createResistor, WIRE_COLORS } from './pieces';
import { fuse, groundShadow, hitBox, printTexture } from './surfaces';
import type { Tool } from './types';

export const CELL = 1.35;
const WOOD = 0xc4915c;
const FLOOR = 0.08;
const LINER = { idle: 0x2b2823, chosen: 0x6ea814 } as const;
const CARD = { width: 1.24, depth: 0.46 } as const;

export interface TrayEntry {
  tool: Tool;
  ohms?: number;
  x: number;
  label: string;
}

export interface TrayView {
  group: THREE.Group;
  /** Mette in evidenza lo scomparto del pezzo scelto. */
  choose(index: number): void;
}

/** Venature lunghe nel verso del vassoio. */
function woodGrain(): THREE.DataTexture {
  const texture = grayTexture(256, (u, v) => {
    const bend = Math.sin(u * Math.PI * 2) * 0.35 + Math.sin(u * Math.PI * 6 + v * 9) * 0.08;
    const ring = Math.sin((v * 9 + bend) * Math.PI * 2);
    const fibre = Math.sin((v * 57 + bend * 3) * Math.PI * 2) * Math.sin(u * Math.PI * 14 + v * 40);
    return 0.86 + ring * 0.09 + fibre * 0.05;
  });
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Fondo, pareti e labbro inclinato di uno scomparto. I divisori stanno a sinistra (e in fondo alla fila). */
function cell(kit: Kit, x: number, z: number, last: boolean): void {
  const wall = 0.085;
  kit.box([CELL, FLOOR, 1.32], WOOD, [x, FLOOR / 2, z - 0.08], 'matte', 0);
  kit.box([CELL, 0.28, wall], WOOD, [x, 0.14, z - 0.71], 'matte', 0.025);
  kit.box([CELL, 0.22, wall], WOOD, [x, 0.11, z + 0.5], 'matte', 0.025);
  for (const side of last ? [-CELL / 2, CELL / 2] : [-CELL / 2]) {
    kit.box([wall, 0.25, 1.3], WOOD, [x + side, 0.125, z - 0.09], 'matte', 0.03);
  }
  // Il labbro davanti, a scivolo, dove si infila il cartellino.
  const profile = new THREE.Shape();
  profile.moveTo(-0.54, 0);
  profile.lineTo(-1.02, 0);
  profile.lineTo(-1.02, 0.07);
  profile.lineTo(-0.54, 0.215);
  const lip = new THREE.ExtrudeGeometry(profile, { depth: CELL, bevelEnabled: false }).rotateY(Math.PI / 2);
  kit.add(lip, WOOD, [x - CELL / 2, 0, z]);
}

/** Tutti i cartellini in una sola mesh e una sola tela: il colore di ognuno sta nei vertici. */
function cards(entries: readonly TrayEntry[], z: number): THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
  const map = printTexture(CARD.width * entries.length, CARD.depth, 320, ({ paint, scale }) => {
    const [w, h] = [CARD.width * scale, CARD.depth * scale];
    entries.forEach((entry, i) => {
      paint.fillStyle = '#e9e1cc';
      paint.fillRect(i * w, 0, w, h);
      paint.strokeStyle = '#9a8f78';
      paint.lineWidth = scale * 0.014;
      paint.strokeRect(i * w + scale * 0.025, scale * 0.025, w - scale * 0.05, h - scale * 0.05);
      paint.fillStyle = '#14100a';
      // Col dito il cartellino è piccolo: la scritta più grande.
      paint.font = `800 ${scale * (isTouch() ? 0.32 : 0.26)}px system-ui, sans-serif`;
      paint.fillText(entry.label, (i + 0.5) * w, h / 2 + scale * 0.008, w * 0.92);
    });
  });
  const tilt = Math.atan2(0.145, 0.48);
  const planes = entries.map((entry, i) => {
    const plane = new THREE.PlaneGeometry(CARD.width, CARD.depth);
    const uv = plane.getAttribute('uv');
    for (let v = 0; v < uv.count; v++) uv.setX(v, (i + uv.getX(v)) / entries.length);
    return plane.rotateX(-Math.PI / 2 + tilt).translate(entry.x, 0.151, z + 0.78);
  });
  const geometry = mergeGeometries(planes)!;
  planes.forEach((plane) => plane.dispose());
  const count = geometry.getAttribute('position').count;
  geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3).fill(1), 3));
  const mesh = new THREE.Mesh(
    geometry,
    // Senza luci addosso: il cartellino non supera mai il bianco, quindi non fa alone e si legge.
    new THREE.MeshBasicMaterial({ color: map ? 0xffffff : 0xe9e1cc, map, vertexColors: true }),
  );
  mesh.receiveShadow = true;
  mesh.raycast = () => {};
  return mesh;
}

/** I pezzi nello scomparto, a grandezza vera, come appena tolti dalla bustina. */
function contents(entry: TrayEntry): THREE.Group {
  const model = new THREE.Group();
  if (entry.tool === 'red' || entry.tool === 'black') {
    const coil = createCoil(WIRE_COLORS[entry.tool]);
    coil.position.set(0, 0, -0.1);
    model.add(coil);
  } else if (entry.tool === 'led') {
    const piece = createLed('e5', 'e6', true).group;
    piece.position.set(-(terminalPoint('e5')[0] + terminalPoint('e6')[0]) / 2, -TOP - 0.72, 0);
    piece.position.z = -terminalPoint('e5')[2];
    // Coricato sul fianco, con la testa verso il fondo.
    const lying = new THREE.Group();
    lying.add(piece);
    lying.rotation.x = -Math.PI / 2;
    const spread = [
      [-0.29, 0.02, 0.1],
      [0.31, -0.02, -0.09],
    ] as const;
    spread.forEach(([x, z, turn], i) => {
      const one = new THREE.Group();
      one.add(i ? lying.clone() : lying);
      one.position.set(x, 0.27, z - 0.17);
      one.rotation.y = turn;
      one.scale.setScalar(0.66);
      model.add(one);
    });
  } else {
    const piece = createResistor('e4', 'e7', entry.ohms!, true);
    piece.position.set(
      -(terminalPoint('e4')[0] + terminalPoint('e7')[0]) / 2,
      -TOP - 0.36,
      -terminalPoint('e4')[2],
    );
    const spread = [
      [0.02, 0.16, -0.36, 0.07],
      [-0.03, 0.16, 0.0, -0.05],
      [0.03, 0.16, 0.3, 0.09],
    ] as const;
    spread.forEach(([x, y, z, turn], i) => {
      const one = new THREE.Group();
      one.add(i ? piece.clone() : piece);
      one.position.set(x, y, z);
      one.rotation.set(i * 0.9, turn, 0, 'YXZ');
      one.scale.setScalar(0.9);
      model.add(one);
    });
  }
  return model;
}

/** `z` è la riga del vassoio sul banco: ogni scomparto ha una presa con `userData.tray`. */
export function createTray(entries: readonly TrayEntry[], z: number): TrayView {
  const group = new THREE.Group();
  group.name = 'vassoio';

  // Il mobile di legno: un pezzo solo.
  const kit = createKit(1, 'low');
  entries.forEach((entry, i) => cell(kit, entry.x, z, i === entries.length - 1));
  const box = kit.build('legno');
  const wood = woodGrain();
  for (const mesh of box.children as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[]) {
    mesh.material.map = wood;
    mesh.material.roughness = 0.5;
    mesh.raycast = () => {};
  }

  const liners = new THREE.InstancedMesh(
    new THREE.BoxGeometry(CELL - 0.11, 0.02, 1.14),
    new THREE.MeshStandardMaterial({ roughness: 0.95 }),
    entries.length,
  );
  liners.receiveShadow = true;
  liners.raycast = () => {};

  const pieces = new THREE.Group();
  const matrix = new THREE.Matrix4();
  const tone = new THREE.Color();
  entries.forEach((entry, index) => {
    liners.setMatrixAt(index, matrix.makeTranslation(entry.x, FLOOR + 0.008, z - 0.1));
    liners.setColorAt(index, tone.setHex(LINER.idle));
    const model = contents(entry);
    model.position.set(entry.x, FLOOR + 0.018, z);
    pieces.add(model);
    const grip = hitBox(CELL, 0.34, 1.72, 0.17);
    grip.position.set(entry.x, 0, z + 0.14);
    grip.userData.tray = index;
    group.add(grip);
  });

  const paper = cards(entries, z);
  const left = entries[0]!.x - CELL / 2;
  const right = entries[entries.length - 1]!.x + CELL / 2;
  group.add(
    box,
    liners,
    paper,
    fuse(pieces, 'pezzi'),
    groundShadow(right - left + 0.6, 2.3, (left + right) / 2 + 0.1, 0.003, z + 0.2, 0.55),
  );

  return {
    group,
    choose(chosen) {
      const colors = paper.geometry.getAttribute('color');
      const each = colors.count / entries.length;
      entries.forEach((_, index) => {
        const on = index === chosen;
        liners.setColorAt(index, tone.setHex(on ? LINER.chosen : LINER.idle));
        tone.setHex(on ? 0xc8ff4d : 0xffffff);
        for (let v = 0; v < each; v++) colors.setXYZ(index * each + v, tone.r, tone.g, tone.b);
      });
      liners.instanceColor!.needsUpdate = true;
      colors.needsUpdate = true;
    },
  };
}
