// Ciò che si muove da solo nella piazza: un drone in ronda, un robot delle consegne e le foglie che cadono.

import {
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  SRGBColorSpace,
  TorusGeometry,
  type Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { layout, roverSpot } from '../../content/areas/campus';
import { Batch, random } from './kit';
import { onPhone } from './phone';

const SHELL = '#dfe4ea';
const NAVY = '#1f2f4a';
const RUBBER = '#1b1d22';
const ALU = '#aeb8c4';

/** Il robot fa avanti e indietro davanti all'ala destra del Garage. */
const ROUTE = { from: 6.5, to: 16.2, z: -15.6, speed: 0.75 };

const droneAngle = (time: number) => time * 0.16 + 0.9;

/** Dove sta il drone sulla pianta, dopo tanti secondi di ronda. */
export function droneAt(time: number, out: [number, number] = [0, 0]): [number, number] {
  const a = droneAngle(time);
  out[0] = Math.sin(a) * 9;
  out[1] = -5 + Math.cos(a) * 7;
  return out;
}

export function droneParts(): { body: Mesh; lights: Mesh; rotors: Mesh } {
  const body = new Batch();
  const lights = new Batch();
  const rotors = new Batch();
  body.add(new RoundedBoxGeometry(0.62, 0.2, 0.42, onPhone(2, 1), 0.08), SHELL);
  body.add(new RoundedBoxGeometry(0.34, 0.08, 0.26, 1, 0.03), NAVY, 0, 0.13, 0);
  body.add(new RoundedBoxGeometry(0.3, 0.2, 0.26, 1, 0.025), '#8a6a4a', 0, -0.27, 0);
  for (const x of [-0.14, 0.14]) body.box(0.025, 0.2, 0.025, RUBBER, x, -0.14, 0);
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      body.add(
        new CylinderGeometry(0.03, 0.03, 0.46, 6).rotateZ(Math.PI / 2).rotateY((-x * z * Math.PI) / 4),
        NAVY,
        x * 0.3,
        0,
        z * 0.24,
      );
      body.cylinder(0.055, 0.06, 0.1, RUBBER, x * 0.46, 0.04, z * 0.4, 8);
      body.add(
        new TorusGeometry(0.27, 0.014, onPhone(4, 3), onPhone(18, 12)).rotateX(Math.PI / 2),
        ALU,
        x * 0.46,
        0.09,
        z * 0.4,
      );
      rotors.add(
        new CircleGeometry(0.25, onPhone(14, 10)).rotateX(-Math.PI / 2),
        '#cfe9ff',
        x * 0.46,
        0.095,
        z * 0.4,
      );
      lights.box(0.05, 0.03, 0.05, z > 0 ? '#38c6e8' : '#ff5a5a', x * 0.46, -0.03, z * 0.4);
    }
  lights.box(0.2, 0.025, 0.012, '#38c6e8', 0, 0, 0.215);
  return {
    body: body.mesh(new MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.3 })),
    lights: lights.mesh(new MeshBasicMaterial({ vertexColors: true }), 'none'),
    rotors: rotors.mesh(
      new MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        side: DoubleSide,
      }),
      'none',
    ),
  };
}

/** Lo schermo sul coperchio: il giro di oggi, con una strada fatta due volte. */
function routeScreen(): Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#06101a';
  ctx.fillRect(0, 0, 128, 96);
  const stops = [
    [20, 72],
    [30, 22],
    [78, 16],
    [108, 52],
    [68, 76],
  ] as const;
  const road = (a: number, b: number, color: string, shift = 0) => {
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(stops[a]![0], stops[a]![1] + shift);
    ctx.lineTo(stops[b]![0], stops[b]![1] + shift);
    ctx.stroke();
  };
  ctx.lineWidth = 5;
  for (let i = 0; i < stops.length; i++) road(i, (i + 1) % stops.length, '#a8f030');
  road(1, 4, '#a8f030');
  road(1, 4, '#ff7a3d', 8);
  ctx.fillStyle = '#ffffff';
  for (const [x, y] of stops) ctx.fillRect(x - 5, y - 5, 10, 10);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const screen = new Mesh(
    new PlaneGeometry(0.46, 0.34).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ map }),
  );
  screen.position.set(-0.05, 0.605, 0);
  return screen;
}

export function robot(): Group {
  const body = new Batch();
  const lights = new Batch();
  body.add(new RoundedBoxGeometry(0.72, 0.36, 0.5, onPhone(2, 1), 0.11), SHELL, 0, 0.36, 0);
  body.add(new RoundedBoxGeometry(0.6, 0.07, 0.44, 1, 0.03), NAVY, 0, 0.56, 0);
  body.box(0.74, 0.05, 0.46, NAVY, 0, 0.19, 0);
  for (const x of [-0.24, 0, 0.24])
    for (const z of [-0.25, 0.25])
      body.add(
        new CylinderGeometry(0.095, 0.095, 0.07, onPhone(12, 8)).rotateX(Math.PI / 2),
        RUBBER,
        x,
        0.095,
        z,
      );
  body.cylinder(0.008, 0.008, 0.62, ALU, -0.3, 0.9, 0.18, 5);
  lights.box(0.12, 0.07, 0.01, '#8fdc14', -0.24, 1.18, 0.18);
  for (const z of [-0.256, 0.256]) lights.box(0.46, 0.022, 0.006, '#38c6e8', 0, 0.42, z);
  for (const z of [-0.13, 0.13]) lights.box(0.006, 0.05, 0.08, '#eafaff', 0.363, 0.38, z);
  const group = new Group();
  group.add(
    body.mesh(new MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.2 })),
    lights.mesh(new MeshBasicMaterial({ vertexColors: true }), 'none'),
  );
  return group;
}

const LEAF_TINTS = ['#d8ad3c', '#a9ad3e', '#c4742e'];

/** Sagoma di foglia: punta, picciolo e due lembi un poco piegati lungo la nervatura. */
function leafGeometry(): BufferGeometry {
  const stem = [-0.07, 0, 0];
  const middle = [-0.012, 0, 0];
  const tip = [0.072, 0, 0];
  const points: number[] = [];
  for (const s of [-1, 1]) {
    const low = [-0.045, 0.012, s * 0.028];
    const wide = [-0.002, 0.016, s * 0.04];
    const high = [0.036, 0.011, s * 0.024];
    for (const tri of [
      [stem, low, middle],
      [low, wide, middle],
      [middle, wide, high],
      [middle, high, tip],
    ])
      points.push(...tri.flat());
  }
  points.push(-0.095, 0, 0.002, -0.068, 0, -0.004, -0.068, 0, 0.004);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** Foglie che scendono dalle chiome, ognuna col suo tempo. */
function fallingLeaves(): { mesh: InstancedMesh; move: (time: number) => void } {
  const trees = layout.trees;
  const rand = random(71);
  const leaves = Array.from({ length: 48 }, (_, i) => {
    const [x, z, scale] = trees[i % trees.length]!;
    return {
      x: x + (rand() - 0.5) * 2.4 * scale,
      z: z + (rand() - 0.5) * 2.4 * scale,
      top: 2.4 + rand() * 1.6 * scale,
      phase: rand(),
      speed: 0.05 + rand() * 0.05,
    };
  });
  const mesh = new InstancedMesh(
    leafGeometry(),
    new MeshStandardMaterial({ roughness: 0.75, emissive: '#1d1704', side: DoubleSide }),
    leaves.length,
  );
  const tint = new Color();
  leaves.forEach((_, i) => mesh.setColorAt(i, tint.set(LEAF_TINTS[i % LEAF_TINTS.length]!)));
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  const dummy = new Object3D();
  const move = (time: number) => {
    leaves.forEach((leaf, i) => {
      const t = (leaf.phase + time * leaf.speed) % 1;
      const sway = Math.sin(time * 1.7 + leaf.phase * 20) * 0.35;
      dummy.position.set(leaf.x + sway, leaf.top * (1 - t) + 0.03, leaf.z + sway * 0.6);
      // Dondola mentre scende e si posa di piatto.
      const air = Math.min(1, (1 - t) * 8);
      dummy.rotation.set(
        Math.sin(time * 2.3 + i) * 1.1 * air,
        i + time * 0.8 * air,
        Math.cos(time * 1.6 + i) * 0.7 * air,
      );
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  move(0);
  mesh.computeBoundingSphere();
  return { mesh, move };
}

/**
 * Aggiunge la vita alla piazza. `viewer` è la posizione della camera: il robot si ferma e aspetta quando
 * qualcuno gli arriva vicino.
 */
export function buildAmbient(world: Group, viewer: Vector3): (time: number, delta: number) => void {
  const drone = new Group();
  const { body, lights, rotors } = droneParts();
  drone.add(body, lights, rotors);
  const rover = robot();
  rover.add(routeScreen());
  const leaves = fallingLeaves();
  world.add(drone, rover, leaves.mesh);

  let travelled = 2;
  const length = ROUTE.to - ROUTE.from;
  const move = (time: number, delta: number) => {
    // Un ovale largo sopra la piazza, alto più di lampioni e alberi.
    const a = droneAngle(time);
    const [x, z] = droneAt(time);
    drone.position.set(x, 7.6 + Math.sin(time * 1.3) * 0.12, z);
    drone.rotation.set(0.06, Math.atan2(Math.sin(a) * 7, Math.cos(a) * 9), Math.sin(time * 0.9) * 0.05);

    const near = Math.hypot(viewer.x - rover.position.x, viewer.z - rover.position.z) < 8.5;
    if (!near) travelled = (travelled + delta * ROUTE.speed) % (length * 2);
    const back = travelled > length;
    rover.position.set(ROUTE.from + (back ? length * 2 - travelled : travelled), 0, ROUTE.z);
    rover.rotation.y = back ? Math.PI : 0;
    roverSpot[0] = rover.position.x;
    leaves.move(time);
  };
  move(0, 0);
  return move;
}
