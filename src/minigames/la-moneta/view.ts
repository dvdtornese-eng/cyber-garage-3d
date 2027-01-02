// Il distributore delle bevande visto da vicino: dietro il vetro un pannello di metallo con le levette
// di ottone, le fessure in alto, i vani in basso e la bibita che aspetta. Attorno, l'Area pausa vera.

import * as THREE from 'three';
import { MACHINES } from '../../content/rooms/garage-break';
import { isTouch } from '../../explorer/touch';
import { disposeTree } from '../../rendering/dispose';
import { addBreakRoom } from '../break-room';
import type { ShellContext } from '../shell/types';
import { fitToHost } from '../strato-su-strato/fit';
import { keepInView, onScreen } from '../strato-su-strato/inview';
import { LEVELS, preview, type Game } from './logic';

const COLOR = {
  night: '#16110e',
  plate: '#39434f',
  frame: '#aab2bf',
  brass: '#d9a441',
  gold: '#ffc247',
  dark: '#14181f',
  can: '#c8402f',
  lime: '#b8ff3a',
  amber: '#ffb45c',
} as const;

const [machine] = MACHINES;
/** Il centro della vetrina, davanti al vetro del distributore. */
export const BOARD = {
  x: machine.x - 0.16,
  y: 1.11,
  z: machine.z + machine.d / 2,
  w: 0.8,
  h: 1.24,
} as const;
const TOP = 1.54;
const BOTTOM = 0.78;
const CUP = 0.62;
const MOUTH = 1.62;
/** Il fondo della bocchetta, sotto il pannello. */
const TRAY = 0.37;
/** Quanto pende una levetta, in radianti. */
const TILT = 0.55;

/** Dove sta, in orizzontale, la corsia `slot`. */
export const laneX = (slot: number, slots: number): number =>
  BOARD.x + ((slot + 0.5) / slots - 0.5) * (BOARD.w - 0.04);
/** A che altezza sta la riga di levette `row`. */
export const rowY = (row: number, rows: number): number => TOP - ((row + 0.5) / rows) * (TOP - BOTTOM);
export const coinRadius = (rows: number, slots: number): number =>
  Math.min(BOARD.w / slots, (TOP - BOTTOM) / rows) * 0.27;
export { CUP, MOUTH };

/** Le monete che restano stanno in colonna accanto al pannello: la striscia del livello non le copre. */
const SHELF = { x: BOARD.x - BOARD.w / 2 - 0.05, y: 1.06, step: 0.06 } as const;

/** Dove si vedono la moneta in mano, la lattina, i numeri e le monete in attesa, nel livello `level`. */
export function extremes(level: number): THREE.Vector3[] {
  const { rows, slots, need } = LEVELS[level]!;
  const radius = coinRadius(rows, slots);
  const z = BOARD.z + 0.04;
  const points: THREE.Vector3[] = [];
  for (const slot of [0, slots - 1])
    for (const side of [-1, 1]) {
      const x = laneX(slot, slots) + side * radius;
      points.push(new THREE.Vector3(x, MOUTH + 0.055 + radius, z), new THREE.Vector3(x, CUP - 0.15, z));
    }
  for (const y of [SHELF.y - 0.03, SHELF.y + (need * 2 - 1) * SHELF.step + 0.03])
    points.push(new THREE.Vector3(SHELF.x - 0.03, y, z));
  return points;
}

/** I numeri delle corsie, tutti su una striscia sola. */
function numbers(slots: number, width: number): THREE.Mesh {
  // Col dito la vetrina si vede più piccola: i numeri si fanno più grandi per restare leggibili.
  const height = isTouch() ? 0.095 : 0.06;
  const canvas = document.createElement('canvas');
  const cell = Math.round((64 * width) / slots / height);
  canvas.width = slots * cell;
  canvas.height = 64;
  const pen = canvas.getContext('2d');
  if (pen)
    for (let i = 0; i < slots; i++) {
      const middle = (i + 0.5) * cell;
      pen.fillStyle = '#f3e7c9';
      pen.fillRect(middle - 26, 6, 52, 52);
      pen.fillStyle = '#241a10';
      pen.font = '700 42px system-ui, sans-serif';
      pen.textAlign = 'center';
      pen.textBaseline = 'middle';
      pen.fillText(String(i + 1), middle, 35);
    }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false }),
  );
}

/** La camera davanti alla vetrina, per una finestra larga `ratio` volte l'altezza. */
export function pose(camera: THREE.PerspectiveCamera, ratio: number, touch: boolean): void {
  // Col dito le proporzioni sono quelle del riquadro: il pannello lo riempie, dalle fessure ai numeri.
  const look = new THREE.Vector3(BOARD.x, touch ? 1.1 : 1.22, BOARD.z);
  camera.aspect = ratio;
  const tangent = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  // Il pannello deve starci tutto, con le righe di testo sopra e sotto.
  const distance = Math.max((touch ? 0.66 : 0.92) / tangent, 0.6 / (tangent * ratio));
  camera.position.set(look.x, look.y + distance * 0.06, look.z + distance);
  camera.lookAt(look);
  camera.updateProjectionMatrix();
}

export interface Scene {
  view: { scene: THREE.Scene; camera: THREE.PerspectiveCamera; contact: number };
  /** Le levette verso la loro pendenza, le monete in attesa, la fessura scelta e la strada (se si mostra). */
  sync(game: Game, leans: readonly (readonly number[])[], slot: number, path: boolean, delta: number): void;
  /** La bibita che scende: 0 nel vano, 1 coricata nella bocchetta. */
  serve(amount: number): void;
  /** La moneta che cade, o null per toglierla. */
  coin(at: { x: number; y: number; spin: number } | null): void;
  /** Quale fessura indica il puntatore, o -1. */
  pick(clientX: number, clientY: number, slots: number): number;
  dispose(): void;
}

export function createScene(
  { environment, canvas, host, reducedMotion, models }: ShellContext,
  game: Game,
): Scene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COLOR.night);
  scene.add(new THREE.HemisphereLight('#fff1dd', '#40302a', 1.1));
  const sun = new THREE.DirectionalLight('#ffe2bd', 1.6);
  sun.position.set(BOARD.x - 0.9, 2.4, BOARD.z + 1.6);
  sun.target.position.set(BOARD.x, BOARD.y, BOARD.z);
  scene.add(sun, sun.target);
  const leaveRoom = addBreakRoom(scene, models);

  const reflections = environment('studio');
  const metal = (color: string, roughness: number, metalness = 0.8) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, envMap: reflections });
  const plate = metal(COLOR.plate, 0.55, 0.6);
  const steel = metal(COLOR.frame, 0.3);
  const brass = metal(COLOR.brass, 0.28);
  const gold = metal(COLOR.gold, 0.3, 0.7);
  gold.emissive.set('#4a3405');
  const dark = new THREE.MeshStandardMaterial({ color: COLOR.dark, roughness: 0.8 });

  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    scene.add(mesh);
    return mesh;
  };
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
  const face = BOARD.z + 0.012;

  // Il pannello e la sua cornice, con una vite per angolo.
  add(box(BOARD.w, BOARD.h + 0.1, 0.02), plate, BOARD.x, BOARD.y + 0.03, BOARD.z);
  for (const side of [-1, 1]) {
    add(
      box(0.022, BOARD.h + 0.12, 0.06),
      steel,
      BOARD.x + side * (BOARD.w / 2 + 0.008),
      BOARD.y + 0.03,
      face,
    );
    for (const y of [BOARD.y - BOARD.h / 2, BOARD.y + BOARD.h / 2 + 0.05])
      add(new THREE.SphereGeometry(0.012, 10, 8), steel, BOARD.x + side * (BOARD.w / 2 - 0.022), y, face);
  }

  const { rows, slots } = game;
  const lane = (BOARD.w - 0.04) / slots;
  const radius = coinRadius(rows, slots);
  const place = new THREE.Matrix4();
  /** Tanti pezzi uguali, una chiamata sola. */
  const many = (geometry: THREE.BufferGeometry, material: THREE.Material, count: number) => {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  };
  const row0 = (
    count: number,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    y: number,
    z: number,
  ) => {
    const mesh = many(geometry, material, count);
    for (let i = 0; i < count; i++) mesh.setMatrixAt(i, place.makeTranslation(laneX(i, slots), y, z));
    return mesh;
  };

  const bars = many(box(lane * 0.72, 0.014, 0.026), brass, rows * slots);
  const pins = many(
    new THREE.CylinderGeometry(0.014, 0.014, 0.036, 10).rotateX(Math.PI / 2),
    steel,
    rows * slots,
  );
  const angles = new Float32Array(rows * slots);
  const turn = (i: number) => {
    place.makeRotationZ(angles[i]!);
    place.setPosition(laneX(i % slots, slots), rowY(Math.floor(i / slots), rows), face + 0.014);
    bars.setMatrixAt(i, place);
    pins.setMatrixAt(
      i,
      place.makeTranslation(laneX(i % slots, slots), rowY(Math.floor(i / slots), rows), face + 0.014),
    );
  };
  for (let i = 0; i < angles.length; i++) {
    angles[i] = -game.grid[Math.floor(i / slots)]![i % slots]! * TILT;
    turn(i);
  }

  // Le fessure in alto, i vani in basso, i numeri delle corsie e le pareti fra un vano e l'altro.
  row0(slots, box(lane * 0.66, 0.05, 0.04), steel, MOUTH, face + 0.006);
  row0(slots, box(lane * 0.46, 0.012, 0.042), dark, MOUTH + 0.01, face + 0.008);
  row0(slots, box(lane * 0.9, 0.012, 0.07), steel, CUP - 0.075, face + 0.02);
  const strip = numbers(slots, BOARD.w - 0.04);
  strip.position.set(BOARD.x, CUP - 0.12, face + 0.022);
  scene.add(strip);
  const walls = many(box(0.008, 0.14, 0.05), steel, slots + 1);
  for (let wall = 0; wall <= slots; wall++)
    walls.setMatrixAt(
      wall,
      place.makeTranslation(BOARD.x - (BOARD.w - 0.04) / 2 + wall * lane, CUP - 0.012, face + 0.012),
    );

  // La bibita: una lattina con il suo bordo, nel vano giusto, e il vano incorniciato di lime.
  const target = laneX(game.target, slots);
  const can = Math.min(0.036, lane * 0.28);
  const drink = new THREE.Group();
  drink.position.set(target, CUP - 0.018, face + 0.026);
  drink.add(new THREE.Mesh(new THREE.CylinderGeometry(can, can, 0.1, 18), metal(COLOR.can, 0.35, 0.6)));
  for (const y of [0.053, -0.05]) {
    const end = new THREE.Mesh(new THREE.CylinderGeometry(can * 0.86, can * 0.86, 0.008, 18), steel);
    end.position.y = y;
    drink.add(end);
  }
  scene.add(drink);
  // La bocchetta dove arriva la bibita: larga, perché la scritta in basso ne copre il centro.
  const rest = BOARD.x + (target < BOARD.x ? -0.33 : 0.33);
  add(box(0.78, 0.09, 0.02), dark, BOARD.x, TRAY + 0.045, face);
  add(box(0.8, 0.014, 0.12), steel, BOARD.x, TRAY - 0.007, face + 0.055);
  for (const side of [-1, 1])
    add(box(0.014, 0.09, 0.12), steel, BOARD.x + side * 0.395, TRAY + 0.038, face + 0.055);
  const glow = new THREE.MeshBasicMaterial({ color: COLOR.lime, toneMapped: false });
  for (const side of [-1, 1])
    add(box(0.01, 0.14, 0.012), glow, target + side * (lane / 2 - 0.012), CUP - 0.012, face + 0.042);

  const disc = (r: number) => new THREE.CylinderGeometry(r, r, 0.012, 24).rotateX(Math.PI / 2);
  const rim = (r: number) => new THREE.TorusGeometry(r * 0.68, r * 0.1, 6, 24).translate(0, 0, 0.007);
  const coin = (r: number) => {
    const group = new THREE.Group();
    group.add(new THREE.Mesh(disc(r), gold), new THREE.Mesh(rim(r), brass));
    scene.add(group);
    return group;
  };
  const falling = coin(radius);
  falling.visible = false;
  // La moneta in mano, sopra la fessura scelta, che si accende.
  const held = coin(radius);
  const lit = add(box(lane * 0.66, 0.012, 0.044), glow, BOARD.x, MOUTH - 0.024, face + 0.008);
  const { x: shelfX, y: shelfY } = SHELF;
  const waiting = many(disc(0.026), gold, game.coins);
  const waitingRim = many(rim(0.026), brass, game.coins);
  for (let i = 0; i < game.coins; i++) {
    place.makeTranslation(shelfX, shelfY + i * SHELF.step, face + 0.03);
    waiting.setMatrixAt(i, place);
    waitingRim.setMatrixAt(i, place);
  }
  add(box(0.07, 0.01, 0.06), steel, shelfX, shelfY - 0.032, face + 0.02);
  // I puntini della strada: lime se porta alla lattina, ambra se finisce accanto.
  const way = new THREE.MeshBasicMaterial({ color: COLOR.amber, toneMapped: false });
  const dots = many(new THREE.SphereGeometry(0.01, 8, 6), way, rows * 3 + 3);

  const camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.05, 30);
  const touch = isTouch();
  let aspect = 0;
  function frame(): void {
    const ratio = !touch && canvas.clientHeight ? canvas.clientWidth / canvas.clientHeight : camera.aspect;
    if (ratio === aspect) return;
    pose(camera, (aspect = ratio), touch);
  }
  frame();
  const unfit = fitToHost(scene, camera, canvas, host, frame);
  const level = LEVELS.findIndex((each) => each.rows === rows && each.need === game.need);
  const points = extremes(level);
  const unkeep = keepInView(scene, camera, canvas, host, (base) => onScreen(base, points));

  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const board = new THREE.Plane(new THREE.Vector3(0, 0, 1), -face);
  const hit = new THREE.Vector3();

  return {
    view: { scene, camera, contact: 0.03 },
    sync(now, leans, slot, path, delta) {
      frame();
      const ease = reducedMotion || delta === 0 ? 1 : 1 - Math.exp(-18 * delta);
      for (let i = 0; i < angles.length; i++) {
        angles[i] = angles[i]! + (-leans[Math.floor(i / slots)]![i % slots]! * TILT - angles[i]!) * ease;
        turn(i);
      }
      bars.instanceMatrix.needsUpdate = true;
      const left = now.coins - now.used;
      waiting.count = waitingRim.count = Math.max(0, left - (slot >= 0 ? 1 : 0));
      held.visible = lit.visible = slot >= 0 && left > 0;
      if (held.visible) {
        held.position.set(laneX(slot, slots), MOUTH + 0.055, face + 0.03);
        lit.position.x = laneX(slot, slots);
      }
      dots.count = 0;
      if (path && slot >= 0 && left > 0) {
        const lanes = preview(now, slot);
        way.color.set(lanes[rows] === now.target ? COLOR.lime : COLOR.amber);
        let x = laneX(lanes[0]!, slots);
        let y = MOUTH - 0.06;
        for (let row = 0; row <= rows; row++) {
          const nextX = laneX(lanes[Math.min(row, rows)]!, slots);
          const nextY = row < rows ? rowY(row, rows) + 0.04 : CUP + 0.08;
          for (let k = 1; k <= 3; k++)
            dots.setMatrixAt(
              dots.count++,
              place.makeTranslation(x + ((nextX - x) * k) / 3, y + ((nextY - y) * k) / 3, face + 0.045),
            );
          x = nextX;
          y = nextY;
        }
        dots.instanceMatrix.needsUpdate = true;
      }
    },
    serve(amount) {
      // Scende sempre più svelta, viene avanti per scavalcare il vano e si corica in un angolo.
      const k = amount * amount;
      drink.position.set(
        target + (rest - target) * amount,
        CUP - 0.018 + (TRAY + can - CUP + 0.018) * k,
        face + 0.026 + 0.07 * Math.min(1, amount * 3),
      );
      drink.rotation.z = (Math.PI / 2) * k;
    },
    coin(at) {
      falling.visible = at !== null;
      if (!at) return;
      falling.position.set(at.x, at.y, face + 0.045);
      falling.rotation.z = at.spin;
    },
    pick(clientX, clientY, count) {
      const area = canvas.getBoundingClientRect();
      pointer.set(((clientX - area.left) / area.width) * 2 - 1, 1 - ((clientY - area.top) / area.height) * 2);
      ray.setFromCamera(pointer, camera);
      if (!ray.ray.intersectPlane(board, hit)) return -1;
      if (hit.y < CUP - 0.15 || hit.y > MOUTH + 0.12) return -1;
      const slot = Math.floor(((hit.x - BOARD.x) / (BOARD.w - 0.04) + 0.5) * count);
      return slot >= 0 && slot < count ? slot : -1;
    },
    dispose() {
      unfit();
      unkeep();
      // Gli ambienti sono del gioco: si staccano, non si liberano.
      for (const material of [plate, steel, brass, gold]) material.envMap = null;
      for (const node of scene.children) if (node instanceof THREE.InstancedMesh) node.dispose();
      disposeTree(scene);
      leaveRoom();
    },
  };
}
