// La cassetta di ferro e ottone sul banco: rulli che sporgono dalle finestre, linguette, perni, leva, coperchio.
// La pianta la decide la pagina (in pixel, così tutto sta nello schermo): la scena la segue.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createStage, painted, scatter } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import { FIGURES } from './figures';
import type { Level, Pin } from './logic';

/** Larghezza di un rullo e raggio, nelle misure di progetto della pagina. */
export const ROLL = 76;
export const radius = (rules: Level): number => (rules.symbols > 6 ? 62 : rules.symbols > 4 ? 54 : 50);

/** Quanto è alta la vista sul piano z = 0, in unità della scena. */
const SIGHT = 4.2;
const FOV = 18;

/** Un riquadro della pagina, in pixel della tela: centro e misure. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Plan {
  width: number;
  height: number;
  /** Quanti pixel vale una misura di progetto. */
  unit: number;
  /** Altezza, in pixel, dell'area da toccare di una linguetta. */
  button: number;
  casket: Box;
  tray: Box;
  pins: Box[];
  rolls: Box[];
  lever: Box;
}

const back = () =>
  painted(512, 320, (c) => {
    const wall = c.createLinearGradient(0, 0, 0, 320);
    wall.addColorStop(0, '#1b1410');
    wall.addColorStop(1, '#34261b');
    c.fillStyle = wall;
    c.fillRect(0, 0, 512, 320);
    // La lampada sopra il banco.
    const lamp = c.createRadialGradient(200, 60, 10, 200, 90, 300);
    lamp.addColorStop(0, 'rgba(255,196,120,0.55)');
    lamp.addColorStop(1, 'rgba(255,196,120,0)');
    c.fillStyle = lamp;
    c.fillRect(0, 0, 512, 320);
    // Le assi della parete.
    for (let x = 0; x < 512; x += 64) {
      c.fillStyle = 'rgba(0,0,0,0.35)';
      c.fillRect(x, 0, 2, 320);
    }
  });

const wood = () =>
  painted(512, 128, (c) => {
    c.fillStyle = '#8a6244';
    c.fillRect(0, 0, 512, 128);
    for (let i = 0; i < 70; i++) {
      c.strokeStyle = `rgba(60,35,18,${0.15 + scatter(i) * 0.35})`;
      c.lineWidth = 1 + scatter(i + 9) * 2;
      const y = scatter(i + 3) * 128;
      c.beginPath();
      c.moveTo(0, y);
      c.bezierCurveTo(170, y + scatter(i + 5) * 14 - 7, 340, y - scatter(i + 7) * 14 + 7, 512, y);
      c.stroke();
    }
  });

/** La fascia del rullo srotolata: lungo x si gira, lungo y c'è la larghezza. */
function band(symbols: number, r: number): THREE.CanvasTexture {
  const cell = 128;
  const arc = (Math.PI * 2 * r) / symbols;
  const across = Math.round((cell * ROLL) / arc);
  const size = Math.min(cell, across) * 0.82;
  return painted(cell * symbols, across, (c) => {
    // Ottone tornito: righe sottilissime nel senso del giro.
    c.fillStyle = '#efd08a';
    c.fillRect(0, 0, cell * symbols, across);
    for (let i = 0; i < 90; i++) {
      c.fillStyle = scatter(i) > 0.5 ? 'rgba(255,248,220,0.14)' : 'rgba(110,75,25,0.04)';
      c.fillRect(0, scatter(i + 11) * across, cell * symbols, 1);
    }
    // Il segno 0 sta a cavallo della cucitura: si disegna alle due estremità.
    for (let i = 0; i <= symbols; i++) {
      const at = i * cell;
      c.fillStyle = 'rgba(90,60,20,0.4)';
      c.fillRect(at + cell / 2 - 1, 0, 2, across);
      const shape = new Path2D(FIGURES[(symbols - i) % symbols]!.path);
      for (const [shift, color] of [
        [3, '#fff0c4'],
        [0, '#2e1c06'],
      ] as const) {
        c.save();
        c.translate(at - shift, across / 2 + shift);
        c.rotate(Math.PI / 2);
        c.scale(size / 24, size / 24);
        c.translate(-12, -12);
        c.fillStyle = color;
        c.fill(shape, 'evenodd');
        c.restore();
      }
    }
  });
}

/** Un disco zigrinato: un dente sì e uno no rientra. */
function knurl(r: number, width: number): THREE.BufferGeometry {
  const teeth = 56;
  const geometry = new THREE.CylinderGeometry(r, r, width, teeth);
  const at = geometry.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i);
    const z = at.getZ(i);
    if (Math.hypot(x, z) > 1 && Math.round((Math.atan2(z, x) / (Math.PI * 2)) * teeth) & 1)
      at.setXYZ(i, x * 0.93, at.getY(i), z * 0.93);
  }
  return geometry.rotateZ(Math.PI / 2);
}

/** Un rettangolo dagli angoli tondi, centrato in x, y. */
function rounded<T extends THREE.Path>(path: T, x: number, y: number, w: number, h: number, r: number): T {
  const l = x - w / 2;
  const b = y - h / 2;
  path.moveTo(l + r, b);
  path.lineTo(l + w - r, b);
  path.quadraticCurveTo(l + w, b, l + w, b + r);
  path.lineTo(l + w, b + h - r);
  path.quadraticCurveTo(l + w, b + h, l + w - r, b + h);
  path.lineTo(l + r, b + h);
  path.quadraticCurveTo(l, b + h, l, b + h - r);
  path.lineTo(l, b + r);
  path.quadraticCurveTo(l, b, l + r, b);
  return path;
}

const panel = (x: number, y: number, w: number, h: number, r: number) =>
  rounded(new THREE.Shape(), x, y, w, h, r);

/** Una cornice: il riquadro di fuori meno quello di dentro, spesso `edge`. */
function ring(x: number, y: number, w: number, h: number, edge: number, r: number): THREE.Shape {
  const shape = panel(x, y, w + 2 * edge, h + 2 * edge, r + edge);
  shape.holes.push(rounded(new THREE.Path(), x, y, w, h, r));
  return shape;
}

const polygon = (...points: readonly (readonly [number, number])[]) =>
  new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));

/** Lamiere con lo smusso: la faccia davanti sta in `front`. */
const slab = (shapes: THREE.Shape | THREE.Shape[], front: number, depth: number, bevel: number) =>
  new THREE.ExtrudeGeometry(shapes, {
    depth,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 2,
    curveSegments: 5,
  }).translate(0, 0, front - depth - bevel);

/** La pelle di un metallo: chiazze della forgia e graffi. */
function grain(spots: number, scratches: number): THREE.CanvasTexture {
  const texture = painted(256, 256, (c) => {
    c.fillStyle = '#d6d6d6';
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < spots; i++) {
      c.fillStyle = scatter(i) > 0.5 ? 'rgba(255,255,255,0.1)' : 'rgba(40,30,20,0.1)';
      c.beginPath();
      c.arc(scatter(i + 31) * 256, scatter(i + 67) * 256, 1 + scatter(i + 5) * 4, 0, 7);
      c.fill();
    }
    for (let i = 0; i < scratches; i++) {
      c.fillStyle = scatter(i + 2) > 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(40,30,20,0.35)';
      c.fillRect(scatter(i + 13) * 256, scatter(i + 91) * 256, 8 + scatter(i) * 50, 1);
    }
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  // Le lamiere hanno le coordinate in misure di progetto.
  texture.repeat.set(1 / 180, 1 / 180);
  return texture;
}

export function createScene(context: ShellContext, rules: Level, wheels: readonly number[]) {
  const stage = createStage(context, true);
  const { scene, camera, keep, mesh, standard } = stage;
  scene.background = keep(back());
  // Dentro un banco la luce è tutta calda: il controluce azzurro del tavolo qui diventa ambra.
  for (const node of scene.children)
    if (node instanceof THREE.DirectionalLight && node.color.b > node.color.r) {
      node.color.set('#ffb066');
      node.intensity = 0.6;
    }
  camera.fov = FOV;
  const distance = SIGHT / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  camera.position.set(0, 0, distance);
  camera.lookAt(0, 0, 0);

  const reflections = context.environment('studio');
  // Riflessi smorzati: in qualità alta l'ottone non deve accendersi di alone.
  const metal = (color: string, roughness: number, map: THREE.Texture | null = null) =>
    keep(
      new THREE.MeshStandardMaterial({
        color,
        metalness: 0.9,
        roughness,
        map,
        envMap: reflections,
        envMapIntensity: 0.7,
      }),
    );
  const brass = metal('#f0bd5c', 0.3, keep(grain(60, 30)));
  const iron = metal('#5b5e66', 0.45, keep(grain(260, 40)));
  const oldBrass = metal('#8a6a36', 0.45);
  const steel = metal('#c3c7cc', 0.25);
  const dark = standard('#140f0a', 0.75, 0.4);
  const knob = standard('#e8890c', 0.35);
  const planks = standard('#ffffff', 0.55);
  planks.map = keep(wood());

  const r = radius(rules);
  const count = wheels.length;
  const bench = mesh(new RoundedBoxGeometry(1, 1, 1, 2, 0.04), planks, [0, 0, 0]);
  // Tutta la cassetta in un gruppo, nelle misure di progetto, con l'origine al centro.
  const casket = new THREE.Group();
  scene.add(casket);
  const part = (material: THREE.Material, parent: THREE.Object3D = casket) => {
    const node = new THREE.Mesh<THREE.BufferGeometry>(new THREE.BufferGeometry(), material);
    node.castShadow = node.receiveShadow = true;
    parent.add(node);
    return node;
  };
  const inner = part(dark);
  const body = part(brass);
  const face = part(iron);
  const trims = part(brass);
  const straps = part(iron);
  const slots = part(dark);
  const tray = part(dark);
  // Il coperchio gira sul bordo in alto, dietro.
  const hinge = new THREE.Group();
  casket.add(hinge);
  const lid = part(iron, hinge);
  const lidStraps = part(brass, hinge);

  /** Tanti pezzi uguali, una chiamata sola. */
  const many = (geometry: THREE.BufferGeometry, material: THREE.Material, total: number) => {
    const node = new THREE.InstancedMesh(geometry, material, total);
    node.castShadow = node.receiveShadow = true;
    node.frustumCulled = false;
    casket.add(node);
    return node;
  };
  const rivets = many(new THREE.SphereGeometry(3.6, 10, 8), steel, 12);
  // Le linguette sul bordo dei rulli, una sopra e una sotto, con la punta incisa.
  const tongue = new THREE.Shape()
    .moveTo(-23, 0)
    .lineTo(23, 0)
    .lineTo(20, 17)
    .quadraticCurveTo(18, 31, 0, 31)
    .quadraticCurveTo(-18, 31, -20, 17);
  const tabs = many(slab(tongue, 4, 5, 2.5), brass, 2 * count);
  const marks = many(slab(polygon([-10, 11], [10, 11], [0, 23]), 5, 1, 0.5), dark, 2 * count);
  const dummy = new THREE.Object3D();
  const press = new Float32Array(2 * count);
  /** Base delle linguette: x, distanza dal centro del rullo e y del rullo, per rullo. */
  const edges = wheels.map(() => ({ x: 0, y: 0, half: 0 }));
  let stretch = 1;
  function setTabs(): void {
    for (let i = 0; i < press.length; i++) {
      const { x, y, half } = edges[i >> 1]!;
      const way = i % 2 ? -1 : 1;
      dummy.position.set(x, y + way * (half - 3 + press[i]! * 3), -press[i]! * 5);
      dummy.rotation.z = i % 2 ? Math.PI : 0;
      dummy.scale.set(1, stretch, 1);
      dummy.updateMatrix();
      tabs.setMatrixAt(i, dummy.matrix);
      marks.setMatrixAt(i, dummy.matrix);
    }
    tabs.instanceMatrix.needsUpdate = marks.instanceMatrix.needsUpdate = true;
  }

  const drum = keep(new THREE.CylinderGeometry(r, r, ROLL - 12, 64, 1, true).rotateZ(Math.PI / 2));
  const skin = keep(
    new THREE.MeshStandardMaterial({
      map: keep(band(rules.symbols, r)),
      metalness: 0.7,
      roughness: 0.34,
    }),
  );
  const rim = keep(knurl(r * 1.05, 7));
  const step = (Math.PI * 2) / rules.symbols;
  const rolls = wheels.map((value) => {
    const holder = new THREE.Group();
    const spin = new THREE.Group();
    holder.add(spin);
    casket.add(holder);
    mesh(drum, skin, [0, 0, 0], spin);
    for (const side of [-1, 1]) mesh(rim, brass, [(side * (ROLL - 6)) / 2, 0, 0], spin);
    return { holder, spin, at: value, to: value };
  });

  const stem = keep(new THREE.CylinderGeometry(7, 8, 30, 16));
  const head = keep(new THREE.SphereGeometry(11, 16, 10));
  const up = keep(new THREE.MeshBasicMaterial({ color: '#a6f21a', toneMapped: false }));
  const half = keep(new THREE.MeshBasicMaterial({ color: '#ffab24', toneMapped: false }));
  const pins = wheels.map(() => {
    const holder = new THREE.Group();
    holder.scale.setScalar(1.15);
    casket.add(holder);
    const pin = new THREE.Group();
    holder.add(pin);
    mesh(stem, steel, [0, -4, 0], pin);
    const tip = mesh(head, oldBrass, [0, 12, 0], pin);
    pin.position.y = -8;
    return { holder, pin, tip, rise: -8, lean: 0, toRise: -8, toLean: 0 };
  });

  const lever = new THREE.Group();
  const arm = new THREE.Group();
  casket.add(lever);
  lever.add(arm);
  mesh(new THREE.CylinderGeometry(6, 8, 78, 14), steel, [0, 39, 0], arm);
  mesh(new THREE.SphereGeometry(17, 24, 16), knob, [0, 84, 0], arm);
  mesh(new THREE.CylinderGeometry(20, 22, 26, 24).rotateZ(Math.PI / 2), brass, [0, 0, -4], lever);

  /** Le lamiere su misura: si rifanno solo quando cambia la pianta. */
  let forged = '';
  function forge(
    w: number,
    h: number,
    windows: readonly { x: number; y: number; half: number }[],
    plate: Box,
    holes: readonly Box[],
    leverY: number,
  ): void {
    const shape = [w, h, plate.w, leverY, windows[0]!.y].map(Math.round).join();
    if (shape === forged) return;
    forged = shape;
    const set = (node: THREE.Mesh, geometry: THREE.BufferGeometry) => {
      node.geometry.dispose();
      node.geometry = geometry;
    };
    const wide = ROLL + 2;
    const deep = 1.5 * r;
    const front = panel(0, 0, w, h, 10);
    for (const at of windows) front.holes.push(rounded(new THREE.Path(), at.x, at.y, wide, 2 * at.half, 7));
    set(inner, slab(panel(0, 0, w, h, 10), -2 * r - 6, 4, 1));
    set(face, slab(front, -13, 8, 2.5));
    set(body, slab(ring(0, 0, w - 6, h - 6, 11, 9), -5, deep, 4));
    set(
      trims,
      slab(
        [
          ...windows.map((at) => ring(at.x, at.y, wide, 2 * at.half, 4.5, 7)),
          ring(plate.x, plate.y, plate.w, plate.h, 4, 8),
          // Le due punte che segnano il segno in mezzo.
          ...windows.flatMap((at) =>
            [-1, 1].map((side) => {
              const x = at.x + (side * (wide + 9)) / 2;
              return polygon([x, at.y - 7], [x - side * 10, at.y], [x, at.y + 7]);
            }),
          ),
        ],
        -7,
        4,
        2,
      ),
    );
    // Le staffe agli angoli, la piastra della leva, i ribattini.
    const corners = [
      [-1, 1],
      [1, 1],
      [-1, -1],
      [1, -1],
    ] as const;
    let rivet = 0;
    const irons = corners.map(([sx, sy]) => {
      const x = sx * (w / 2 + 9);
      const y = sy * (h / 2 + 9);
      for (const [dx, dy] of [
        [7, 7],
        [32, 7],
        [7, 32],
      ] as const)
        rivets.setMatrixAt(rivet++, dummy.matrix.makeTranslation(x - sx * dx, y - sy * dy, -1));
      return polygon(
        [x, y],
        [x - sx * 40, y],
        [x - sx * 40, y - sy * 14],
        [x - sx * 14, y - sy * 14],
        [x - sx * 14, y - sy * 40],
        [x, y - sy * 40],
      );
    });
    rivets.instanceMatrix.needsUpdate = true;
    set(straps, mergeFlat(slab(irons, -2, 3, 1.5), slab(panel(w / 2 + 34, leverY, 52, 74, 12), -24, 14, 3)));
    set(
      slots,
      slab(
        holes.map((at) => panel(at.x, at.y, 23, 60, 11)),
        -7,
        2,
        1,
      ),
    );
    set(tray, slab(panel(plate.x, plate.y, plate.w, plate.h, 8), -10, 2, 1));
    // Il coperchio, sdraiato: x larghezza, y spessore, z profondità dal cardine.
    const long = deep + 14;
    const flat = (shapes: THREE.Shape | THREE.Shape[], thick: number) =>
      slab(shapes, thick / 2, thick - 5, 2.5).rotateX(Math.PI / 2);
    set(lid, flat(panel(0, long / 2, w + 16, long, 12), 11));
    set(
      lidStraps,
      flat(
        [-1, 1].map((side) => panel(side * (w / 2 - 30), long / 2, 15, long + 3, 3)),
        15,
      ),
    );
    hinge.position.set(0, h / 2 + 13, -13 - deep);
  }

  let pulled = 0;
  let jam = 0;
  let open = 0;

  return {
    view: { scene, camera, contact: 0.05 },
    /** Segue la pagina: sposta ogni pezzo, e rifà le lamiere se la finestra cambia. */
    place(plan: Plan): void {
      const px = SIGHT / plan.height;
      const u = plan.unit;
      const at = (box: Box): Box => ({
        x: (box.x - plan.casket.x) / u,
        y: (plan.casket.y - box.y) / u,
        w: box.w / u,
        h: box.h / u,
      });
      const put = (node: THREE.Object3D, x: number, y: number, z = 0) =>
        node.position.set((x - plan.width / 2) * px, (plan.height / 2 - y) * px, z * px);
      put(casket, plan.casket.x, plan.casket.y);
      casket.scale.setScalar(u * px);
      put(bench, plan.width / 2, plan.casket.y + plan.casket.h / 2 + 33 * u, -r * u);
      bench.scale.set(plan.width * 1.3 * px, 40 * u * px, 3.5 * r * u * px);
      plan.rolls.map(at).forEach((box, i) => {
        rolls[i]!.holder.position.set(box.x, box.y, -r);
        Object.assign(edges[i]!, { x: box.x, y: box.y, half: box.h / 2 });
      });
      stretch = Math.min(36, plan.button / u - 6) / 31;
      setTabs();
      const holes = plan.pins.map(at);
      holes.forEach((box, i) => pins[i]!.holder.position.set(box.x, box.y, 0));
      const pivot = at(plan.lever).y - 26;
      lever.position.set(plan.casket.w / u / 2 + 34, pivot, -8);
      forge(plan.casket.w / u, plan.casket.h / u, edges, at(plan.tray), holes, pivot);
    },
    /** Il rullo va verso `value`, che può essere a metà fra due segni e continua oltre il giro. */
    roll(index: number, value: number): void {
      rolls[index]!.to = value;
    },
    rollAt: (index: number): number => rolls[index]!.to,
    /** La linguetta sopra (by > 0) o sotto si abbassa e torna. */
    nudge(index: number, by: number): void {
      press[2 * index + (by > 0 ? 0 : 1)] = context.reducedMotion ? 0 : 1;
    },
    pins(values: readonly Pin[]): void {
      pins.forEach((pin, i) => {
        const value = values[i]!;
        pin.toRise = value === 2 ? 10 : value === 1 ? 1 : -8;
        pin.toLean = value === 1 ? 0.55 : 0;
        pin.tip.material = value === 2 ? up : value === 1 ? half : oldBrass;
      });
    },
    pull(): void {
      pulled = 1;
    },
    /** La serratura si blocca con uno scatto. */
    jam(): void {
      jam = 0.5;
    },
    open(): void {
      open = 1;
    },
    animate(delta: number): void {
      const ease = context.reducedMotion ? 1 : 1 - Math.exp(-16 * delta);
      for (const roll of rolls) {
        roll.at += (roll.to - roll.at) * ease;
        roll.spin.rotation.x = -roll.at * step;
      }
      for (const pin of pins) {
        pin.rise += (pin.toRise - pin.rise) * ease;
        pin.lean += (pin.toLean - pin.lean) * ease;
        pin.pin.position.y = pin.rise;
        pin.pin.rotation.z = pin.lean;
      }
      pulled = Math.max(0, pulled - delta * 2.4);
      let moving = false;
      for (let i = 0; i < press.length; i++) {
        if (!press[i]) continue;
        press[i] = Math.max(0, press[i]! - delta * 6);
        moving = true;
      }
      if (moving) setTabs();
      arm.rotation.x = context.reducedMotion ? 0 : Math.sin(pulled * Math.PI) * 1.9;
      jam = Math.max(0, jam - delta);
      const shake = context.reducedMotion ? 0 : Math.sin(jam * 70) * jam * 12;
      for (const roll of rolls) roll.spin.position.x = shake;
      hinge.position.x = shake;
      hinge.rotation.x +=
        (open * -2 - hinge.rotation.x) * (context.reducedMotion ? 1 : 1 - Math.exp(-5 * delta));
    },
    dispose(): void {
      scene.traverse((node) => {
        if (node instanceof THREE.Mesh) node.geometry.dispose();
      });
      for (const node of [rivets, tabs, marks]) node.dispose();
      stage.dispose();
    },
  };
}

/** Due lamiere dello stesso ferro in una forma sola. */
function mergeFlat(a: THREE.BufferGeometry, b: THREE.BufferGeometry): THREE.BufferGeometry {
  const merged = mergeGeometries([a, b])!;
  a.dispose();
  b.dispose();
  return merged;
}
