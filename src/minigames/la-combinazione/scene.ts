// La cassetta d'ottone sul banco, vista di fronte: rulli zigrinati, perni, leva e coperchio.
// La pianta la decide la pagina (in pixel, così tutto sta nello schermo): la scena la segue.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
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
      c.fillStyle = scatter(i) > 0.5 ? 'rgba(255,248,220,0.18)' : 'rgba(110,75,25,0.08)';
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

export function createScene(context: ShellContext, rules: Level, wheels: readonly number[]) {
  const stage = createStage(context, true);
  const { scene, camera, keep, mesh, standard } = stage;
  scene.background = keep(back());
  scene.environmentIntensity = 0.9;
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

  const brass = keep(new THREE.MeshStandardMaterial({ color: '#c99a4b', metalness: 0.9, roughness: 0.32 }));
  const oldBrass = keep(
    new THREE.MeshStandardMaterial({ color: '#7d5f30', metalness: 0.85, roughness: 0.46 }),
  );
  const dark = standard('#1d150d', 0.7, 0.3);
  const steel = keep(new THREE.MeshStandardMaterial({ color: '#c3c7cc', metalness: 1, roughness: 0.25 }));
  const knob = standard('#e8890c', 0.35);
  const planks = standard('#ffffff', 0.55);
  planks.map = keep(wood());

  const box = (material: THREE.Material, bevel = 0.06) =>
    mesh(new RoundedBoxGeometry(1, 1, 1, 2, bevel), material, [0, 0, 0]);

  const bench = box(planks, 0.04);
  const backPlate = box(dark, 0.02);
  const walls = [box(oldBrass), box(oldBrass), box(brass)] as const;
  const tray = box(oldBrass, 0.04);
  // Il coperchio gira sul bordo in alto, dietro.
  const hinge = new THREE.Group();
  scene.add(hinge);
  const lid = box(brass);
  hinge.add(lid);
  const screwGeometry = keep(new THREE.SphereGeometry(1, 10, 8));
  const screws = [0, 1, 2, 3].map(() => mesh(screwGeometry, steel, [0, 0, 0]));

  const r = radius(rules);
  const drum = keep(new THREE.CylinderGeometry(r, r, ROLL - 12, 64, 1, true).rotateZ(Math.PI / 2));
  const skin = keep(
    new THREE.MeshStandardMaterial({ map: keep(band(rules.symbols, r)), metalness: 0.7, roughness: 0.34 }),
  );
  const rim = keep(knurl(r * 1.05, 7));
  const step = (Math.PI * 2) / rules.symbols;
  const rolls = wheels.map((value) => {
    const holder = new THREE.Group();
    const spin = new THREE.Group();
    holder.add(spin);
    scene.add(holder);
    mesh(drum, skin, [0, 0, 0], spin);
    for (const side of [-1, 1]) mesh(rim, oldBrass, [(side * (ROLL - 6)) / 2, 0, 0], spin);
    // I due segni del traguardo: si legge il segno in mezzo.
    for (const side of [-1, 1])
      mesh(new THREE.ConeGeometry(5, 10, 3), knob, [(side * (ROLL + 5)) / 2, 0, r + 2], holder).rotation.z =
        (side * Math.PI) / 2;
    return { holder, spin, at: value, to: value };
  });

  const stem = keep(new THREE.CylinderGeometry(7, 8, 30, 16));
  const head = keep(new THREE.SphereGeometry(11, 16, 10));
  const slot = keep(new RoundedBoxGeometry(20, 52, 4, 2, 2));
  const up = keep(new THREE.MeshBasicMaterial({ color: '#a6f21a', toneMapped: false }));
  const half = keep(new THREE.MeshBasicMaterial({ color: '#ffab24', toneMapped: false }));
  const pins = wheels.map(() => {
    const holder = new THREE.Group();
    scene.add(holder);
    mesh(slot, dark, [0, 0, -12], holder);
    const pin = new THREE.Group();
    holder.add(pin);
    mesh(stem, steel, [0, -4, 0], pin);
    const tip = mesh(head, oldBrass, [0, 12, 0], pin);
    pin.position.y = -8;
    return { holder, pin, tip, rise: -8, lean: 0, toRise: -8, toLean: 0 };
  });

  const lever = new THREE.Group();
  const arm = new THREE.Group();
  scene.add(lever);
  lever.add(arm);
  mesh(new THREE.CylinderGeometry(6, 8, 78, 14), steel, [0, 39, 0], arm);
  mesh(new THREE.SphereGeometry(17, 24, 16), knob, [0, 84, 0], arm);
  mesh(new THREE.CylinderGeometry(20, 22, 26, 24).rotateZ(Math.PI / 2), oldBrass, [0, 0, -4], lever);

  let pulled = 0;
  let jam = 0;
  let open = 0;
  let casketX = 0;
  let unitWorld = 0.01;

  return {
    view: { scene, camera, contact: 0.05 },
    /** Segue la pagina. Non crea niente: sposta e ridimensiona. */
    place(plan: Plan): void {
      const px = SIGHT / plan.height;
      const u = plan.unit;
      unitWorld = u * px;
      const put = (node: THREE.Object3D, x: number, y: number, z = 0) =>
        node.position.set((x - plan.width / 2) * px, (plan.height / 2 - y) * px, z * px);
      const size = (node: THREE.Object3D, w: number, h: number, d: number) =>
        node.scale.set(w * px, h * px, d * px);
      const { casket } = plan;
      const left = casket.x - casket.w / 2;
      const top = casket.y - casket.h / 2;
      const bottom = casket.y + casket.h / 2;
      const deep = 2.2 * r * u;
      const edge = 10 * u;
      casketX = (casket.x - plan.width / 2) * px;
      put(backPlate, casket.x, casket.y, -deep);
      size(backPlate, casket.w, casket.h, 8 * u);
      put(walls[0], left, casket.y, -deep / 2);
      size(walls[0], edge, casket.h + edge, deep);
      put(walls[1], left + casket.w, casket.y, -deep / 2);
      size(walls[1], edge, casket.h + edge, deep);
      put(walls[2], casket.x, bottom, -deep / 2);
      size(walls[2], casket.w, edge, deep);
      put(hinge, casket.x, top, -deep);
      size(lid, casket.w + edge, edge, deep);
      lid.position.set(0, 0, (deep / 2) * px);
      screws.forEach((screw, i) => {
        put(screw, left + (i % 2 ? casket.w : 0), i < 2 ? top + edge : bottom - edge, edge / 2);
        screw.scale.setScalar(3.2 * u * px);
      });
      put(bench, plan.width / 2, bottom + edge / 2 + 22 * u, -deep / 2);
      size(bench, plan.width * 1.3, 40 * u, deep * 1.7);
      put(tray, plan.tray.x, plan.tray.y, -24 * u);
      size(tray, plan.tray.w, plan.tray.h, 10 * u);
      rolls.forEach((roll, i) => {
        const at = plan.rolls[i]!;
        put(roll.holder, at.x, at.y, -r * u);
        roll.holder.scale.setScalar(u * px);
      });
      pins.forEach((pin, i) => {
        const at = plan.pins[i]!;
        put(pin.holder, at.x, at.y);
        pin.holder.scale.setScalar(1.15 * u * px);
      });
      put(lever, plan.lever.x, plan.lever.y + 26 * u, -20 * u);
      lever.scale.setScalar(u * px);
    },
    /** Il rullo va verso `value`, che può essere a metà fra due segni e continua oltre il giro. */
    roll(index: number, value: number): void {
      rolls[index]!.to = value;
    },
    rollAt: (index: number): number => rolls[index]!.to,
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
      arm.rotation.x = context.reducedMotion ? 0 : Math.sin(pulled * Math.PI) * 1.9;
      jam = Math.max(0, jam - delta);
      const shake = context.reducedMotion ? 0 : Math.sin(jam * 70) * jam * 12 * unitWorld;
      for (const roll of rolls) roll.spin.position.x = shake / unitWorld;
      hinge.position.x = casketX + shake;
      hinge.rotation.x +=
        (open * -2 - hinge.rotation.x) * (context.reducedMotion ? 1 : 1 - Math.exp(-5 * delta));
    },
    dispose(): void {
      scene.traverse((node) => {
        if (node instanceof THREE.Mesh) node.geometry.dispose();
      });
      stage.dispose();
    },
  };
}
