// Il pannello di ferro con il motore, le ruote stampate con la calamita e i carichi appesi alle carrucole di lato.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { printRoom } from '../print-room';
import { mergeStill } from '../shell/merge';
import { createStage, painted, scatter } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import {
  BOLT,
  TALL,
  TEETH,
  WIDE,
  type Board,
  type Kind,
  type Load,
  type Radii,
  type Spot,
  type Train,
} from './logic';

/** Metri per ogni unità del pannello. */
const U = 0.1;
/** Gli strati: da dove parte quello dietro, e quanto è spesso ognuno. */
const BACK = 0.022;
const THICK = 0.05;
const FRONT = BACK + THICK * 2;
/** La rastrelliera delle ruote, a destra del pannello, in unità. */
const RACK = { left: WIDE + 2.7, wide: 6.2, top: TALL + 0.1 };
/** Pixel lasciati vuoti fra la scena e le scritte del guscio. */
const MARGIN = 10;
const FOV = 24;

const TINT: Record<Kind, readonly [string, string]> = {
  small: ['#eee4cf', '#eee4cf'],
  medium: ['#ee7a2c', '#ee7a2c'],
  large: ['#2f8793', '#2f8793'],
  double: ['#dca732', '#c9442f'],
};
const LAMP: Record<Load, string> = { still: '#f3ead6', back: '#ff5a3c', heavy: '#ff9a1f', up: '#b8ff3a' };

const worldX = (x: number) => (x - WIDE / 2) * U;
const worldY = (y: number) => (y + 0.95) * U;

/** Il contorno di una ruota: il dente numero zero sta a destra. */
function outline(radius: number): THREE.Shape {
  const count = radius * TEETH;
  const pitch = (Math.PI * 2) / count;
  const shape = new THREE.Shape();
  const point = (r: number, a: number, first = false) =>
    shape[first ? 'moveTo' : 'lineTo'](Math.cos(a) * r * U, Math.sin(a) * r * U);
  for (let i = 0; i < count; i++) {
    const a = i * pitch;
    point(radius - 0.25, a - pitch * 0.33, i === 0);
    point(radius + 0.02, a - pitch * 0.22);
    point(radius + 0.16, a - pitch * 0.11);
    point(radius + 0.16, a + pitch * 0.11);
    point(radius + 0.02, a + pitch * 0.22);
    point(radius - 0.25, a + pitch * 0.33);
  }
  shape.closePath();
  // I fori che alleggeriscono le ruote grandi.
  const holes = radius === 1 ? 0 : radius === 2 ? 4 : 6;
  for (let i = 0; i < holes; i++) {
    const a = ((i + 0.5) / holes) * Math.PI * 2;
    const hole = new THREE.Path();
    hole.absarc(
      Math.cos(a) * radius * 0.56 * U,
      Math.sin(a) * radius * 0.56 * U,
      (radius === 2 ? 0.36 : 0.5) * U,
      0,
      Math.PI * 2,
      true,
    );
    shape.holes.push(hole);
  }
  return shape;
}

const paint = (geometry: THREE.BufferGeometry, color: string): THREE.BufferGeometry => {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  const { r, g, b } = new THREE.Color(color);
  const count = flat.attributes.position!.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3);
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return flat;
};

function disc(radius: number, from: number, deep: number, color: string): THREE.BufferGeometry {
  const geometry = new THREE.ExtrudeGeometry(outline(radius), {
    depth: deep - 0.008,
    bevelThickness: 0.004,
    bevelSize: 0.0035,
    bevelSegments: 1,
    curveSegments: 14,
  }).translate(0, 0, from + 0.004);
  // I cerchi della stampa partono dal centro, qualunque sia la misura.
  const at = geometry.attributes.position!;
  const uv = geometry.attributes.uv!;
  for (let i = 0; i < at.count; i++) uv.setXY(i, at.getX(i) / (8 * U) + 0.5, at.getY(i) / (8 * U) + 0.5);
  return paint(geometry, color);
}

/** Una ruota intera, in una forma sola: i due strati, il mozzo e la vite. */
export function gearShape(
  radii: Radii,
  tint: readonly [string, string],
  hub = '#454f55',
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  if (radii[0] === radii[1]) parts.push(disc(radii[0], BACK, THICK * 2, tint[0]));
  else {
    if (radii[0]) parts.push(disc(radii[0], BACK, THICK, tint[0]));
    if (radii[1]) parts.push(disc(radii[1], BACK + THICK, THICK, tint[1]));
  }
  const rod = (r: number, from: number, deep: number, color: string) =>
    paint(
      new THREE.CylinderGeometry(r * U, r * U, deep, 20)
        .rotateX(Math.PI / 2)
        .translate(0, 0, from + deep / 2),
      color,
    );
  parts.push(rod(0.44, 0, FRONT + 0.008, tint[1]), rod(0.27, 0, FRONT + 0.014, hub));
  parts.push(
    paint(new THREE.BoxGeometry(0.34 * U, 0.07 * U, 0.004).translate(0, 0, FRONT + 0.015), '#14181b'),
  );
  return mergeGeometries(parts)!;
}

/** Le righe della plastica stampata: cerchi fitti, appena visibili. */
const printed = () =>
  painted(512, 512, (c) => {
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, 512, 512);
    for (let r = 6; r < 360; r += 5) {
      c.strokeStyle = `rgba(40,30,20,${0.1 + scatter(r) * 0.1})`;
      c.lineWidth = 1.4;
      c.beginPath();
      c.arc(256, 256, r, 0, Math.PI * 2);
      c.stroke();
    }
  });

/** Lamiera verniciata, con la quadrettatura del banco prova e qualche graffio. */
const sheet = (title: string) =>
  painted(1024, 544, (c) => {
    const coat = c.createLinearGradient(0, 0, 900, 544);
    coat.addColorStop(0, '#55676e');
    coat.addColorStop(0.5, '#43535a');
    coat.addColorStop(1, '#33424a');
    c.fillStyle = coat;
    c.fillRect(0, 0, 1024, 544);
    c.strokeStyle = 'rgba(196,222,226,0.11)';
    c.lineWidth = 1.5;
    for (let x = 24; x < 1024; x += 61) c.strokeRect(x, -4, 0.01, 560);
    for (let y = 28; y < 544; y += 61) c.strokeRect(-4, y, 1040, 0.01);
    for (let i = 0; i < 70; i++) {
      c.strokeStyle = `rgba(214,230,232,${0.03 + scatter(i) * 0.1})`;
      c.lineWidth = 0.6 + scatter(i + 90);
      const x = scatter(i + 7) * 1024;
      const y = scatter(i + 33) * 544;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + (scatter(i + 55) - 0.5) * 90, y + (scatter(i + 77) - 0.5) * 40);
      c.stroke();
    }
    c.fillStyle = 'rgba(232,238,230,0.5)';
    c.font = "700 21px 'CG Archivo Narrow', sans-serif";
    c.textBaseline = 'top';
    c.textAlign = 'right';
    c.fillText(title, 998, 17);
  });

/** La freccia che gira in tondo, in senso antiorario. */
const arrow = () =>
  painted(256, 256, (c) => {
    c.fillStyle = '#12171a';
    c.beginPath();
    c.arc(128, 128, 124, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = c.fillStyle = '#ffffff';
    c.lineWidth = 27;
    c.beginPath();
    c.arc(128, 128, 76, Math.PI * 0.86, Math.PI * 1.55, true);
    c.stroke();
    // La punta, in fondo all'arco.
    c.save();
    c.translate(128 + Math.cos(Math.PI * 1.55) * 76, 128 + Math.sin(Math.PI * 1.55) * 76);
    c.rotate(Math.PI * 1.55 - 0.06);
    c.beginPath();
    c.moveTo(-40, 8);
    c.lineTo(40, 8);
    c.lineTo(0, -48);
    c.fill();
    c.restore();
  });

const label = (text: string, paper: string, ink: string) =>
  painted(256, 128, (c) => {
    c.fillStyle = paper;
    c.fillRect(0, 0, 256, 128);
    c.fillStyle = ink;
    c.font = "800 78px 'CG Archivo Narrow', sans-serif";
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, 128, 70);
  });

export interface Piece {
  kind: Kind;
  radii: Radii;
  /** Dove sta nella rastrelliera, e quanto ci sta rimpicciolita. */
  home: Spot;
  scale: number;
  node: THREE.Mesh;
}

/** Le ruote appese in file, dalla più grande: si rimpiccioliscono finché entrano tutte. */
function hang(tray: readonly Kind[], sizes: Record<Kind, Radii>): { kind: Kind; at: Spot; scale: number }[] {
  const order = tray.map((kind) => ({ kind, r: Math.max(...sizes[kind]) + 0.2 })).sort((a, b) => b.r - a.r);
  for (let scale = 0.74; ; scale -= 0.02) {
    const rows: { kind: Kind; r: number }[][] = [];
    for (const item of order) {
      const row = rows.find(
        (one) => one.reduce((sum, { r }) => sum + r * 2, item.r * 2) * scale <= RACK.wide - 1.5,
      );
      if (row) row.push(item);
      else rows.push([item]);
    }
    const high = rows.reduce((sum, row) => sum + row[0]!.r * 2 * scale, 0);
    if (high > TALL + 0.1 && scale > 0.4) continue;
    const spare = (TALL + 0.2 - high) / (rows.length + 1);
    let y = RACK.top - spare;
    return rows.flatMap((row) => {
      const wide = row.reduce((sum, { r }) => sum + r * 2 * scale, 0);
      const between = (RACK.wide - 1 - wide) / (row.length + 1);
      let x = RACK.left + 0.5;
      const middle = y - row[0]!.r * scale;
      y -= row[0]!.r * 2 * scale + spare;
      return row.map(({ kind, r }) => {
        x += between + r * scale;
        const at: Spot = [x, middle];
        x += r * scale;
        return { kind, at, scale };
      });
    });
  }
}

export function createGearScene(
  context: ShellContext,
  board: Board,
  sizes: Record<Kind, Radii>,
  title: string,
) {
  const stage = createStage(context);
  const { scene, camera, mesh, standard, keep } = stage;
  scene.background = keep(printRoom());
  scene.environmentIntensity = 0.75;
  for (const light of scene.children)
    if (light instanceof THREE.DirectionalLight && light.castShadow) {
      light.position.set(-1.5, 2.6, 3.2);
      light.intensity = 2.7;
      light.color.set('#ffe6c8');
      Object.assign(light.shadow.camera, { left: -1.5, right: 1.7, top: 1.2, bottom: -0.6 });
    }

  const still = new THREE.Group();
  scene.add(still);
  const alloy = standard('#a9b3b7', 0.34, 0.85);
  const iron = standard('#2b3236', 0.5, 0.7);
  const rubber = standard('#15181a', 0.85);
  const wide = (WIDE + 0.9) * U;
  const tall = (TALL + 0.9) * U;
  const middle = worldY(TALL / 2);

  // Il pannello nella sua cornice, su due piedi.
  const plate = mesh(
    new THREE.PlaneGeometry(wide, tall),
    new THREE.MeshStandardMaterial({ map: keep(sheet(title)), roughness: 0.52, metalness: 0.35 }),
    [0, middle, 0],
    still,
  );
  plate.castShadow = false;
  mesh(new RoundedBoxGeometry(wide + 0.02, tall + 0.02, 0.05, 2, 0.01), iron, [0, middle, -0.027], still);
  for (const side of [-1, 1]) {
    mesh(
      new RoundedBoxGeometry(wide + 0.11, 0.05, 0.075, 3, 0.012),
      alloy,
      [0, middle + (side * (tall + 0.04)) / 2, 0],
      still,
    );
    mesh(
      new RoundedBoxGeometry(0.05, tall + 0.09, 0.075, 3, 0.012),
      alloy,
      [(side * (wide + 0.05)) / 2, middle, 0],
      still,
    );
    mesh(new RoundedBoxGeometry(0.1, 0.05, 0.5, 3, 0.014), iron, [side * wide * 0.4, 0.025, 0.02], still);
    for (const up of [-1, 1])
      mesh(
        new THREE.CylinderGeometry(0.014, 0.014, 0.012, 6).rotateX(Math.PI / 2),
        iron,
        [(side * (wide + 0.05)) / 2, middle + (up * (tall + 0.04)) / 2, 0.042],
        still,
      );
  }
  for (const [x, y] of board.bolts) {
    const at = [worldX(x), worldY(y)] as const;
    mesh(
      new THREE.CylinderGeometry(BOLT * U, BOLT * U, 0.018, 28).rotateX(Math.PI / 2),
      alloy,
      [at[0], at[1], 0.01],
      still,
    );
    mesh(
      new THREE.CylinderGeometry(0.34 * U, 0.34 * U, 0.1, 6).rotateX(Math.PI / 2),
      iron,
      [at[0], at[1], 0.06],
      still,
    );
  }

  // La rastrelliera, su un piede suo.
  const rackX = worldX(RACK.left + RACK.wide / 2);
  mesh(
    new RoundedBoxGeometry(RACK.wide * U, tall + 0.05, 0.04, 3, 0.012),
    standard('#8a6a48', 0.62),
    [rackX, middle, -0.03],
    still,
  );
  mesh(
    new RoundedBoxGeometry((RACK.wide - 0.45) * U, tall - 0.01, 0.012, 2, 0.004),
    rubber,
    [rackX, middle, -0.008],
    still,
  );
  mesh(new RoundedBoxGeometry(0.3, 0.05, 0.36, 3, 0.014), iron, [rackX, 0.025, 0], still);

  // Il motore e i carichi: la ruota di metallo, il disco con la freccia, la carrucola e la corda.
  const metal = keep(
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.75 }),
  );
  const plastic = keep(
    new THREE.MeshStandardMaterial({ vertexColors: true, map: keep(printed()), roughness: 0.5 }),
  );
  const sign = keep(arrow());
  const nodes: THREE.Mesh[] = [];
  const cap = (at: Spot, radius: number, way: number, color: string) => {
    const face = new THREE.MeshBasicMaterial({ map: sign, color, toneMapped: false });
    const node = mesh(new THREE.CircleGeometry(radius * U, 40), face, [
      worldX(at[0]),
      worldY(at[1]),
      FRONT + 0.064,
    ]);
    node.castShadow = node.receiveShadow = false;
    // Visto da dietro il verso si rovescia: basta specchiare il disco.
    node.scale.x = way;
    face.side = THREE.DoubleSide;
    return face;
  };
  const shaft = (at: Spot, r: number, deep: number) =>
    mesh(
      new THREE.CylinderGeometry(r * U, r * U, deep, 28).rotateX(Math.PI / 2),
      iron,
      [worldX(at[0]), worldY(at[1]), FRONT + deep / 2],
      still,
    );
  nodes.push(
    mesh(gearShape(board.motor.radii, ['#9aa4a9', '#9aa4a9']), metal, [
      worldX(board.motor.at[0]),
      worldY(board.motor.at[1]),
      0,
    ]),
  );
  const engine = board.motor.radii[0] === 1 ? 0.62 : 1.05;
  shaft(board.motor.at, engine * 0.9, 0.055);
  cap(board.motor.at, engine, 1, '#ff9a3c');

  const rope = standard('#e6d9bd', 0.85);
  const loads = board.goals.map((goal) => {
    const side = goal.at[0] > WIDE / 2 ? 1 : -1;
    const [x, y] = [worldX(goal.at[0]), worldY(goal.at[1])];
    nodes.push(mesh(gearShape(goal.radii, ['#d2a548', '#d2a548'], '#3a2c14'), metal, [x, y, 0]));
    const face = goal.slow ? 1.35 : 1.05;
    shaft(goal.at, 0.72, 0.055);
    const light = cap(goal.at, face, goal.way, LAMP.still);
    // La corda sale alla carrucola in cima alla cornice: parte dal lato del tamburo che la tira giù.
    const pullX = worldX(side > 0 ? WIDE + 1.05 : -1.05);
    const wheelY = worldY(TALL - 0.5);
    const dropX = pullX + side * 0.5 * U;
    const z = FRONT + 0.028;
    const [dx, dy] = [pullX - x, wheelY - y];
    const far = Math.hypot(dx, dy);
    const [nx, ny] = [-dy / far, dx / far];
    const from = new THREE.Vector3(x + nx * goal.way * 0.66 * U, y + ny * goal.way * 0.66 * U, z);
    const to = new THREE.Vector3(pullX + nx * side * 0.48 * U, wheelY + ny * side * 0.48 * U, z);
    const line = mesh(
      new THREE.CylinderGeometry(0.0055, 0.0055, from.distanceTo(to), 8),
      rope,
      [(from.x + to.x) / 2, (from.y + to.y) / 2, z],
      still,
    );
    line.rotation.z = Math.atan2(to.y - from.y, to.x - from.x) - Math.PI / 2;
    line.castShadow = false;
    mesh(new THREE.TorusGeometry(0.43 * U, 0.011, 10, 28), alloy, [pullX, wheelY, z], still);
    mesh(
      new THREE.CylinderGeometry(0.4 * U, 0.4 * U, 0.016, 28).rotateX(Math.PI / 2),
      iron,
      [pullX, wheelY, z],
      still,
    );
    mesh(
      new RoundedBoxGeometry(0.03, 0.03, z + 0.03, 2, 0.006),
      alloy,
      [pullX, wheelY, (z - 0.01) / 2],
      still,
    );
    mesh(
      new RoundedBoxGeometry(0.1, 0.034, 0.03, 2, 0.006),
      alloy,
      [pullX - side * 0.03, wheelY, 0.005],
      still,
    );

    const weight = new THREE.Group();
    scene.add(weight);
    mesh(new THREE.TorusGeometry(0.022, 0.006, 8, 20), alloy, [0, 0.02, 0], weight);
    if (goal.slow) {
      // Un peso da venti chili, di ghisa.
      mesh(
        new THREE.CylinderGeometry(0.062, 0.078, 0.13, 30),
        standard('#3a4146', 0.55, 0.6),
        [0, -0.075, 0],
        weight,
      );
      mesh(new THREE.CylinderGeometry(0.03, 0.062, 0.03, 24), iron, [0, 0.004, 0], weight);
      const face = mesh(
        new THREE.PlaneGeometry(0.085, 0.043),
        new THREE.MeshStandardMaterial({ map: keep(label('20 kg', '#3a4146', '#f3ead6')), roughness: 0.6 }),
        [0, -0.072, 0.079],
        weight,
      );
      face.castShadow = false;
      face.rotation.x = -0.12;
    } else {
      // Un rotolo di filo per la stampante.
      for (const edge of [-1, 1])
        mesh(
          new THREE.CylinderGeometry(0.078, 0.078, 0.008, 34).rotateX(Math.PI / 2),
          standard('#22282b', 0.6),
          [0, -0.08, edge * 0.032],
          weight,
        );
      mesh(
        new THREE.CylinderGeometry(0.064, 0.064, 0.056, 34).rotateX(Math.PI / 2),
        standard(side > 0 ? '#ee7a2c' : '#7fae2e', 0.5),
        [0, -0.08, 0],
        weight,
      );
      mesh(
        new THREE.CylinderGeometry(0.022, 0.022, 0.075, 20).rotateX(Math.PI / 2),
        alloy,
        [0, -0.08, 0],
        weight,
      );
    }
    mergeStill(weight, [], keep);
    // Di tre quarti si vede il filo colorato.
    if (!goal.slow) weight.rotation.y = 0.95;
    const drop = mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 1, 8), rope, [dropX, 0, z]);
    drop.castShadow = false;
    const low = goal.slow ? 0.145 : 0.165;
    return { light, weight, drop, dropX, z, top: wheelY, low, high: wheelY - 0.1, lift: 0.14 };
  });
  mergeStill(still, [plate], keep);

  const shapes = new Map<Kind, THREE.BufferGeometry>();
  const pieces: Piece[] = hang(board.tray, sizes).map(({ kind, at, scale }, i) => {
    let shape = shapes.get(kind);
    if (!shape) shapes.set(kind, (shape = gearShape(sizes[kind], TINT[kind])));
    const node = mesh(shape, plastic, [worldX(at[0]), worldY(at[1]), 0]);
    node.scale.set(scale, scale, 1);
    node.rotation.z = scatter(i + 5) * 6;
    return { kind, radii: sizes[kind], home: at, scale, node };
  });

  // Dove si aggancia la ruota che si sta portando.
  const ghostPaint = new THREE.MeshBasicMaterial({
    color: '#b8ff3a',
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    toneMapped: false,
  });
  const ghost = mesh(new THREE.RingGeometry(0.86, 1, 56), ghostPaint, [0, 0, 0.012]);
  const choice = mesh(
    new THREE.RingGeometry(1.06, 1.16, 56),
    new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }),
    [0, 0, FRONT + 0.03],
  );
  for (const ring of [ghost, choice]) {
    ring.castShadow = ring.receiveShadow = ring.visible = false;
  }

  let fitted = '';
  const fit = () => {
    const height = context.canvas.clientHeight || 562;
    const open = context.free();
    const above = open.top + MARGIN;
    const below = Math.max(0, height - open.bottom) + MARGIN;
    const name = `${height} ${above} ${below} ${camera.aspect}`;
    if (name === fitted) return;
    fitted = name;
    const free = Math.max(120, height - above - below);
    const left = worldX(board.goals.some(({ at }) => at[0] < WIDE / 2) ? -3 : -1.1);
    const right = worldX(RACK.left + RACK.wide + 0.5);
    const view = Math.max(((tall + 0.13) * height) / free, (right - left) / camera.aspect);
    const far = view / 2 / Math.tan(THREE.MathUtils.degToRad(FOV) / 2);
    const centre = (left + right) / 2;
    const lift = middle + ((above - below) / 2 / height) * view;
    camera.fov = FOV;
    camera.position.set(centre - far * 0.04, lift + far * 0.07, far);
    camera.lookAt(centre, lift, 0);
    camera.updateProjectionMatrix();
  };
  const ray = new THREE.Raycaster();
  const wall = new THREE.Plane(new THREE.Vector3(0, 0, 1), -FRONT);
  const hit = new THREE.Vector3();
  const color = new THREE.Color();
  /** Di quanto è girata ogni ruota fissa e ogni ruota posata. */
  const angles: number[] = [0];

  return {
    scene,
    camera,
    pieces,
    /** Il punto del pannello sotto il puntatore, in unità. */
    at(pointer: THREE.Vector2): Spot | null {
      ray.setFromCamera(pointer, camera);
      return ray.ray.intersectPlane(wall, hit) ? [hit.x / U + WIDE / 2, hit.y / U - 0.95] : null;
    },
    spot: ([x, y]: Spot, into: THREE.Vector3) => into.set(worldX(x), worldY(y), FRONT),
    /** `place` `null` = non ci sta. */
    aim(at: Spot | null, radius: number, meshed: boolean, place: boolean): void {
      ghost.visible = at !== null;
      if (!at) return;
      ghost.position.set(worldX(at[0]), worldY(at[1]), 0.012);
      ghost.scale.setScalar((radius + 0.2) * U);
      ghostPaint.color.set(place ? (meshed ? '#b8ff3a' : '#f3ead6') : '#ff5a3c');
    },
    choose(piece: Piece | null, at: Spot, scale: number): void {
      choice.visible = piece !== null;
      if (!piece) return;
      choice.position.set(worldX(at[0]), worldY(at[1]), FRONT + 0.03);
      choice.scale.setScalar(Math.max(...piece.radii) * scale * U);
    },
    /** Una ruota va verso il suo posto: nella rastrelliera, in mano o sul pannello. */
    move(piece: Piece, at: Spot, scale: number, lift: number, quick: number): number {
      const { position, scale: size } = piece.node;
      position.x += (worldX(at[0]) - position.x) * quick;
      position.y += (worldY(at[1]) - position.y) * quick;
      position.z += (lift - position.z) * quick;
      size.x = size.y += (scale - size.x) * quick;
      return Math.hypot(worldX(at[0]) - position.x, worldY(at[1]) - position.y);
    },
    /** Gira tutto secondo `train`; `placed` sono le ruote sul pannello, nell'ordine dopo quelle fisse. */
    turn(
      train: Train,
      gears: readonly { at: Spot; radii: Radii }[],
      placed: readonly Piece[],
      motor: number,
    ): void {
      angles[0] = motor;
      for (let i = 1; i < train.order.length; i++) {
        const me = train.order[i]!;
        const { gear, layer } = train.from[me]!;
        const a = gears[gear]!;
        const b = gears[me]!;
        const [na, nb] = [a.radii[layer] * TEETH, b.radii[layer] * TEETH];
        const way = Math.atan2(b.at[1] - a.at[1], b.at[0] - a.at[0]);
        // Dove A ha un dente, B ha un vuoto: e continuano così mentre girano.
        const tooth = ((way - angles[gear]!) * na) / (Math.PI * 2);
        angles[me] = way + Math.PI - ((0.5 - tooth) * Math.PI * 2) / nb;
      }
      for (const i of train.order) {
        const node = nodes[i] ?? placed[i - nodes.length]!.node;
        node.rotation.z = angles[i]!;
      }
    },
    /** Un carico sale, scende o trema. `done`: tutti a posto, si va fino in cima. */
    pull(i: number, state: Load, speed: number, delta: number, time: number, done: boolean): void {
      const load = loads[i]!;
      const top = done ? 1 : 0.5;
      if (state === 'up') load.lift = Math.min(top, load.lift + delta * speed);
      else if (state === 'back') load.lift = Math.max(0, load.lift - delta * speed);
      const y =
        THREE.MathUtils.lerp(load.low, load.high, load.lift) +
        (state === 'heavy' ? Math.sin(time * 46) * 0.0025 : 0);
      const slack = load.lift <= 0 && state === 'back' ? Math.sin(time * 9) * 0.03 : 0;
      load.weight.position.set(load.dropX, y, load.z);
      load.weight.rotation.z = slack + (state === 'up' && load.lift < top ? Math.sin(time * 3) * 0.05 : 0);
      const long = Math.max(0.01, load.top - y - 0.03);
      load.drop.scale.y = long;
      load.drop.position.y = load.top - long / 2;
      load.light.color.lerp(color.set(LAMP[state]), Math.min(1, delta * 12));
    },
    fit,
    dispose: stage.dispose,
  };
}
