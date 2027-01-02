// Il pannello di prova sul muro di Elettronica: alimentatore, scatole col coperchio trasparente, apparecchi veri,
// cavi colorati e il vassoio dei ricambi. Dietro, il Laboratorio. Tutto in codice, colori sui vertici.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import lightUrl from '../../assets/rooms/electronics-light.webp?url';
import light from '../../assets/rooms/electronics-light.json';
import { addRoom } from '../shell/room';
import { createStage, painted, scatter } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import { first, type Puzzle } from './logic';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Dove sta il pannello nella stanza: sopra il banco, accanto all'oscilloscopio. */
const AT = [1.1, 1.72, -3.2] as const;
const COLORS = ['#c8372d', '#2f6fd0', '#e2a51c', '#2f9a55'];

type Place = readonly [number, number, number];

/** Un pezzo colorato al suo posto, pronto da fondere con gli altri. */
function part(shape: THREE.BufferGeometry, color: string, at: Place, turn: Place = [0, 0, 0]) {
  const geometry = shape.index ? shape.toNonIndexed() : shape;
  if (geometry !== shape) shape.dispose();
  geometry
    .rotateX(turn[0])
    .rotateY(turn[1])
    .rotateZ(turn[2])
    .translate(...at);
  const c = new THREE.Color(color);
  const count = geometry.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) c.toArray(colors, i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

const box = (w: number, h: number, d: number, color: string, at: Place, turn?: Place) =>
  part(new RoundedBoxGeometry(w, h, d, 1, Math.min(w, h, d) * 0.25), color, at, turn);
/** Cilindro con l'asse in verticale; `turn` [PI/2,0,0] lo punta verso chi guarda. */
const rod = (r: number, long: number, color: string, at: Place, turn?: Place, top = r) =>
  part(new THREE.CylinderGeometry(top, r, long, 18), color, at, turn);
const ball = (r: number, color: string, at: Place) => part(new THREE.SphereGeometry(r, 14, 10), color, at);
const torus = (r: number, tube: number, color: string, at: Place, arc = Math.PI * 2, turn?: Place) =>
  part(new THREE.TorusGeometry(r, tube, 8, 28, arc), color, at, turn);
const FRONT: Place = [Math.PI / 2, 0, 0];

interface Model {
  solid: THREE.BufferGeometry[];
  metal?: THREE.BufferGeometry[];
  glass?: THREE.BufferGeometry[];
  /** Ciò che si illumina quando va. */
  glow?: THREE.BufferGeometry[];
  moving?: THREE.BufferGeometry[];
  pivot?: Place;
  /** La luce si vede anche da spenta (la lampadina c'è comunque). */
  bulb?: boolean;
  /** Ciò che si muove c'è solo quando va (note, bolle). */
  ghost?: boolean;
  animate?(mesh: THREE.Object3D, time: number): void;
}

/** Gli apparecchi, attorno allo zero, larghi circa 22 cm. */
const MODELS: Record<string, () => Model> = {
  lamp: () => ({
    solid: [rod(0.055, 0.02, '#2d4f45', [0, -0.08, 0.06])],
    metal: [rod(0.008, 0.12, '#c9a35c', [0, -0.015, 0.06])],
    glass: [part(new THREE.CylinderGeometry(0.035, 0.08, 0.075, 20, 1, true), '#3d8a74', [0, 0.065, 0.06])],
    glow: [ball(0.037, '#ffe08a', [0, 0.035, 0.06])],
    bulb: true,
  }),
  fan: () => ({
    solid: [rod(0.05, 0.02, '#3c4247', [0, -0.095, 0.05]), box(0.03, 0.1, 0.03, '#3c4247', [0, -0.05, 0.03])],
    metal: [
      torus(0.088, 0.007, '#cfd3d6', [0, 0.01, 0.08]),
      box(0.17, 0.008, 0.008, '#cfd3d6', [0, 0.01, 0.045]),
    ],
    moving: [0, 1, 2].map((i) =>
      part(
        new THREE.SphereGeometry(0.038, 12, 8).scale(0.65, 1.1, 0.14).translate(0, 0.043, 0),
        '#5fb6c9',
        [0, 0, 0],
        [0, 0, (i * Math.PI * 2) / 3],
      ),
    ),
    pivot: [0, 0.01, 0.07],
    animate: (mesh, t) => (mesh.rotation.z = -t * 9),
  }),
  bell: () => ({
    solid: [rod(0.085, 0.02, '#4a3527', [0, 0.02, 0.012], FRONT)],
    metal: [
      part(
        new THREE.SphereGeometry(0.072, 22, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        '#d9a93f',
        [0, 0.02, 0.02],
        FRONT,
      ),
      ball(0.014, '#e8e4da', [0, 0.02, 0.095]),
    ],
    glow: [-1, 1].flatMap((side) =>
      [0.095, 0.118].map((r) =>
        torus(r, 0.005, '#ffd35a', [0, 0.02, 0.03], 0.9, [0, 0, (side < 0 ? Math.PI : 0) - 0.45]),
      ),
    ),
    moving: [rod(0.006, 0.07, '#b9bdc0', [0, -0.035, 0]), ball(0.017, '#33363a', [0, -0.07, 0])],
    pivot: [0, -0.02, 0.07],
    animate: (mesh, t) => (mesh.rotation.z = Math.sin(t * 26) * 0.5),
  }),
  clock: () => ({
    solid: [
      rod(0.092, 0.025, '#efe9da', [0, 0, 0.018], FRONT),
      torus(0.095, 0.013, '#77523c', [0, 0, 0.032]),
      ...Array.from({ length: 12 }, (_, i) => {
        const a = (i * Math.PI) / 6;
        return box(
          0.007,
          0.018,
          0.004,
          '#2a2621',
          [Math.sin(a) * 0.072, Math.cos(a) * 0.072, 0.033],
          [0, 0, -a],
        );
      }),
      box(0.01, 0.048, 0.004, '#2a2621', [0.017, 0.01, 0.035], [0, 0, -1.05]),
      box(0.008, 0.066, 0.004, '#2a2621', [-0.022, 0.022, 0.038], [0, 0, 0.8]),
    ],
    moving: [box(0.005, 0.08, 0.004, '#d8322a', [0, 0.028, 0]), ball(0.009, '#d8322a', [0, 0, 0])],
    pivot: [0, 0, 0.044],
    animate: (mesh, t) => (mesh.rotation.z = -Math.floor(t * 2) * (Math.PI / 12)),
  }),
  display: () => ({
    solid: [
      box(0.23, 0.14, 0.05, '#2f353b', [0, 0.005, 0.03]),
      box(0.2, 0.1, 0.012, '#0d1410', [0, 0.01, 0.056]),
    ],
    // Quattro cifre a trattini e i due punti.
    glow: [
      ...[-0.07, -0.034, 0.034, 0.07].flatMap((x, n) =>
        [0.032, 0, -0.032]
          .map((y) => box(0.018, 0.006, 0.003, '#8fdc14', [x, y + 0.01, 0.064]))
          .concat(
            [1, -1].map((s) =>
              box(0.006, 0.026, 0.003, '#8fdc14', [x + (n % 2 ? 0.011 : s * 0.011), 0.01 + s * 0.016, 0.064]),
            ),
          ),
      ),
      ...[0.016, -0.016].map((y) => box(0.007, 0.007, 0.003, '#8fdc14', [0, y + 0.01, 0.064])),
    ],
  }),
  leds: () => ({
    solid: [box(0.25, 0.05, 0.02, '#e9e6dc', [0, 0.005, 0.015], [0, 0, 0.18])],
    glow: ['#ff4b3a', '#ffb020', '#8fdc14', '#38c6e8', '#7a6bff', '#ff5fb4'].map((color, i) => {
      const x = (i - 2.5) * 0.04;
      return box(0.022, 0.024, 0.016, color, [x, 0.005 + x * 0.18, 0.032]);
    }),
    bulb: true,
  }),
  motor: () => ({
    solid: [box(0.14, 0.03, 0.08, '#4a3527', [0, -0.085, 0.05])],
    metal: [
      rod(0.048, 0.09, '#9aa2a8', [0, -0.03, 0.06]),
      rod(0.05, 0.012, '#c9a35c', [0, 0.018, 0.06]),
      rod(0.006, 0.11, '#e8e4da', [0, 0.07, 0.06]),
    ],
    moving: [box(0.1, 0.055, 0.006, '#d8322a', [0.055, 0, 0])],
    pivot: [0, 0.095, 0.06],
    animate: (mesh, t) => (mesh.rotation.y = t * 5),
  }),
  radio: () => ({
    solid: [
      box(0.23, 0.13, 0.06, '#8a5c38', [0, -0.025, 0.035]),
      ...[-0.03, -0.015, 0, 0.015, 0.03].map((y) =>
        box(0.09, 0.007, 0.006, '#2a2018', [-0.055, y - 0.025, 0.066]),
      ),
      rod(0.017, 0.016, '#e9e6dc', [0.035, -0.05, 0.07], FRONT),
      rod(0.017, 0.016, '#e9e6dc', [0.082, -0.05, 0.07], FRONT),
    ],
    metal: [rod(0.004, 0.14, '#cfd3d6', [0.115, 0.09, 0.04], [0, 0, -0.35])],
    glow: [box(0.09, 0.028, 0.008, '#ffb347', [0.055, 0, 0.066])],
    bulb: true,
    // Le note che escono.
    moving: [-0.05, 0.03].flatMap((x, i) => [
      ball(0.015, '#f5f0e0', [x, i * 0.025, 0]),
      box(0.006, 0.05, 0.006, '#f5f0e0', [x + 0.012, i * 0.025 + 0.025, 0]),
    ]),
    pivot: [0, 0.07, 0.07],
    ghost: true,
    animate: (mesh, t) => (mesh.position.y += Math.sin(t * 5) * 0.012 - (mesh.position.y - mesh.userData.y)),
  }),
  pump: () => ({
    solid: [
      box(0.23, 0.02, 0.09, '#2f353b', [0, -0.09, 0.05]),
      box(0.2, 0.022, 0.07, '#a8906b', [0, -0.07, 0.05]),
      ball(0.018, '#ff8a2a', [0.04, -0.01, 0.05]),
      part(new THREE.ConeGeometry(0.015, 0.024, 8), '#ff8a2a', [0.065, -0.01, 0.05], [0, 0, Math.PI / 2]),
      rod(0.01, 0.07, '#3c7a4a', [-0.07, -0.03, 0.04]),
    ],
    glass: [box(0.21, 0.15, 0.08, '#6fbfe0', [0, -0.01, 0.05])],
    moving: [0, 1, 2].map((i) => ball(0.01 + i * 0.002, '#ffffff', [(i % 2) * 0.016, i * 0.032, 0])),
    pivot: [-0.03, -0.055, 0.1],
    ghost: true,
    animate: (mesh, t) => (mesh.position.y = mesh.userData.y + ((t * 0.06) % 0.035)),
  }),
};

/** Le assi di legno chiaro del pannello. */
const planks = () =>
  painted(512, 256, (c) => {
    const tones = ['#b8875a', '#aa7c52', '#c09066', '#b08257'];
    for (let plank = 0; plank < 4; plank++) {
      c.fillStyle = tones[plank]!;
      c.fillRect(0, plank * 64, 512, 64);
      c.fillStyle = 'rgba(60,35,15,0.55)';
      c.fillRect(0, plank * 64, 512, 2);
      for (let i = 0; i < 22; i++) {
        const seed = plank * 37 + i;
        c.fillStyle = `rgba(90,55,25,${0.1 + scatter(seed) * 0.22})`;
        c.fillRect(
          scatter(seed + 100) * 560 - 80,
          plank * 64 + 4 + scatter(seed + 200) * 56,
          60 + scatter(seed + 300) * 200,
          1.5,
        );
      }
    }
  });

const tag = (text: string, width: number) =>
  painted(width, 64, (c) => {
    c.fillStyle = '#efe8d8';
    c.fillRect(0, 0, width, 64);
    c.fillStyle = '#17130e';
    c.font = '700 40px system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, width / 2, 35, width - 6);
  });

export function createFaultScene(
  context: Pick<ShellContext, 'environment' | 'models' | 'quality'>,
  puzzle: Puzzle,
  words: { both: string; either: string },
) {
  const stage = createStage(context, true);
  const { scene, camera, keep } = stage;
  const removeRoom = addRoom(scene, context.models, {
    model: 'room-electronics',
    light: lightUrl,
    scale: light.scala,
    at: [-AT[0], -AT[1], -AT[2]],
    // Davanti al pannello non resta niente.
    hide: (p) =>
      p.z > AT[2] - 0.05 && p.z < AT[2] + 4 && p.y > 1.05 && p.y < 2.4 && Math.abs(p.x - AT[0]) < 1.4,
    glow: 0.8,
  });

  const vertex = (roughness: number, metalness: number) =>
    keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness }));
  const solid = vertex(0.55, 0.05);
  const metal = vertex(0.3, 0.85);
  const glass = keep(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.08,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const lit = keep(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  const unlit = keep(
    new THREE.MeshStandardMaterial({ vertexColors: true, color: '#6a6a6a', roughness: 0.3 }),
  );

  const fuse = (parts: THREE.BufferGeometry[]) => {
    const merged = keep(mergeGeometries(parts));
    for (const geometry of parts) geometry.dispose();
    return merged;
  };
  function add(parts: THREE.BufferGeometry[], material: THREE.Material, parent: THREE.Object3D = scene) {
    const node = new THREE.Mesh(fuse(parts), material);
    node.castShadow = node.receiveShadow = material !== glass && material !== lit;
    parent.add(node);
    return node;
  }
  function plate(map: THREE.Texture, w: number, h: number, at: Place): void {
    const node = new THREE.Mesh(
      keep(new THREE.PlaneGeometry(w, h)),
      keep(new THREE.MeshStandardMaterial({ map: keep(map), roughness: 0.7 })),
    );
    node.position.set(...at);
    scene.add(node);
  }

  // Con quattro apparecchi (primo livello) il pannello è più piccolo e tutto sta vicino: si vede più grande.
  const few = puzzle.kinds.length === 4;
  const half = few ? { x: 0.86, y: 0.43 } : { x: 1.16, y: 0.56 };
  const supplyX = few ? -0.65 : -0.98;
  const boxX = supplyX + 0.36;

  // Il pannello, con le sue quattro viti.
  const board = stage.mesh(
    new RoundedBoxGeometry(half.x * 2, half.y * 2, 0.05, 3, 0.018),
    new THREE.MeshStandardMaterial({ map: keep(planks()), roughness: 0.6 }),
    [0, 0, -0.025],
  );
  board.castShadow = false;

  const solids: THREE.BufferGeometry[] = [];
  const metals: THREE.BufferGeometry[] = [];
  const glasses: THREE.BufferGeometry[] = [];
  for (const x of [-1, 1])
    for (const y of [-1, 1])
      metals.push(rod(0.018, 0.012, '#d5d8da', [x * (half.x - 0.045), y * (half.y - 0.045), 0.006], FRONT));

  // Dove sta ogni pezzo.
  const items = puzzle.kinds.length;
  const cols = items === 4 ? 2 : 3;
  const rows = Math.ceil(items / cols);
  const head = first(puzzle);
  const gap = puzzle.boxes === 4 ? 0.255 : 0.33;
  // I rettangoli sono le aree da toccare: larghe almeno un dito anche sul telefono.
  const rects: Rect[] = [{ x: supplyX, y: -0.04, w: 0.27, h: 0.36 }];
  for (let i = 0; i < puzzle.boxes; i++)
    rects.push({ x: boxX, y: ((puzzle.boxes - 1) / 2 - i) * gap, w: 0.28, h: gap - 0.005 });
  for (let i = 0; i < items; i++) {
    const slot = puzzle.slots[i]!;
    rects.push({
      x: (few ? 0.19 : 0.23) + ((slot % cols) - (cols - 1) / 2) * (few ? 0.35 : 0.37),
      y: ((rows - 1) / 2 - Math.floor(slot / cols)) * 0.34,
      w: 0.33,
      h: 0.31,
    });
  }
  const levers: (Rect | null)[] = rects.map((r, piece) =>
    puzzle.off.includes(piece) ? { x: r.x + 0.13, y: r.y - 0.08, w: 0.2, h: 0.2 } : null,
  );
  const tray: Rect = { x: few ? 0.69 : 0.99, y: few ? -0.14 : -0.3, w: 0.23, h: 0.4 };
  const reach: Rect = { ...tray, x: tray.x - 0.02, w: 0.3 };

  // L'alimentatore.
  const supply = rects[0]!;
  solids.push(box(0.17, 0.27, 0.09, '#2f353b', [supply.x, supply.y, 0.045]));
  for (const y of [-0.06, -0.035, -0.01])
    solids.push(box(0.11, 0.009, 0.006, '#14171a', [supply.x, supply.y + y, 0.092]));
  metals.push(rod(0.022, 0.014, '#d5d8da', [supply.x, supply.y - 0.085, 0.092], FRONT));
  const supplyLamp = add([ball(0.022, '#ff5a3c', [supply.x, supply.y + 0.075, 0.095])], lit);

  // Le scatole: morsetti in vista sotto il coperchio trasparente, e la loro lettera.
  for (let i = 1; i < head; i++) {
    const { x, y } = rects[i]!;
    solids.push(box(0.19, 0.19, 0.035, '#8d8a80', [x, y, 0.018]));
    for (const dy of [-0.045, 0, 0.045]) metals.push(box(0.11, 0.022, 0.022, '#d2a64e', [x, y + dy, 0.044]));
    for (const dx of [-0.072, 0.072])
      for (const dy of [-0.072, 0.072])
        metals.push(rod(0.01, 0.014, '#e8e4da', [x + dx, y + dy, 0.075], FRONT));
    glasses.push(box(0.175, 0.175, 0.06, '#cfe8f2', [x, y, 0.06]));
    plate(tag(String.fromCharCode(64 + i), 64), 0.065, 0.065, [x - 0.105, y + 0.07, 0.096]);
  }

  // Gli apparecchi, ognuno con la sua mensola e la spia che dice se ha corrente.
  const appliances = puzzle.kinds.map((kind, i) => {
    const piece = head + i;
    const { x, y } = rects[piece]!;
    const model = MODELS[kind]!();
    const group = new THREE.Group();
    group.position.set(x - (levers[piece] ? 0.025 : 0), y + 0.015, 0);
    scene.add(group);
    const gx = group.position.x;
    const gy = group.position.y;
    solids.push(box(0.25, 0.026, 0.11, '#77523c', [gx, y - 0.103, 0.055]));
    // Ciò che sta fermo finisce nelle tre forme comuni: meno disegni.
    for (const g of model.solid) solids.push(g.translate(gx, gy, 0));
    for (const g of model.metal ?? []) metals.push(g.translate(gx, gy, 0));
    for (const g of model.glass ?? []) glasses.push(g.translate(gx, gy, 0));
    // La spia spenta è sempre lì; accesa, quella verde la copre.
    solids.push(ball(0.017, '#1f3318', [gx - 0.1, gy - 0.115, 0.118]));
    const pilot = ball(0.019, '#9cff3a', [-0.1, -0.115, 0.118]);
    const glow = add([pilot, ...(model.bulb ? [] : (model.glow ?? []))], lit, group);
    const bulbs = model.bulb && model.glow ? add(model.glow, lit, group) : null;
    let moving: THREE.Mesh | null = null;
    if (model.moving) {
      moving = add(model.moving, solid, group);
      moving.position.set(...model.pivot!);
      moving.userData.y = model.pivot![1];
    }
    return { glow, bulbs, moving, model, on: false };
  });

  // Gli interruttori.
  const toggles = levers.map((r) => {
    if (!r) return null;
    const x = r.x - 0.005;
    const y = r.y - 0.005;
    solids.push(box(0.075, 0.105, 0.03, '#e9e6dc', [x, y, 0.09]));
    const stick = add(
      [rod(0.014, 0.065, '#fa9f0b', [0, 0, 0.032], FRONT), ball(0.019, '#fa9f0b', [0, 0, 0.065])],
      solid,
    );
    stick.position.set(x, y, 0.1);
    return stick;
  });

  // I due cavi o uno su due: un'etichetta accanto all'ingresso.
  puzzle.inputs.forEach((from, piece) => {
    if (from.length < 2) return;
    const { x, y } = rects[piece]!;
    plate(tag(puzzle.either[piece] ? words.either : words.both, 160), 0.125, 0.05, [
      x - 0.085,
      y + 0.125,
      0.1,
    ]);
  });

  // Il vassoio dei ricambi.
  solids.push(box(tray.w, tray.h, 0.02, '#5f432c', [tray.x, tray.y, 0.01]));
  for (const side of [-1, 1])
    solids.push(box(0.018, tray.h, 0.05, '#77523c', [tray.x + (side * tray.w) / 2, tray.y, 0.03]));
  solids.push(box(tray.w, 0.018, 0.05, '#77523c', [tray.x, tray.y - tray.h / 2, 0.03]));

  add(solids, solid);
  add(metals, metal);
  add(glasses, glass).renderOrder = 2;

  /** Un blocchetto con due lamelle: il ricambio, e i pezzi vecchi. */
  const block = (body: string, stripe: string, spot?: string) =>
    fuse([
      box(0.12, 0.085, 0.055, body, [0, 0, 0]),
      box(0.12, 0.024, 0.006, stripe, [0, 0.008, 0.029]),
      box(0.014, 0.034, 0.008, '#d2a64e', [-0.028, -0.058, 0]),
      box(0.014, 0.034, 0.008, '#d2a64e', [0.028, -0.058, 0]),
      ...(spot ? [ball(0.02, spot, [0.022, 0.018, 0.022])] : []),
    ]);
  const spare = block('#2f7d8c', '#f3efe2');
  const burnt = block('#1d1714', '#3a2c22', '#e8661f');
  const clean = block('#d9d5c8', '#8fdc14');
  const node = (geometry: THREE.BufferGeometry, material: THREE.Material = solid) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    scene.add(mesh);
    return mesh;
  };
  const stock = [0, 1, 2].map((i) => {
    const mesh = node(spare);
    mesh.position.set(tray.x, tray.y - 0.115 + i * 0.125, 0.06);
    return mesh;
  });
  const carried = node(spare);
  carried.visible = false;
  const old = node(burnt);
  old.visible = false;
  // Il ricambio montato si vede accanto al pezzo.
  const fitted = rects.map((r, piece) => {
    const mesh = node(spare);
    mesh.scale.setScalar(0.65);
    mesh.position.set(
      r.x + (piece && piece < head ? 0.085 : 0),
      r.y - (piece && piece < head ? 0.085 : 0.095),
      0.12,
    );
    mesh.visible = false;
    return mesh;
  });

  // I cavi: dall'alimentatore alle scatole, dalle scatole agli apparecchi passando sotto le mensole.
  const grey = keep(new THREE.MeshStandardMaterial({ color: '#33302c', roughness: 0.6 }));
  const white = keep(
    new THREE.MeshStandardMaterial({ color: '#f6efe0', emissive: '#d8cdb0', roughness: 0.5 }),
  );
  const sheath = COLORS.map((color) => keep(new THREE.MeshStandardMaterial({ color, roughness: 0.5 })));
  const bright = COLORS.map((color) =>
    keep(new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.1, roughness: 0.4 })),
  );
  const cables: { from: number; to: number; points: [number, number][]; mesh: THREE.Mesh; z: number }[] = [];
  function cable(from: number, to: number, points: [number, number][], z: number): void {
    const path = new THREE.CurvePath<THREE.Vector3>();
    const v = points.map(([x, y]) => new THREE.Vector3(x, y, z));
    let at = v[0]!;
    for (let i = 1; i < v.length; i++) {
      const corner = v[i]!;
      const next = v[i + 1];
      if (!next) {
        path.add(new THREE.LineCurve3(at, corner));
        break;
      }
      const round = Math.min(0.03, at.distanceTo(corner) / 2, corner.distanceTo(next) / 2);
      const into = corner.clone().add(at.clone().sub(corner).setLength(round));
      const out = corner.clone().add(next.clone().sub(corner).setLength(round));
      path.add(new THREE.LineCurve3(at, into));
      path.add(new THREE.QuadraticBezierCurve3(into, corner, out));
      at = out;
    }
    const mesh = node(keep(new THREE.TubeGeometry(path, 90, 0.0085, 6)), from ? sheath[from - 1]! : grey);
    mesh.receiveShadow = true;
    cables.push({ from, to, points, mesh, z });
  }
  puzzle.inputs.forEach((from, to) => {
    const r = rects[to]!;
    from.forEach((source, n) => {
      if (to < head) {
        const x = boxX - 0.2 + to * 0.008;
        return cable(
          source,
          to,
          [
            [supply.x + 0.07, supply.y],
            [x, supply.y],
            [x, r.y],
            [r.x - 0.09, r.y],
          ],
          0.012,
        );
      }
      const s = rects[source]!;
      // Ogni scatola ha la sua corsia: i fili corrono paralleli e non si confondono.
      const lane = r.y - 0.13 - source * 0.011;
      const x = boxX + 0.13 + source * 0.022;
      const y = s.y + 0.05 - n * 0.02 - (to % 5) * 0.012;
      const end = r.x - 0.09 + n * 0.045;
      cable(
        source,
        to,
        [
          [s.x + 0.09, y],
          [x, y],
          [x, lane],
          [end, lane],
          [end, r.y - 0.08],
        ],
        0.008 + source * 0.006,
      );
    });
  });

  // Cornici: dove si è, e il pezzo che era rotto.
  const frame = (color: string) => {
    const parts = [
      box(1, 0.06, 0.02, color, [0, 0.5, 0]),
      box(1, 0.06, 0.02, color, [0, -0.5, 0]),
      box(0.06, 1, 0.02, color, [-0.5, 0, 0]),
      box(0.06, 1, 0.02, color, [0.5, 0, 0]),
    ];
    const mesh = add(parts, lit);
    mesh.visible = false;
    return mesh;
  };
  const here = frame('#8fdc14');
  const wrong = [frame('#ff3b2f'), frame('#ff3b2f')];
  const around = (mesh: THREE.Mesh, r: Rect | undefined) => {
    mesh.visible = !!r;
    if (!r) return;
    // Bordo sottile anche sui rettangoli grandi: si scala il contorno intero.
    mesh.position.set(r.x, r.y, 0.15);
    mesh.scale.set(Math.min(r.w, 0.34) * 0.9, Math.min(r.h, 0.32) * 0.96, 0.4);
  };

  /** Pezzo che salta fuori: secondi passati, da dove. */
  let jump = -1;
  let jumpFrom: Rect = supply;
  let time = 0;
  const focus = new Set<number>();

  function paint(): void {
    for (const { from, to, mesh, z } of cables) {
      const on = focus.has(to) || focus.has(from + 100);
      mesh.material = on ? (from ? bright[from - 1]! : white) : from ? sheath[from - 1]! : grey;
      mesh.position.z = on ? 0.05 - z : 0;
    }
  }

  return {
    scene,
    camera,
    rects,
    levers,
    tray: reach,
    half,
    cables: cables as readonly { from: number; to: number; points: readonly (readonly [number, number])[] }[],
    stock: (i: number) => stock[i]!.position,
    /** Accende i cavi in entrata e in uscita di questi pezzi. */
    light(pieces: readonly number[]): void {
      focus.clear();
      for (const p of pieces) {
        focus.add(p);
        // Le uscite: marcate a parte.
        focus.add(p + 100);
      }
      paint();
    },
    cursor(piece: number): void {
      around(here, rects[piece]);
    },
    reveal(pieces: readonly number[]): void {
      wrong.forEach((mesh, i) => around(mesh, rects[pieces[i] ?? -1]));
    },
    /** Che cosa va, quali interruttori sono su. */
    show(running: readonly boolean[], off: (piece: number) => boolean): void {
      supplyLamp.material = running[0] ? lit : unlit;
      appliances.forEach((a, i) => {
        a.on = running[head + i]!;
        a.glow.visible = a.on;
        if (a.bulbs) a.bulbs.material = a.on ? lit : unlit;
        if (a.moving && a.model.ghost) a.moving.visible = a.on;
      });
      toggles.forEach((stick, piece) => stick?.rotation.set(off(piece) ? 0.75 : -0.75, 0, 0));
    },
    /** Quanti ricambi restano nel vassoio. */
    spares(count: number): void {
      stock.forEach((mesh, i) => (mesh.visible = i < count));
    },
    carry(at: { x: number; y: number } | null): void {
      carried.visible = !!at;
      if (at) carried.position.set(at.x, at.y, 0.24);
    },
    /** Il ricambio va al suo posto e il pezzo vecchio salta fuori: bruciato se era lui. */
    swap(piece: number, wasBroken: boolean): void {
      fitted[piece]!.visible = true;
      old.geometry = wasBroken ? burnt : clean;
      jumpFrom = rects[piece]!;
      jump = 0;
      old.visible = true;
      old.position.set(jumpFrom.x + 0.09, jumpFrom.y + 0.08, 0.2);
      old.rotation.set(0, 0, -0.4);
    },
    update(delta: number, still: boolean): void {
      if (still) return;
      time += delta;
      for (const a of appliances) if (a.on && a.moving) a.model.animate!(a.moving, time);
      if (jump < 0) return;
      jump += delta;
      const t = Math.min(1, jump / 1.4);
      old.position.set(
        jumpFrom.x + 0.09 + t * 0.12,
        jumpFrom.y + 0.08 + Math.sin(t * Math.PI) * 0.18 - t * t * 0.4,
        0.2 + Math.sin(t * Math.PI) * 0.25,
      );
      old.rotation.set(t * 3, t * 2, -0.4 - t * 3);
      if (t === 1) {
        jump = -1;
        old.visible = false;
      }
    },
    dispose(): void {
      removeRoom();
      stage.dispose();
    },
  };
}

export type FaultScene = ReturnType<typeof createFaultScene>;
