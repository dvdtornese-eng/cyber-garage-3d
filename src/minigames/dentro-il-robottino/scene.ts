// Il tappeto verde di Robotica: il robottino in mezzo, i pezzi tolti in fila a sinistra, il vassoio dei ricambi
// a destra, il cacciavite. Qui si muove tutto; le regole stanno in logic.ts.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadSurfaces, withSurfaces } from '../../rendering/surfaces';
import { createStage, painted, scatter } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import { PIECES, WAY, isOut, type Game, type Piece } from './logic';
import { HOME, base, eyes, model, type Look, type V } from './model';

/** La fila sul tappeto: dove comincia, quanto è larga, dove stanno le righe. */
const LEFT = -4.05;
const WIDE = 2.9;
const ROWS = [-0.68, 0.12, 0.92] as const;
const TRAY: readonly V[] = [
  [1.74, 0.06, -0.64],
  [1.74, 0.06, 0.08],
  [1.74, 0.06, 0.8],
];
/** Le direzioni in cui si sfilano i pezzi. */
export const DIRECTION = {
  up: new THREE.Vector3(0, 1, 0),
  side: new THREE.Vector3(0, 0, 1),
  back: new THREE.Vector3(-1, 0, 0),
  turn: new THREE.Vector3(0, 1, 0),
} as const;

/** Come si posa un pezzo sul tappeto: ruote di piatto, viti coricate. */
function laid(piece: Piece): THREE.Quaternion {
  const turn = new THREE.Euler();
  if (piece === 'ingranaggio' || piece === 'ruota' || piece === 'motore' || piece === 'connettore')
    turn.x = -Math.PI / 2;
  if (piece.startsWith('vite')) turn.z = Math.PI / 2;
  return new THREE.Quaternion().setFromEuler(turn);
}
/** I pezzi grandi, sul tappeto, si disegnano più piccoli perché la fila ci stia. */
const SHRUNK: Partial<Record<Piece, number>> = { coperchio: 0.58, telaio: 0.58, ingranaggio: 1.15 };

export interface Item {
  piece: Piece;
  group: THREE.Group;
  material: THREE.MeshStandardMaterial;
  /** Ingombro nel suo posto. */
  box: THREE.Box3;
  /** Ingombro da posato: centro, fondo e misure. */
  flat: { x: number; y: number; z: number; w: number; d: number };
  target: THREE.Vector3;
  turn: THREE.Quaternion;
  /** Come sta, posato sul tappeto. */
  laid: THREE.Quaternion;
  size: number;
  /** La quota a cui sta fermo. */
  rest: number;
  /** Un punto di passaggio: prima si sfila diritto, poi si va. */
  via: THREE.Vector3;
  passing: number;
  glow: number;
  home: boolean;
}

export type Play = 'off' | 'test' | 'leftover' | 'won';

export function createScene(context: ShellContext, game: Game, trayLabel: string) {
  const stage = createStage(context, true);
  const { scene, camera, keep, mesh } = stage;
  void loadSurfaces().catch(() => {});
  const reflections = context.environment('studio');
  scene.environment = reflections;
  scene.environmentIntensity = 0.55;
  for (const node of scene.children)
    if (node instanceof THREE.DirectionalLight) {
      // Il tappeto è largo: le ombre lo devono coprire tutto.
      Object.assign(node.shadow.camera, { left: -4.6, right: 4, top: 3, bottom: -3 });
      if (node.color.b > node.color.r) {
        node.color.set('#ffc08a');
        node.intensity = 0.7;
      }
    }
  camera.fov = 26;

  // Il muro dell'officina, sfocato: pannello forato e attrezzi appesi.
  scene.background = keep(
    painted(512, 320, (c) => {
      const wall = c.createLinearGradient(0, 0, 0, 320);
      wall.addColorStop(0, '#3a3129');
      wall.addColorStop(1, '#221c18');
      c.fillStyle = wall;
      c.fillRect(0, 0, 512, 320);
      c.fillStyle = 'rgba(0,0,0,0.4)';
      for (let x = 10; x < 512; x += 22) for (let y = 8; y < 320; y += 22) c.fillRect(x, y, 4, 4);
      c.filter = 'blur(2px)';
      c.strokeStyle = '#7d766c';
      c.lineCap = 'round';
      for (let i = 0; i < 9; i++) {
        const x = 30 + i * 56 + scatter(i) * 20;
        const long = 40 + scatter(i + 7) * 50;
        c.lineWidth = 5 + scatter(i + 3) * 5;
        c.beginPath();
        c.moveTo(x, 14);
        c.lineTo(x, 14 + long);
        c.stroke();
        c.strokeStyle = i % 3 ? '#7d766c' : '#a86a2a';
        c.beginPath();
        c.arc(x, 22 + long, 9, 0, i % 2 ? 7 : 4.5);
        c.stroke();
      }
      c.filter = 'none';
      // Sotto il tavolo è buio: il pannello sfuma.
      const dark = c.createLinearGradient(0, 135, 0, 225);
      dark.addColorStop(0, 'rgba(18,14,12,0)');
      dark.addColorStop(1, 'rgb(18,14,12)');
      c.fillStyle = dark;
      c.fillRect(0, 135, 512, 185);
      const lamp = c.createRadialGradient(150, 40, 10, 150, 80, 300);
      lamp.addColorStop(0, 'rgba(255,190,110,0.4)');
      lamp.addColorStop(1, 'rgba(255,190,110,0)');
      c.fillStyle = lamp;
      c.fillRect(0, 0, 512, 320);
    }),
  );

  const solid = (color: string, roughness: number, metalness = 0, map: THREE.Texture | null = null) =>
    keep(new THREE.MeshStandardMaterial({ color, roughness, metalness, map }));

  // Il banco di legno e il tappeto da taglio.
  const wood = keep(
    painted(512, 256, (c) => {
      c.fillStyle = '#8f6a4b';
      c.fillRect(0, 0, 512, 256);
      for (let i = 0; i < 110; i++) {
        c.strokeStyle = `rgba(60,34,16,${0.12 + scatter(i) * 0.3})`;
        c.lineWidth = 1 + scatter(i + 9) * 2;
        const y = scatter(i + 3) * 256;
        c.beginPath();
        c.moveTo(0, y);
        c.bezierCurveTo(170, y + scatter(i + 5) * 14 - 7, 340, y - scatter(i + 7) * 14 + 7, 512, y);
        c.stroke();
      }
    }),
  );
  mesh(new RoundedBoxGeometry(8.4, 0.2, 3.5, 2, 0.05), solid('#ffffff', 0.55, 0, wood), [-0.9, -0.13, 0.1]);
  mesh(new RoundedBoxGeometry(6.6, 0.04, 2.75, 2, 0.015), solid('#1d4636', 0.9), [-0.92, -0.021, 0.1]);
  const grid = keep(
    painted(1320, 550, (c) => {
      c.fillStyle = '#2b6049';
      c.fillRect(0, 0, 1320, 550);
      for (let i = 0; i < 500; i++) {
        c.fillStyle = scatter(i) > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.09)';
        c.fillRect(scatter(i + 11) * 1320, scatter(i + 29) * 550, 4 + scatter(i + 2) * 40, 1.5);
      }
      c.fillStyle = 'rgba(205,235,215,0.15)';
      for (let x = 30; x < 1300; x += 25) c.fillRect(x, 26, x % 100 === 30 ? 2.5 : 1, 498);
      for (let y = 26; y < 530; y += 25) c.fillRect(30, y, 1260, y % 100 === 26 ? 2.5 : 1);
      c.fillStyle = 'rgba(225,245,230,0.6)';
      c.font = '16px sans-serif';
      for (let i = 0; i < 13; i++) c.fillText(String(i * 5), 30 + i * 100, 20);
      c.strokeStyle = 'rgba(225,245,230,0.4)';
      c.lineWidth = 3;
      c.strokeRect(30, 26, 1260, 500);
    }),
  );
  mesh(
    new THREE.PlaneGeometry(6.6, 2.75).rotateX(-Math.PI / 2),
    solid('#ffffff', 0.85, 0, grid),
    [-0.92, 0.001, 0.1],
  ).castShadow = false;

  // Il vassoio dei ricambi, con la sua etichetta.
  const plastic = solid('#3b4048', 0.6);
  /** Tante scatole della stessa plastica, un disegno solo. */
  const slab = (w: number, h: number, d: number, x: number, y: number, z: number) =>
    new RoundedBoxGeometry(w, h, d, 1, 0.012).translate(x, y, z);
  const walls = [
    slab(0.82, 0.05, 2.22, 0, 0.025, 0),
    ...[-0.42, 0.42].map((x) => slab(0.05, 0.13, 2.22, x, 0.065, 0)),
    ...[-1.08, -0.36, 0.36, 1.08].map((z) => slab(0.82, 0.11, 0.045, 0, 0.055, z)),
  ];
  mesh(mergeGeometries(walls)!, plastic, [1.74, 0, 0.08]);
  for (const wall of walls) wall.dispose();
  const label = keep(
    painted(256, 64, (c) => {
      c.fillStyle = '#e9e2cd';
      c.fillRect(0, 0, 256, 64);
      c.fillStyle = '#23201b';
      c.font = 'bold 40px sans-serif';
      c.textAlign = 'center';
      c.fillText(trayLabel, 128, 46);
    }),
  );
  mesh(
    new THREE.PlaneGeometry(0.62, 0.155).rotateX(-Math.PI / 2),
    solid('#ffffff', 0.8, 0, label),
    [1.74, 0.005, 1.28],
  );

  // Il cacciavite: la punta sta nell'origine.
  const driver = new THREE.Group();
  const steel = keep(new THREE.MeshStandardMaterial({ color: '#c3c8cf', metalness: 0.9, roughness: 0.3 }));
  const grip = solid('#e8890c', 0.4);
  const rubber = solid('#1c1d20', 0.8);
  const round = (top: number, low: number, long: number, y: number) =>
    new THREE.CylinderGeometry(top, low, long, 12).translate(0, y, 0);
  for (const [material, shapes] of [
    [steel, [round(0.022, 0.022, 0.3, 0.16), round(0.04, 0.04, 0.05, 0.32)]],
    [grip, [round(0.07, 0.055, 0.3, 0.49), new THREE.SphereGeometry(0.07, 12, 8).translate(0, 0.64, 0)]],
    [rubber, [round(0.074, 0.074, 0.09, 0.46)]],
  ] as const) {
    mesh(mergeGeometries([...shapes])!, material, [0, 0, 0], driver);
    for (const shape of shapes) shape.dispose();
  }
  scene.add(driver);
  function putDown(): void {
    driver.position.set(0.55, 0.075, 1.17);
    driver.rotation.set(0, 0.08, -Math.PI / 2);
  }
  putDown();

  // Le ombre di contatto, anche dove le ombre vere sono spente.
  const blot = keep(
    painted(64, 64, (c) => {
      const soft = c.createRadialGradient(32, 32, 4, 32, 32, 32);
      soft.addColorStop(0, 'rgba(0,0,0,0.6)');
      soft.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = soft;
      c.fillRect(0, 0, 64, 64);
    }),
  );
  const shades = new THREE.InstancedMesh(
    keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)),
    keep(new THREE.MeshBasicMaterial({ map: blot, transparent: true, depthWrite: false })),
    PIECES.length + 4,
  );
  shades.frustumCulled = false;
  scene.add(shades);
  const dummy = new THREE.Object3D();

  const metalwork = () =>
    withSurfaces(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: 0.8 }));
  const bot = new THREE.Group();
  scene.add(bot);
  mesh(base(), metalwork(), [0, 0, 0], bot);
  const lamp = keep(
    new THREE.MeshStandardMaterial({ color: '#1b2a12', emissive: '#9cff2e', emissiveIntensity: 0 }),
  );

  function build(piece: Piece, look: Look): Item {
    const group = new THREE.Group();
    const material = keep(metalwork());
    const { solid: shape, prints = [] } = model(piece, look);
    mesh(shape, material, [0, 0, 0], group);
    for (const print of prints) {
      group.add(print);
      const skin = print.material as THREE.MeshStandardMaterial;
      keep(skin.map!);
      keep(skin);
      keep(print.geometry);
    }
    if (piece === 'coperchio') {
      const pair = eyes(lamp);
      keep(pair.geometry);
      group.add(pair);
    }
    const box = new THREE.Box3().setFromObject(group);
    const flatTurn = laid(piece);
    group.quaternion.copy(flatTurn);
    const down = new THREE.Box3().setFromObject(group);
    group.quaternion.identity();
    return {
      piece,
      group,
      material,
      box,
      flat: {
        x: (down.min.x + down.max.x) / 2,
        y: down.min.y,
        z: (down.min.z + down.max.z) / 2,
        w: down.max.x - down.min.x,
        d: down.max.z - down.min.z,
      },
      target: new THREE.Vector3(),
      turn: new THREE.Quaternion(),
      laid: flatTurn,
      size: 1,
      rest: 0,
      via: new THREE.Vector3(),
      passing: 0,
      glow: 0,
      home: true,
    };
  }

  const items = {} as Record<Piece, Item>;
  for (const piece of PIECES)
    items[piece] = build(piece, { variant: 0, broken: piece === game.broken, teeth: game.teeth });
  const spares = game.spares.map((variant) =>
    build(game.broken, { variant, broken: false, teeth: game.teeth }),
  );
  /** Il pezzo vecchio, una volta cambiato, prende il posto del ricambio nel vassoio. */
  let old: { item: Item; slot: number } | null = null;

  /** Posa un pezzo in un punto, col centro lì e il fondo appoggiato. */
  function lay(item: Item, x: number, floor: number, z: number, size: number): void {
    const { flat } = item;
    item.target.set(x - flat.x * size, floor - flat.y * size, z - flat.z * size);
    item.rest = item.target.y;
    item.turn.copy(item.laid);
    item.size = size;
  }
  const inTray = (item: Item, slot: number) =>
    lay(
      item,
      TRAY[slot]![0],
      TRAY[slot]![1],
      TRAY[slot]![2],
      Math.min(1.25, 0.62 / Math.max(item.flat.w, item.flat.d)),
    );

  function adopt(item: Item, parent: THREE.Object3D): void {
    if (item.group.parent !== parent) parent.add(item.group);
  }

  let spin = 0;
  let play: Play = 'off';
  let clock = 0;
  let time = 0;

  /** Ogni cosa al posto che dice la partita. `snap`: subito, senza scorrere. */
  function sync(snap = false): void {
    let x = LEFT;
    let row = 0;
    for (const piece of PIECES) {
      const item = items[piece];
      const home = !isOut(game, piece);
      if (home !== item.home && !snap) {
        item.via.set(...HOME[piece]).addScaledVector(DIRECTION[WAY[piece]], 0.55);
        item.passing = 0.22;
      }
      item.home = home;
      if (home) {
        adopt(item, bot);
        item.target.set(...HOME[piece]);
        item.rest = item.target.y;
        item.turn.identity();
        item.size = 1;
      }
    }
    for (const piece of game.out) {
      const item = items[piece];
      const size = SHRUNK[piece] ?? (piece.startsWith('vite') ? 1.1 : 0.9);
      // Le viti sono piccole: intorno resta posto per prenderle.
      const width = Math.max(0.3, item.flat.w * size);
      if (x + width > LEFT + WIDE && x > LEFT && row < ROWS.length - 1) {
        row++;
        x = LEFT;
      }
      adopt(item, scene);
      lay(item, x + width / 2, 0, ROWS[row]!, size);
      x += width + 0.09;
    }
    const offered = isOut(game, game.broken) && !game.fixed;
    spares.forEach((item, slot) => {
      if (old?.slot === slot) return;
      if (offered) adopt(item, scene);
      else item.group.removeFromParent();
      inTray(item, slot);
    });
    if (old) inTray(old.item, old.slot);
    if (snap || context.reducedMotion)
      for (const item of [...Object.values(items), ...spares]) {
        item.passing = 0;
        item.group.position.copy(item.target);
        item.group.quaternion.copy(item.turn);
        item.group.scale.setScalar(item.size);
      }
  }

  /** Il ricambio entra nel robottino, il pezzo rotto va nel vassoio. Da chiamare prima di `sync`. */
  function swap(slot: number): void {
    const broken = items[game.broken];
    const fresh = spares[slot]!;
    items[game.broken] = fresh;
    fresh.home = false;
    spares[slot] = broken;
    old = { item: broken, slot };
    adopt(broken, scene);
  }

  const point = new THREE.Vector3();
  const corner = new THREE.Vector3();
  const size = new THREE.Vector3();
  const where = new THREE.Matrix4();
  const going = (item: Item) => where.compose(item.target, item.turn, size.setScalar(item.size));
  /** Il riquadro di un pezzo dove sta andando, in pixel della tela: sinistra, alto, destra, basso. */
  function rect(item: Item, out: number[], width: number, height: number): void {
    going(item);
    out[0] = out[1] = Infinity;
    out[2] = out[3] = -Infinity;
    const { min, max } = item.box;
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z);
      corner.applyMatrix4(where).project(camera);
      const x = ((corner.x + 1) / 2) * width;
      const y = ((1 - corner.y) / 2) * height;
      out[0] = Math.min(out[0]!, x);
      out[1] = Math.min(out[1]!, y);
      out[2] = Math.max(out[2]!, x);
      out[3] = Math.max(out[3]!, y);
    }
  }

  /** Il centro di un pezzo dove sta andando. */
  function centre(item: Item): THREE.Vector3 {
    return item.box.getCenter(point).applyMatrix4(going(item));
  }

  // L'inquadratura: tutto il tappeto e il robottino nel riquadro, il più grandi possibile.
  const look = new THREE.Vector3(0.24, Math.sin(0.82), Math.cos(0.82)).normalize();
  const FRAME: readonly V[] = [
    [-4.15, 0, -1.08],
    [-4.15, 0, 1.24],
    [2.22, 0, 1.36],
    [2.22, 0.1, -1.05],
    [-1.1, 1.2, -0.65],
    [1.1, 1.2, -0.65],
  ];
  const seen = FRAME.map(() => new THREE.Vector3());
  const target = new THREE.Vector3();
  function frame(aspect: number): void {
    const tall = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const wide = tall * aspect;
    target.set(-0.9, 0.3, 0.1);
    let distance = 12;
    for (let turn = 0; turn < 5; turn++) {
      camera.position.copy(target).addScaledVector(look, distance);
      camera.lookAt(target);
      camera.updateMatrixWorld();
      camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
      distance = 1;
      let left = Infinity;
      let right = -Infinity;
      let low = Infinity;
      let high = -Infinity;
      FRAME.forEach((p, i) => {
        const v = seen[i]!.set(...p).applyMatrix4(camera.matrixWorldInverse);
        const deep = -v.z;
        left = Math.min(left, v.x / deep);
        right = Math.max(right, v.x / deep);
        low = Math.min(low, v.y / deep);
        high = Math.max(high, v.y / deep);
        const back = deep - camera.position.distanceTo(target);
        distance = Math.max(distance, Math.abs(v.x) / wide - back, Math.abs(v.y) / tall - back);
      });
      // Si centra ciò che si vede.
      const length = camera.position.distanceTo(target);
      point.setFromMatrixColumn(camera.matrixWorld, 0);
      target.addScaledVector(point, ((left + right) / 2) * length);
      point.setFromMatrixColumn(camera.matrixWorld, 1);
      target.addScaledVector(point, ((low + high) / 2) * length);
    }
    camera.position.copy(target).addScaledVector(look, distance * 1.01);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  /** Che cosa fa il robottino quando si accende. */
  function move(delta: number): void {
    clock += delta;
    let power = 0;
    let x = 0;
    let z = 0;
    let turn = 0;
    let lean = 0;
    const still = context.reducedMotion;
    const flick = Math.sin(clock * 31) > 0.3 ? 1 : 0.1;
    if (play === 'won') {
      power = 2.2;
      const a = Math.min(clock * 1.1, still ? 0 : Infinity);
      x = Math.sin(a) * 0.4;
      z = (1 - Math.cos(a)) * 0.18;
      turn = -Math.sin(a) * 0.35;
      spin -= still ? 0 : delta * 6;
    } else if (play === 'leftover') {
      const a = Math.min(clock, 1.1);
      power = clock < 1.6 ? 2 * flick : 0.3;
      x = still ? 0.15 : a * 0.28;
      turn = still ? -0.2 : -a * 0.3;
      lean = 0.06 * Math.min(1, a);
    } else if (play === 'test') {
      const on = clock < 3.2;
      if (!on) play = 'off';
      else if (game.broken === 'ruota') {
        power = 1.8;
        lean = still ? 0.07 : Math.sin(clock * 9) * 0.06;
        x = still ? 0.1 : Math.sin(Math.min(clock, 3) * 1.05) * 0.25;
        turn = -x * 0.8;
        spin -= still ? 0 : delta * 5;
      } else if (game.broken === 'ingranaggio') {
        power = 1.8;
        // Avanti a strappi.
        x = still ? 0.05 : Math.sin(clock) * 0.2 + (Math.floor(clock * 7) % 2) * 0.035;
        spin = still ? 0 : -Math.floor(clock * 7) * 0.5;
      } else if (game.broken === 'motore') power = 1.6;
      else power = clock < 1.2 && flick > 0.5 ? 0.5 : 0;
    }
    lamp.emissiveIntensity = power;
    bot.position.set(x, 0, z);
    bot.rotation.set(lean, turn, 0);
    if (items.ruota.home) items.ruota.group.rotation.z = spin;
  }

  function animate(delta: number): void {
    time += delta;
    const ease = context.reducedMotion ? 1 : 1 - Math.exp(-14 * delta);
    for (const piece of PIECES) step(items[piece], delta, ease);
    for (const item of spares) step(item, delta, ease);
    move(delta);
    let n = 0;
    const shade = (x: number, z: number, w: number, d: number) => {
      dummy.position.set(x, 0.006, z);
      dummy.scale.set(w, 1, d);
      dummy.updateMatrix();
      shades.setMatrixAt(n++, dummy.matrix);
    };
    shade(bot.position.x, bot.position.z, 3, 2);
    for (const piece of game.out) {
      const { group, flat, size } = items[piece];
      shade(
        group.position.x + flat.x * size,
        group.position.z + flat.z * size,
        flat.w * size * 1.5,
        flat.d * size * 1.5,
      );
    }
    shades.count = n;
    shades.instanceMatrix.needsUpdate = true;
  }

  function step(item: Item, delta: number, ease: number): void {
    const { group, material } = item;
    if (item.passing > 0) {
      item.passing -= delta;
      group.position.lerp(item.via, ease);
    } else {
      group.position.lerp(item.target, ease);
      group.quaternion.slerp(item.turn, ease);
    }
    group.scale.setScalar(group.scale.x + (item.size - group.scale.x) * ease);
    if (item.glow > 0) item.glow = Math.max(0, item.glow - delta);
    // Chi tiene fermo si illumina d'arancione, a battiti.
    const beat = item.glow > 0 ? 0.35 + (context.reducedMotion ? 0 : 0.25 * Math.sin(time * 12)) : 0;
    material.emissive.setRGB(beat, beat * 0.4, 0);
  }

  sync(true);

  return {
    view: { scene, camera, contact: 0.06 },
    items: (piece: Piece) => items[piece],
    spare: (slot: number) => spares[slot]!,
    driver,
    putDown,
    sync,
    swap,
    rect,
    centre,
    frame,
    animate,
    play(kind: Play): void {
      play = kind;
      clock = 0;
      if (kind === 'off') spin = 0;
    },
    glow(piece: Piece, seconds: number): void {
      items[piece].glow = seconds;
    },
    time: () => time,
    dispose(): void {
      shades.dispose();
      stage.dispose();
    },
  };
}
export type BotScene = ReturnType<typeof createScene>;
