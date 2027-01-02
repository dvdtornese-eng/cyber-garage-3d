// Il volano di Nives: ghisa verde, razze curve, il contrappeso bullonato e il pedale che lo muove con la sua biella.
// Accanto il quadrante, e la dinamo che accende la lampada.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createStage, keepWidth, painted, scatter } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import type { Rules } from './logic';

type Point = readonly [number, number, number];

const CENTER = { x: 0.1, y: 1.24 };
const RADIUS = 0.86;
/** La manovella, la biella e il pedale: lunghezze in metri. */
const CRANK = 0.17;
const ROD = 0.92;
const PEDAL = { x: -0.62, y: 0.16, long: 0.98 };
const FRONT = 0.3;
const DYNAMO = { x: 1.42, y: 0.42 };
const DIAL = { x: -1.42, y: 1.62, radius: 0.3, most: 2, sweep: 2.1 };

/** La stanza dietro, fuori fuoco: assi scure, la parete delle batterie accesa e la luce che scende dall'alto. */
const backdrop = () =>
  painted(1024, 576, (c) => {
    const wall = c.createLinearGradient(0, 0, 0, 576);
    wall.addColorStop(0, '#3d3226');
    wall.addColorStop(0.62, '#5a4630');
    wall.addColorStop(1, '#2a2019');
    c.fillStyle = wall;
    c.fillRect(0, 0, 1024, 576);
    for (let i = 0; i < 26; i++) {
      const plank = c.createLinearGradient(i * 40, 0, i * 40 + 40, 0);
      const dark = 0.1 + scatter(i) * 0.14;
      plank.addColorStop(0, `rgba(20,12,6,${dark + 0.16})`);
      plank.addColorStop(0.3, `rgba(20,12,6,${dark * 0.4})`);
      plank.addColorStop(1, `rgba(20,12,6,${dark})`);
      c.fillStyle = plank;
      c.fillRect(i * 40, 0, 40, 576);
    }
    const spot = (x: number, y: number, r: number, color: string, alpha: number, tall = 1) => {
      c.save();
      c.translate(x, y);
      c.scale(1, tall);
      const light = c.createRadialGradient(0, 0, 0, 0, 0, r);
      light.addColorStop(0, `rgba(${color},${alpha})`);
      light.addColorStop(0.45, `rgba(${color},${alpha * 0.45})`);
      light.addColorStop(1, `rgba(${color},0)`);
      c.fillStyle = light;
      c.fillRect(-r, -r, r * 2, r * 2);
      c.restore();
    };
    // Le batterie: cilindri di vetro con dentro la luce, sempre meno piene.
    for (let i = 0; i < 9; i++) {
      const x = 96 + i * 58;
      spot(x, 300, 46, '255,168,60', 0.5 - i * 0.025, 3.1);
      spot(x, 360 + i * 6, 20, '255,226,150', 0.75, 3.6);
      c.fillStyle = 'rgba(24,18,12,0.5)';
      c.fillRect(x + 24, 150, 10, 300);
    }
    // Il camino di luce e le piante sotto.
    const shaft = c.createLinearGradient(760, 0, 980, 0);
    shaft.addColorStop(0, 'rgba(255,236,190,0)');
    shaft.addColorStop(0.5, 'rgba(255,236,190,0.62)');
    shaft.addColorStop(1, 'rgba(255,236,190,0)');
    c.fillStyle = shaft;
    c.beginPath();
    c.moveTo(800, 0);
    c.lineTo(930, 0);
    c.lineTo(1010, 576);
    c.lineTo(730, 576);
    c.fill();
    for (let i = 0; i < 46; i++)
      spot(
        770 + scatter(i) * 210,
        380 + scatter(i + 60) * 130,
        16 + scatter(i + 120) * 26,
        i % 3 ? '66,104,44' : '150,176,74',
        0.55,
      );
    spot(870, 40, 260, '255,240,205', 0.5);
    const floor = c.createLinearGradient(0, 470, 0, 576);
    floor.addColorStop(0, 'rgba(22,15,10,0)');
    floor.addColorStop(1, 'rgba(22,15,10,0.85)');
    c.fillStyle = floor;
    c.fillRect(0, 470, 1024, 106);
  });

/** Il quadrante: smalto crema, il verde da raggiungere e, se c'è, il rosso. */
const face = (rules: Rules) =>
  painted(512, 512, (c) => {
    const turn = (value: number) => -Math.PI / 2 - DIAL.sweep + (value / DIAL.most) * DIAL.sweep * 2;
    c.translate(256, 256);
    const enamel = c.createRadialGradient(-60, -80, 20, 0, 0, 256);
    enamel.addColorStop(0, '#fbf2dc');
    enamel.addColorStop(1, '#e0cfa8');
    c.fillStyle = enamel;
    c.beginPath();
    c.arc(0, 0, 256, 0, Math.PI * 2);
    c.fill();
    const band = (from: number, to: number, color: string) => {
      c.strokeStyle = color;
      c.lineWidth = 40;
      c.beginPath();
      c.arc(0, 0, 196, turn(from), turn(to));
      c.stroke();
    };
    band(rules.goal, rules.red ?? DIAL.most, '#5f9e1c');
    if (rules.red !== null) band(rules.red, DIAL.most, '#c8372b');
    c.strokeStyle = '#2b2118';
    for (let i = 0; i <= 20; i++) {
      const a = turn((i / 20) * DIAL.most);
      const long = i % 5 === 0;
      c.lineWidth = long ? 9 : 4;
      c.beginPath();
      c.moveTo(Math.cos(a) * 216, Math.sin(a) * 216);
      c.lineTo(Math.cos(a) * (long ? 166 : 188), Math.sin(a) * (long ? 166 : 188));
      c.stroke();
    }
  });

/** Una razza a esse, larga al mozzo e stretta al cerchio. */
function spoke(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0.1, -0.075);
  shape.bezierCurveTo(0.34, -0.15, 0.48, 0.03, 0.74, -0.04);
  shape.lineTo(0.74, 0.04);
  shape.bezierCurveTo(0.5, 0.1, 0.34, -0.04, 0.1, 0.075);
  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.045,
    bevelEnabled: true,
    bevelSize: 0.014,
    bevelThickness: 0.016,
    bevelSegments: 3,
    curveSegments: 14,
  });
}

/** Lo spicchio di ghisa che fa da contrappeso. */
function crescent(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, 0.71, -Math.PI / 2 - 0.52, -Math.PI / 2 + 0.52, false);
  shape.absarc(0, 0, 0.46, -Math.PI / 2 + 0.42, -Math.PI / 2 - 0.42, true);
  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.13,
    bevelEnabled: true,
    bevelSize: 0.018,
    bevelThickness: 0.018,
    bevelSegments: 3,
    curveSegments: 24,
  });
}

export function createWheelScene(context: Pick<ShellContext, 'environment' | 'quality'>, rules: Rules) {
  const stage = createStage(context);
  const { scene, camera, mesh, standard, keep } = stage;
  scene.background = keep(backdrop());
  scene.environmentIntensity = 1.15;
  camera.position.set(0.7, 1.85, 5.35);
  camera.lookAt(0.02, 1.08, 0);
  keepWidth(scene, camera, 1.5);
  // Una lampada calda davanti, in alto: smalto e metallo prendono la loro luce.
  const key = new THREE.PointLight('#ffe2b8', 16, 9, 1.8);
  key.position.set(-1.5, 2.9, 2.6);
  scene.add(key);

  const green = standard('#2f6a50', 0.3, 0.15);
  const iron = standard('#45413b', 0.5, 0.45);
  const steel = standard('#cfd2d6', 0.32, 0.7);
  const brass = standard('#e0b05a', 0.32, 0.65);
  const rust = standard('#a4512f', 0.5, 0.15);
  const timber = standard('#93683f', 0.62);
  const rubber = standard('#1c1a18', 0.85);

  const block = (size: Point, material: THREE.Material, at: Point, parent: THREE.Object3D = scene) =>
    mesh(new RoundedBoxGeometry(...size, 2, Math.min(...size) * 0.2), material, at, parent);
  /** Un cilindro con l'asse verso chi guarda. */
  const disc = (
    radius: number,
    depth: number,
    material: THREE.Material,
    at: Point,
    parent: THREE.Object3D = scene,
    sides = 40,
  ) => {
    const node = mesh(new THREE.CylinderGeometry(radius, radius, depth, sides), material, at, parent);
    node.rotation.x = Math.PI / 2;
    return node;
  };
  const bolt = (x: number, y: number, z: number, parent: THREE.Object3D = scene, size = 0.022) =>
    disc(size, 0.03, steel, [x, y, z], parent, 6);

  // Il basamento: due travi e il cavalletto di ghisa dietro la ruota.
  for (const z of [-0.34, 0.16]) block([2.1, 0.13, 0.17], timber, [0.1, 0.065, z]);
  for (const side of [-1, 1]) {
    const leg = block([0.11, 1.34, 0.1], iron, [CENTER.x + side * 0.27, 0.68, -0.3]);
    leg.rotation.z = side * 0.34;
    const foot = block([0.3, 0.07, 0.2], iron, [CENTER.x + side * 0.5, 0.15, -0.3]);
    bolt(-0.09, 0.02, 0.1, foot);
    bolt(0.09, 0.02, 0.1, foot);
  }
  block([0.62, 0.07, 0.08], iron, [CENTER.x, 0.62, -0.3]);
  disc(0.15, 0.16, iron, [CENTER.x, CENTER.y, -0.3]);

  // La ruota.
  const wheel = new THREE.Group();
  wheel.position.set(CENTER.x, CENTER.y, 0);
  scene.add(wheel);
  const r = RADIUS;
  const profile = [
    [r - 0.13, -0.075],
    [r - 0.02, -0.1],
    [r, -0.085],
    [r, 0.085],
    [r - 0.02, 0.1],
    [r - 0.13, 0.075],
    [r - 0.15, 0.05],
    [r - 0.15, -0.05],
    [r - 0.13, -0.075],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  mesh(new THREE.LatheGeometry(profile, 96), green, [0, 0, 0], wheel).rotation.x = Math.PI / 2;
  // La fascia dove corre la cinghia è nuda e lucida, e sul fianco c'è un filo d'ottone.
  const band = mesh(
    new THREE.CylinderGeometry(r + 0.004, r + 0.004, 0.13, 96, 1, true),
    steel,
    [0, 0, 0],
    wheel,
  );
  band.rotation.x = Math.PI / 2;
  mesh(new THREE.TorusGeometry(r - 0.07, 0.007, 8, 96), brass, [0, 0, 0.091], wheel);
  const blade = keep(spoke());
  for (let i = 0; i < 6; i++) {
    const arm = mesh(blade, green, [0, 0, -0.022], wheel);
    arm.rotation.z = (i * Math.PI) / 3 + 0.3;
  }
  disc(0.17, 0.17, green, [0, 0, 0], wheel);
  disc(0.12, 0.2, steel, [0, 0, 0], wheel);
  for (let i = 0; i < 6; i++)
    bolt(Math.cos((i * Math.PI) / 3) * 0.145, Math.sin((i * Math.PI) / 3) * 0.145, 0.092, wheel, 0.016);
  const weight = mesh(crescent(), rust, [0, 0, -0.065], wheel);
  for (const a of [-0.3, 0.3]) bolt(Math.sin(a) * 0.585, -Math.cos(a) * 0.585, 0.155, weight, 0.036);

  // La manovella sta a un quarto di giro dal peso.
  const arm = block([CRANK + 0.14, 0.09, 0.05], steel, [CRANK / 2, 0, 0.15], wheel);
  arm.castShadow = true;
  disc(0.055, 0.1, brass, [0, 0, 0.17], wheel);
  disc(0.034, 0.16, steel, [CRANK, 0, 0.21], wheel);

  // La biella e il pedale.
  const rod = new THREE.Group();
  scene.add(rod);
  block([0.05, ROD - 0.1, 0.035], steel, [0, -ROD / 2, 0], rod);
  for (const y of [0, -ROD]) {
    disc(0.062, 0.05, brass, [0, y, 0], rod, 28);
    bolt(0, y, 0.035, rod, 0.024);
  }
  const pedal = new THREE.Group();
  pedal.position.set(PEDAL.x, PEDAL.y, FRONT);
  scene.add(pedal);
  const lit = standard('#3a3f2c', 0.45, 0.4);
  lit.emissive.set('#b8ff3a');
  block([PEDAL.long + 0.05, 0.05, 0.07], iron, [PEDAL.long / 2, 0, 0], pedal);
  const tread = new THREE.Group();
  tread.position.set(PEDAL.long * 0.7, 0.045, 0.16);
  pedal.add(tread);
  block([0.62, 0.05, 0.42], timber, [0, 0, 0], tread);
  for (const z of [-0.13, 0, 0.13]) block([0.54, 0.014, 0.06], rubber, [0, 0.029, z], tread);
  // Il bordo si accende quando è il momento di premere.
  block([0.67, 0.036, 0.036], lit, [0, 0, 0.228], tread);
  for (const x of [-0.325, 0.325]) block([0.036, 0.036, 0.45], lit, [x, 0, 0], tread);
  const hinge = disc(0.05, 0.2, brass, [PEDAL.x, PEDAL.y, FRONT]);
  hinge.castShadow = true;
  block([0.2, 0.1, 0.24], iron, [PEDAL.x, 0.05, FRONT]);

  // Il quadrante sulla sua colonna.
  block([0.07, 1.36, 0.07], iron, [DIAL.x, 0.68, -0.05]);
  disc(0.13, 0.05, iron, [DIAL.x, 0.03, -0.05]).rotation.x = 0;
  disc(DIAL.radius + 0.045, 0.1, brass, [DIAL.x, DIAL.y, 0], scene, 56);
  const dial = mesh(
    new THREE.CircleGeometry(DIAL.radius, 56),
    new THREE.MeshStandardMaterial({ map: keep(face(rules)), roughness: 0.5 }),
    [DIAL.x, DIAL.y, 0.053],
  );
  dial.castShadow = false;
  const hand = new THREE.Group();
  hand.position.set(DIAL.x, DIAL.y, 0.075);
  scene.add(hand);
  block([0.022, 0.25, 0.012], rubber, [0, 0.095, 0], hand);
  disc(0.032, 0.02, brass, [0, 0, 0], hand, 24);
  // La spia verde: accesa mentre la lancetta è dove deve stare.
  const good = standard('#33401c', 0.35);
  good.emissive.set('#b8ff3a');
  good.emissiveIntensity = 0;
  mesh(new THREE.SphereGeometry(0.045, 20, 14), good, [DIAL.x, DIAL.y - 0.46, 0.02]);

  // La dinamo, la cinghia e la lampada.
  block([0.5, 0.1, 0.34], timber, [DYNAMO.x, 0.05, 0]);
  disc(0.2, 0.34, iron, [DYNAMO.x, DYNAMO.y, -0.04]);
  for (const z of [-0.22, 0.12]) disc(0.215, 0.05, brass, [DYNAMO.x, DYNAMO.y, z]);
  for (const side of [-1, 1]) block([0.09, 0.2, 0.24], iron, [DYNAMO.x + side * 0.12, 0.18, -0.04]);
  const pulley = new THREE.Group();
  pulley.position.set(DYNAMO.x, DYNAMO.y, 0.2);
  scene.add(pulley);
  disc(0.1, 0.07, steel, [0, 0, 0], pulley, 32);
  block([0.15, 0.026, 0.014], rubber, [0, 0, 0.038], pulley);
  const belt = rules.tugs > 0;
  const straps: THREE.Mesh[] = [];
  if (belt) {
    // La cinghia esce dal cerchio e stringe la puleggia: due tratti tangenti.
    const dx = DYNAMO.x - CENTER.x;
    const dy = DYNAMO.y - CENTER.y;
    const long = Math.hypot(dx, dy);
    const lean = Math.atan2(dy, dx);
    for (const side of [-1, 1]) {
      const open = Math.acos((RADIUS + 0.012 - 0.11) / long);
      const a = lean + side * open;
      const from = [
        CENTER.x + Math.cos(a) * (RADIUS + 0.012),
        CENTER.y + Math.sin(a) * (RADIUS + 0.012),
      ] as const;
      const to = [DYNAMO.x + Math.cos(a) * 0.11, DYNAMO.y + Math.sin(a) * 0.11] as const;
      const strap = block([Math.hypot(to[0] - from[0], to[1] - from[1]), 0.024, 0.08], rubber, [
        (from[0] + to[0]) / 2,
        (from[1] + to[1]) / 2,
        0.02,
      ]);
      strap.rotation.z = Math.atan2(to[1] - from[1], to[0] - from[0]);
      straps.push(strap);
    }
    pulley.position.z = 0.02 + 0.18;
  }
  block([0.045, 1.1, 0.045], iron, [DYNAMO.x + 0.16, 1.1, -0.16]);
  const glass = standard('#ffdf9c', 0.2);
  glass.transparent = true;
  glass.opacity = 0.9;
  glass.emissive.set('#ffb04a');
  glass.emissiveIntensity = 0;
  const bulb = mesh(new THREE.SphereGeometry(0.11, 28, 20), glass, [DYNAMO.x + 0.16, 1.82, -0.16]);
  bulb.scale.y = 1.15;
  bulb.castShadow = false;
  mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.11, 24), brass, [DYNAMO.x + 0.16, 1.67, -0.16]);
  const lamp = new THREE.PointLight('#ffb45c', 0, 4, 1.8);
  lamp.position.set(DYNAMO.x + 0.05, 1.82, 0.25);
  scene.add(lamp);

  const pin = new THREE.Vector2();
  return {
    scene,
    camera,
    /** Dove sta la ruota: pedale e biella la seguono. */
    pose(angle: number): void {
      wheel.rotation.z = angle;
      pin.set(CENTER.x + Math.cos(angle) * CRANK, CENTER.y + Math.sin(angle) * CRANK);
      // Il capo del pedale sta sul suo cerchio e a una biella dalla manovella.
      const dx = pin.x - PEDAL.x;
      const dy = pin.y - PEDAL.y;
      const far = Math.hypot(dx, dy);
      const open = Math.acos(
        THREE.MathUtils.clamp((PEDAL.long ** 2 + far ** 2 - ROD ** 2) / (2 * PEDAL.long * far), -1, 1),
      );
      const tilt = Math.atan2(dy, dx) - open;
      pedal.rotation.z = tilt;
      const endX = PEDAL.x + Math.cos(tilt) * PEDAL.long;
      const endY = PEDAL.y + Math.sin(tilt) * PEDAL.long;
      rod.position.set(pin.x, pin.y, FRONT - 0.03);
      rod.rotation.z = Math.atan2(endY - pin.y, endX - pin.x) + Math.PI / 2;
    },
    /** Il pedale: acceso quando scende, schiacciato quando si preme. */
    foot(now: boolean, pressed: boolean): void {
      lit.emissiveIntensity = now ? (pressed ? 2.2 : 1.1) : pressed ? 0 : 0.06;
      lit.emissive.set(pressed && !now ? '#ff4638' : '#b8ff3a');
      if (pressed && !now) lit.emissiveIntensity = 1.4;
      tread.position.y = pressed ? 0.02 : 0.045;
    },
    /** La lancetta, e la spia se è nel verde. */
    dial(value: number, inside: boolean): void {
      const at = Math.min(DIAL.most, value) / DIAL.most;
      hand.rotation.z = DIAL.sweep - at * DIAL.sweep * 2;
      good.emissiveIntensity = inside ? 2 : 0;
    },
    /** La dinamo gira con la ruota e la lampada si accende: `glow` da 0 a 1. */
    light(turned: number, glow: number): void {
      pulley.rotation.z = (turned * RADIUS) / 0.1;
      glass.emissiveIntensity = glow * 2.6;
      lamp.intensity = glow * 7;
    },
    /** La cinghia sobbalza. */
    shake(amount: number): void {
      straps.forEach((strap, i) => (strap.position.z = 0.02 + (i ? -1 : 1) * amount * 0.03));
    },
    spot(what: 'pedal' | 'dial', into: THREE.Vector3): THREE.Vector3 {
      if (what === 'dial') return into.set(DIAL.x, DIAL.y, 0.1);
      return tread.getWorldPosition(into);
    },
    belt,
    dispose: stage.dispose,
  };
}
