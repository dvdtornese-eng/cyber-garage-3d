// Gli oggetti del banco delle onde, costruiti nel codice: binario a tre tacche, le due radio con antenna,
// manopole, interruttore e lucina, e lo strumento con lo schermo. I modelli veri li sostituiranno.

import * as THREE from 'three';
import { contactShadow, createKit, softDisc, type Detail } from '../../explorer/kit';
import { createLabel } from '../label';
import { KNOB_VALUES, NOTCHES, notchX, ORIGIN_X, SQUARE, SQUARES, type Knob } from './logic';
import { ROWS } from './screen';

/** Piano su cui scorrono le radio, e misure delle scatole. */
export const DECK = 0.16;
export const BOX = { width: 1, height: 0.34, depth: 1.02 };
const TOP = BOX.height;
export const ANTENNA = 0.72;
const STEEL = 0xbfc5cb;
const DARK = 0x201e1b;
const WOOD = 0x77523c;
/** Angolo fra due numeri di una manopola. */
const STEP = Math.PI / 3;

export interface KnobPart {
  node: THREE.Group;
  /** Gira l'indice sul numero. */
  set(value: number): void;
}

/** Pannello stampato: si disegna una volta sola e prende la luce come il resto. */
function plate(
  width: number,
  depth: number,
  paint: (pen: CanvasRenderingContext2D, px: (x: number) => number, pz: (z: number) => number) => void,
): THREE.Mesh {
  const scale = 512 / Math.max(width, depth);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(depth * scale);
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = '#e8dfca';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.strokeStyle = '#6b6152';
  pen.lineWidth = 4;
  pen.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);
  pen.fillStyle = '#241a10';
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  paint(
    pen,
    (x) => (x + width / 2) * scale,
    (z) => (z + depth / 2) * scale,
  );
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map, roughness: 0.55 }),
  );
  mesh.receiveShadow = true;
  return mesh;
}

/** I numeri attorno a una manopola e il suo nome sotto. */
function dial(
  pen: CanvasRenderingContext2D,
  x: number,
  z: number,
  name: string,
  values: readonly number[],
): void {
  pen.font = '800 56px system-ui, sans-serif';
  values.forEach((value, i) => {
    const a = (i - 1) * STEP;
    pen.fillText(String(value), x + Math.sin(a) * 104, z - Math.cos(a) * 104);
  });
  let size = 34;
  do pen.font = `700 ${size}px system-ui, sans-serif`;
  while (pen.measureText(name).width > 220 && (size -= 2) > 18);
  pen.fillText(name, x, z + 88);
}

function knob(detail: Detail, which: Knob, x: number, z: number): KnobPart {
  const node = new THREE.Group();
  node.position.set(x, TOP, z);
  const kit = createKit(1, detail);
  kit.cylinder(0.115, 0.03, STEEL, [0, 0.015, 0], 'brushed', 32);
  kit.cylinder(0.095, 0.11, DARK, [0, 0.08, 0], 'gloss', 32);
  // La zigrinatura, per la presa.
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    kit.box([0.014, 0.085, 0.014], DARK, [Math.cos(a) * 0.095, 0.075, Math.sin(a) * 0.095], 'rubber', 0);
  }
  kit.box([0.028, 0.012, 0.1], 0xfa9f0b, [0, 0.14, -0.05], 'gloss', 0);
  node.add(kit.build(`manopola-${which}`));
  node.userData.pick = { knob: which };
  const values = KNOB_VALUES[which];
  return {
    node,
    set(value) {
      node.rotation.y = -(values.indexOf(value) - 1) * STEP;
    },
  };
}

/** Antenna telescopica con il suo collare. */
function antenna(detail: Detail, x: number, z: number): THREE.Group {
  const kit = createKit(1, detail);
  kit.cylinder(0.075, 0.07, DARK, [x, TOP + 0.035, z], 'rubber', 20);
  const parts = [
    [0.028, 0.28],
    [0.02, 0.24],
    [0.013, 0.2],
  ] as const;
  let y = TOP + 0.06;
  for (const [radius, height] of parts) {
    kit.cylinder(radius, height, STEEL, [x, y + height / 2, z], 'metal', 12);
    kit.cylinder(radius + 0.006, 0.025, STEEL, [x, y + height, z], 'brushed', 12);
    y += height;
  }
  kit.add(new THREE.SphereGeometry(0.035, 14, 10), 0xc2620c, [x, y + 0.03, z], 'gloss');
  return kit.build('antenna');
}

/** La scatola di una radio: guscio smussato, piedini, viti e targhetta davanti. */
function shell(detail: Detail, color: number, name: string): THREE.Group {
  const group = new THREE.Group();
  const kit = createKit(1, detail);
  const { width, height, depth } = BOX;
  kit.box([width, height - 0.04, depth], color, [0, height / 2 + 0.01, 0], 'gloss', 0.07);
  kit.box([width + 0.015, 0.018, depth + 0.015], DARK, [0, height * 0.5, 0], 'rubber', 0.008);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      kit.box([0.14, 0.04, 0.14], DARK, [sx * 0.36, 0.02, sz * 0.37], 'rubber', 0.012);
      kit.cylinder(0.026, 0.014, STEEL, [sx * 0.44, TOP, sz * 0.45], 'metal', 12);
    }
  group.add(kit.build('guscio'));
  const label = createLabel(0.76, 0.14);
  label.write(name);
  label.mesh.position.set(0, height * 0.28, depth / 2 + 0.012);
  group.add(label.mesh, contactShadow(width + 0.25, depth + 0.2, 0.004, 0.6));
  return group;
}

export interface Transmitter {
  group: THREE.Group;
  freq: KnobPart;
  amp: KnobPart;
  lever: THREE.Object3D;
  /** La spia accanto all'interruttore. */
  pilot(on: boolean): void;
}

export function createTransmitter(
  detail: Detail,
  words: { name: string; freq: string; amp: string; power: string },
): Transmitter {
  const group = shell(detail, 0x2f5a41, words.name);
  const top = plate(0.9, 0.9, (pen, px, pz) => {
    dial(pen, px(-0.23), pz(0), words.freq, KNOB_VALUES.freq);
    dial(pen, px(0.23), pz(0), words.amp, KNOB_VALUES.amp);
    pen.font = '700 34px system-ui, sans-serif';
    pen.fillText(words.power, px(-0.17), pz(0.33));
  });
  top.position.y = TOP + 0.002;
  const freq = knob(detail, 'freq', -0.23, 0);
  const amp = knob(detail, 'amp', 0.23, 0);

  const switchGroup = new THREE.Group();
  switchGroup.position.set(0.16, TOP, 0.33);
  const base = createKit(1, detail);
  base.box([0.2, 0.035, 0.17], STEEL, [0, 0.018, 0], 'brushed', 0.012);
  base.cylinder(0.045, 0.04, STEEL, [0, 0.05, 0], 'metal', 16);
  const lever = new THREE.Group();
  lever.position.y = 0.055;
  const stick = createKit(1, detail);
  stick.cylinder(0.024, 0.16, STEEL, [0, 0.08, 0], 'metal', 12);
  stick.add(new THREE.SphereGeometry(0.042, 16, 12), 0xfa9f0b, [0, 0.17, 0], 'gloss');
  lever.add(stick.build('leva'));
  switchGroup.add(base.build('interruttore'), lever);
  switchGroup.userData.pick = { part: 'switch' };

  const light = new THREE.MeshStandardMaterial({ color: 0x3a1a16, roughness: 0.2 });
  const pilot = new THREE.Mesh(new THREE.SphereGeometry(0.035, 14, 10), light);
  pilot.position.set(0.37, TOP + 0.015, 0.33);

  group.add(top, antenna(detail, 0, -0.34), freq.node, amp.node, switchGroup, pilot);
  return {
    group,
    freq,
    amp,
    lever,
    pilot(on) {
      light.color.set(on ? 0xff5a3c : 0x3a1a16);
      light.emissive.set(on ? 0xd8322a : 0x000000);
    },
  };
}

export interface Receiver {
  group: THREE.Group;
  tune: KnobPart;
  lamp(on: boolean): void;
}

export function createReceiver(detail: Detail, words: { name: string; tune: string }): Receiver {
  const group = shell(detail, 0xa5533a, words.name);
  const top = plate(0.9, 0.9, (pen, px, pz) => {
    dial(pen, px(0), pz(0.17), words.tune, KNOB_VALUES.tune);
  });
  top.position.y = TOP + 0.002;
  const tune = knob(detail, 'tune', 0, 0.17);

  // La lucina: ghiera di metallo, vetro a cupola e un alone quando è accesa.
  const at: [number, number, number] = [0.22, TOP, -0.24];
  const bezel = createKit(1, detail);
  bezel.cylinder(0.17, 0.06, STEEL, [at[0], TOP + 0.03, at[2]], 'brushed', 32);
  const glass = new THREE.MeshStandardMaterial({ color: 0x6d5a38, roughness: 0.12 });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.135, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2), glass);
  dome.scale.y = 1.25;
  dome.position.set(at[0], TOP + 0.05, at[2]);
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: softDisc(0xffc45a, 1),
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  halo.scale.setScalar(0.55);
  halo.material.opacity = 0.4;
  halo.position.set(at[0], TOP + 0.18, at[2]);
  halo.raycast = () => {};
  // La luce resta nella scena e cambia solo forza: così gli shader non si ricompilano.
  const glow = new THREE.PointLight(0xffb347, 0, 1.4);
  glow.position.set(at[0], TOP + 0.35, at[2]);
  group.add(top, bezel.build('ghiera'), dome, halo, glow, antenna(detail, -0.25, -0.3), tune.node);
  group.userData.pick = { part: 'receiver' };
  return {
    group,
    tune,
    lamp(on) {
      glass.color.set(on ? 0xffd27a : 0x6d5a38);
      glass.emissive.set(on ? 0xffa51f : 0x000000);
      glass.emissiveIntensity = 0.8;
      halo.visible = on;
      glow.intensity = on ? 0.22 : 0;
    },
  };
}

/** Il binario: base di legno, due guide di metallo, tre tacche con la targhetta. */
export function createRail(detail: Detail): { group: THREE.Group; notches: THREE.Object3D[] } {
  const group = new THREE.Group();
  const from = ORIGIN_X - 0.7;
  const to = notchX(3) + 0.75;
  const length = to - from;
  const middle = (from + to) / 2;
  const kit = createKit(1, detail);
  kit.box([length, 0.09, 0.86], WOOD, [middle, 0.045, 0], 'matte', 0.025);
  for (const side of [-1, 1]) {
    kit.box([length - 0.1, 0.035, 0.09], STEEL, [middle, 0.108, side * 0.3], 'brushed', 0.012);
  }
  for (const end of [from + 0.05, to - 0.05]) kit.box([0.1, 0.2, 0.9], DARK, [end, 0.1, 0], 'rubber', 0.03);
  const rail = kit.build('binario');
  group.add(rail, contactShadow(length + 0.4, 1.25, 0.003, 0.6));
  group.children.at(-1)!.position.x = middle;

  const notches = NOTCHES.map((n) => {
    const notch = new THREE.Group();
    notch.position.x = notchX(n);
    const stop = createKit(1, detail);
    stop.box([0.05, 0.025, 0.86], 0xfa9f0b, [0, 0.1, 0], 'gloss', 0.008);
    stop.box([0.34, 0.07, 0.26], DARK, [0, 0.035, 0.6], 'matte', 0.018);
    notch.add(stop.build(`tacca-${n}`));
    const label = createLabel(0.3, 0.22);
    label.write(String(n));
    label.mesh.rotation.x = -Math.PI / 2;
    label.mesh.position.set(0, 0.072, 0.6);
    notch.add(label.mesh);
    notch.userData.pick = { notch: n };
    group.add(notch);
    return notch;
  });
  return { group, notches };
}

export const SCREEN = { y: 1.55, z: -1.35, tilt: -0.4 };

/** La cassa dello strumento con lo schermo dentro, su due zampe. */
export function createMonitor(detail: Detail, screen: THREE.Mesh, title: string): THREE.Group {
  const group = new THREE.Group();
  const width = SQUARES * SQUARE;
  const height = ROWS * SQUARE;
  const head = new THREE.Group();
  head.position.set(0, SCREEN.y, SCREEN.z);
  head.rotation.x = SCREEN.tilt;
  const kit = createKit(1, detail);
  kit.box([width + 0.34, height + 0.5, 0.22], 0x3d362c, [0, -0.08, -0.13], 'gloss', 0.08);
  for (const side of [-1, 1]) {
    kit.box([width + 0.1, 0.06, 0.07], DARK, [0, side * (height / 2 + 0.03), 0], 'rubber', 0.015);
    kit.box([0.06, height, 0.07], DARK, [side * (width / 2 + 0.03), 0, 0], 'rubber', 0.015);
    for (const up of [-1.2, 1])
      kit.add(
        new THREE.CylinderGeometry(0.032, 0.032, 0.02, 14).rotateX(Math.PI / 2),
        STEEL,
        [side * (width / 2 + 0.11), up * (height / 2 + 0.06), -0.01],
        'metal',
      );
  }
  head.add(kit.build('cassa'), screen);
  screen.position.z = -0.005;
  const label = createLabel(1.1, 0.17);
  label.write(title);
  label.mesh.position.set(0, -height / 2 - 0.19, -0.01);
  head.add(label.mesh);

  const legs = createKit(1, detail);
  for (const side of [-1, 1]) {
    const x = side * (width / 2 - 0.35);
    legs.box([0.12, SCREEN.y - 0.9, 0.1], STEEL, [x, (SCREEN.y - 0.9) / 2, SCREEN.z - 0.28], 'brushed');
    legs.box([0.46, 0.07, 0.6], DARK, [x, 0.035, SCREEN.z - 0.2], 'rubber', 0.025);
  }
  group.add(head, legs.build('zampe'));
  group.traverse((node) => (node.raycast = () => {}));
  return group;
}
