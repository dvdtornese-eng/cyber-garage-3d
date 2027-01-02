// Gli oggetti del banco «Server», costruiti nel codice in attesa dei modelli: il server con il suo pulsante,
// i due interruttori e le ventole, un computer, un telefono e un orologio.

import * as THREE from 'three';
import { contactShadow, createKit, softDisc, type Detail } from '../../explorer/kit';
import type { ServerService } from '../../simulation/server-desk';
import { createLabel } from '../label';

const CASE = 0x3d362c;
const PLATE = 0xa9a398;
const DARK = 0x1c1a17;
const ALU = 0xc4c8cc;
const WOOD = 0x77523c;
const KEY = 0xe2dacb;
export const ORANGE = 0xfa9f0b;
export const LIME = 0x8fdc14;
export const AMBER = 0xffc233;

/** Una spia con la sua ghiera: `set(null)` la spegne. */
export interface Lamp {
  node: THREE.Group;
  set(color: number | null): void;
}

export function createLamp(radius: number): Lamp {
  const node = new THREE.Group();
  const glass = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x4a4238, toneMapped: false }),
  );
  const bezel = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 1.2, radius * 0.3, 8, 24),
    new THREE.MeshStandardMaterial({ color: ALU, metalness: 0.7, roughness: 0.35 }),
  );
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: softDisc(0xffffff, 0.8), transparent: true, depthWrite: false }),
  );
  halo.scale.setScalar(radius * 7);
  halo.position.z = radius;
  halo.visible = false;
  halo.raycast = () => {};
  node.add(glass, bezel, halo);
  return {
    node,
    set(color) {
      glass.material.color.setHex(color ?? 0x4a4238);
      halo.visible = color !== null;
      if (color !== null) halo.material.color.setHex(color);
    },
  };
}

function screw(kit: ReturnType<typeof createKit>, x: number, y: number, z: number): void {
  kit.add(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 12).rotateX(Math.PI / 2), ALU, [x, y, z], 'metal');
  kit.box([0.04, 0.008, 0.008], DARK, [x, y, z + 0.012], 'matte', 0);
}

export interface Server {
  group: THREE.Group;
  power: THREE.Object3D;
  switches: Record<ServerService, THREE.Object3D>;
  levers: Record<ServerService, THREE.Object3D>;
  leds: Record<ServerService, Lamp>;
  lamp: Lamp;
  fans: THREE.Object3D[];
}

export const SERVER = { width: 2.2, height: 1.15, depth: 1.05 };

export function buildServer(detail: Detail, names: { title: string; pages: string; time: string }): Server {
  const { width: w, height: h, depth: d } = SERVER;
  const group = new THREE.Group();
  const front = d / 2;
  const kit = createKit(1, detail);
  kit.box([w, h, d], CASE, [0, h / 2 + 0.07, 0], 'gloss', 0.07);
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      kit.cylinder(0.1, 0.08, DARK, [x * (w / 2 - 0.18), 0.04, z * (d / 2 - 0.18)], 'rubber', 16);
  // Frontale in alluminio, con le viti agli angoli.
  kit.box([w - 0.14, h - 0.14, 0.05], PLATE, [0, h / 2 + 0.07, front], 'brushed', 0.015);
  for (const x of [-1, 1])
    for (const y of [-1, 1]) screw(kit, x * (w / 2 - 0.14), h / 2 + 0.07 + y * (h / 2 - 0.14), front + 0.03);
  // Feritoie sui fianchi e prese dove entrano i fili.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++)
      kit.box([0.02, 0.05, d * 0.6], DARK, [side * (w / 2 + 0.002), 0.55 + i * 0.1, 0], 'matte', 0);
    kit.box([0.06, 0.16, 0.22], DARK, [side * (w / 2 + 0.02), 0.26, 0.12], 'rubber', 0.02);
  }
  // Lo sportello scuro degli interruttori.
  kit.box([1.12, 0.74, 0.03], DARK, [0.4, 0.62, front + 0.03], 'matte', 0.02);
  // Sopra, i due alloggiamenti delle ventole.
  for (const x of [-0.52, 0.52]) {
    kit.add(new THREE.CircleGeometry(0.36, 32).rotateX(-Math.PI / 2), DARK, [x, h + 0.071, 0], 'matte');
    kit.add(new THREE.TorusGeometry(0.38, 0.035, 8, 40).rotateX(Math.PI / 2), ALU, [x, h + 0.08, 0], 'metal');
  }
  group.add(kit.build('server'));

  const fans = [-0.52, 0.52].map((x) => {
    const blades = createKit(1, detail);
    for (let i = 0; i < 7; i++) {
      const angle = (i / 7) * Math.PI * 2;
      blades.add(
        new THREE.BoxGeometry(0.25, 0.012, 0.11).rotateX(0.35).translate(0.18, 0, 0).rotateY(angle),
        0x8b857b,
      );
    }
    blades.cylinder(0.09, 0.04, ALU, [0, 0.01, 0], 'brushed', 20);
    const fan = blades.build('ventola');
    fan.position.set(x, h + 0.095, 0);
    const guard = createKit(1, detail);
    for (const turn of [0, Math.PI / 2])
      guard.add(new THREE.BoxGeometry(0.74, 0.015, 0.018).rotateY(turn), ALU, [x, h + 0.135, 0], 'metal');
    group.add(fan, guard.build('griglia'));
    return fan;
  });

  // Il pulsante: ghiera di metallo e cappuccio arancione col segno dell'accensione.
  const button = createKit(1, detail);
  button.add(new THREE.TorusGeometry(0.2, 0.035, 10, 32), ALU, [0, 0, 0.01], 'metal');
  button.add(
    new THREE.CylinderGeometry(0.17, 0.17, 0.08, 28).rotateX(Math.PI / 2),
    ORANGE,
    [0, 0, 0.03],
    'gloss',
  );
  button.add(
    new THREE.TorusGeometry(0.07, 0.014, 8, 24, Math.PI * 1.6).rotateZ(Math.PI * 0.7),
    DARK,
    [0, 0, 0.075],
  );
  button.box([0.026, 0.09, 0.012], DARK, [0, 0.06, 0.075], 'matte', 0);
  const power = button.build('pulsante');
  power.position.set(-0.62, 0.55, front + 0.02);
  const lamp = createLamp(0.065);
  lamp.node.position.set(-0.62, 0.92, front + 0.03);
  group.add(power, lamp.node);

  const switches = {} as Record<ServerService, THREE.Object3D>;
  const levers = {} as Record<ServerService, THREE.Object3D>;
  const leds = {} as Record<ServerService, Lamp>;
  for (const [service, x] of [
    ['pages', 0.13],
    ['time', 0.67],
  ] as const) {
    const base = createKit(1, detail);
    base.box([0.2, 0.28, 0.04], ALU, [0, 0, 0], 'brushed', 0.01);
    base.box([0.08, 0.17, 0.02], DARK, [0, 0, 0.02], 'matte', 0);
    const node = base.build(`interruttore-${service}`);
    const stick = createKit(1, detail);
    stick.add(
      new THREE.CylinderGeometry(0.03, 0.04, 0.17, 12).rotateX(Math.PI / 2),
      ALU,
      [0, 0, 0.085],
      'metal',
    );
    stick.add(new THREE.SphereGeometry(0.058, 16, 12), ORANGE, [0, 0, 0.18], 'gloss');
    const lever = stick.build('leva');
    node.add(lever);
    node.position.set(x, 0.62, front + 0.06);
    const led = createLamp(0.035);
    led.node.position.set(x, 0.89, front + 0.06);
    const plate = createLabel(0.5, 0.18);
    plate.write(names[service]);
    plate.mesh.position.set(x, 0.34, front + 0.05);
    group.add(node, led.node, plate.mesh);
    switches[service] = node;
    levers[service] = lever;
    leds[service] = led;
  }
  const title = createLabel(0.62, 0.15);
  title.write(names.title);
  title.mesh.position.set(-0.62, 0.22, front + 0.03);
  group.add(title.mesh, contactShadow(w * 1.25, d * 1.35));
  return { group, power, switches, levers, leds, lamp, fans };
}

export type ScreenView = 'off' | 'wait' | 'page' | 'time';

export interface Screen {
  mesh: THREE.Mesh;
  show(view: ScreenView): void;
}

function createScreen(width: number, height: number, words: { page: string; time: string }): Screen {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = Math.round((384 * height) / width);
  const pen = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }),
  );
  const { width: w, height: h } = canvas;
  let shown = '';
  function draw(view: ScreenView): void {
    pen.fillStyle = view === 'page' ? '#f3e7c9' : view === 'off' ? '#17140f' : '#2b251d';
    pen.fillRect(0, 0, w, h);
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    if (view === 'off') {
      // Un riflesso appena: lo schermo è spento, non è un buco.
      pen.fillStyle = 'rgba(255, 240, 215, 0.06)';
      pen.beginPath();
      pen.moveTo(w * 0.1, h);
      pen.lineTo(w * 0.55, 0);
      pen.lineTo(w * 0.72, 0);
      pen.lineTo(w * 0.27, h);
      pen.fill();
    } else if (view === 'wait') {
      pen.fillStyle = '#c9bfa8';
      for (let i = -1; i <= 1; i++) {
        pen.beginPath();
        pen.arc(w / 2 + i * w * 0.14, h / 2, w * 0.035, 0, Math.PI * 2);
        pen.fill();
      }
    } else if (view === 'time') {
      pen.fillStyle = '#b8f06a';
      pen.font = `700 ${Math.round(w * 0.3)}px system-ui, sans-serif`;
      pen.fillText(words.time, w / 2, h / 2);
    } else {
      pen.fillStyle = '#fa9f0b';
      pen.fillRect(0, 0, w, h * 0.22);
      pen.fillStyle = '#241a10';
      pen.font = `700 ${Math.round(Math.min(h * 0.12, w * 0.1))}px system-ui, sans-serif`;
      pen.fillText(words.page, w / 2, h * 0.115, w * 0.92);
      pen.fillStyle = '#2f5a41';
      pen.fillRect(w * 0.08, h * 0.3, w * 0.84, h * 0.3);
      pen.fillStyle = '#6b5f4c';
      for (let i = 0; i < 3; i++)
        pen.fillRect(w * 0.08, h * (0.68 + i * 0.09), w * (0.84 - i * 0.18), h * 0.035);
    }
    texture.needsUpdate = true;
  }
  return {
    mesh,
    show(view) {
      if (view === shown) return;
      shown = view;
      draw(view);
    },
  };
}

export interface Client {
  group: THREE.Group;
  screen: Screen;
  lamp: Lamp;
}

export type ClientKind = 'computer' | 'phone' | 'watch';

export function buildClient(
  kind: ClientKind,
  detail: Detail,
  name: string,
  words: { page: string; time: string },
): Client {
  const group = new THREE.Group();
  const kit = createKit(1, detail);
  const lamp = createLamp(0.04);
  let screen: Screen;
  let front: number;
  if (kind === 'computer') {
    screen = createScreen(1.22, 0.76, words);
    kit.box([1.36, 0.9, 0.09], DARK, [0, 0.82, -0.25], 'matte', 0.035);
    kit.box([1.3, 0.84, 0.05], ALU, [0, 0.82, -0.3], 'brushed', 0.02);
    screen.mesh.position.set(0, 0.825, -0.2);
    kit.box([0.14, 0.4, 0.07], ALU, [0, 0.25, -0.32], 'brushed', 0.02);
    kit.box([0.62, 0.05, 0.42], ALU, [0, 0.025, -0.27], 'brushed', 0.02);
    // Tastiera e mouse.
    kit.box([1.02, 0.06, 0.4], CASE, [-0.08, 0.03, 0.26], 'matte', 0.025);
    for (let row = 0; row < 4; row++)
      for (let column = 0; column < 11; column++)
        kit.box([0.07, 0.03, 0.065], KEY, [-0.53 + column * 0.09, 0.07, 0.13 + row * 0.083], 'matte', 0.012);
    kit.box([0.15, 0.09, 0.24], CASE, [0.62, 0.045, 0.28], 'gloss', 0.045);
    lamp.node.position.set(0.58, 0.41, -0.195);
    front = 0.62;
  } else if (kind === 'phone') {
    screen = createScreen(0.52, 0.94, words);
    const tilt = new THREE.Matrix4()
      .makeTranslation(0, 0.1, 0)
      .multiply(new THREE.Matrix4().makeRotationX(-0.38));
    kit.place(tilt);
    kit.box([0.62, 1.12, 0.09], ALU, [0, 0.56, 0], 'metal', 0.04);
    kit.box([0.58, 1.08, 0.1], DARK, [0, 0.56, 0.002], 'gloss', 0.035);
    kit.box([0.02, 0.2, 0.04], ALU, [0.32, 0.78, 0], 'metal', 0.008);
    kit.add(new THREE.CircleGeometry(0.018, 12), 0x3a4652, [0, 1.065, 0.055], 'gloss');
    kit.place(null);
    // Il reggitelefono di legno.
    kit.box([0.78, 0.11, 0.42], WOOD, [0, 0.055, -0.03], 'matte', 0.035);
    kit.box([0.72, 0.09, 0.05], WOOD, [0, 0.14, 0.15], 'matte', 0.02);
    screen.mesh.position.set(0, 0.56, 0.056).applyMatrix4(tilt);
    screen.mesh.rotation.x = -0.38;
    lamp.node.position.set(0.3, 0.056, 0.185);
    front = 0.42;
  } else {
    screen = createScreen(0.5, 0.52, words);
    // Il cinturino gira attorno a un rullo di legno.
    kit.box([0.66, 0.1, 0.52], WOOD, [0, 0.05, 0], 'matte', 0.035);
    kit.add(new THREE.CylinderGeometry(0.27, 0.27, 0.34, 32).rotateZ(Math.PI / 2), WOOD, [0, 0.44, -0.08]);
    kit.box([0.22, 0.28, 0.18], WOOD, [0, 0.19, -0.08], 'matte', 0.03);
    kit.add(
      new THREE.TorusGeometry(0.31, 0.045, 10, 48).scale(1, 1, 3.4).rotateY(Math.PI / 2),
      0xa5533a,
      [0, 0.44, -0.08],
      'rubber',
    );
    kit.box([0.64, 0.68, 0.17], ALU, [0, 0.47, 0.25], 'metal', 0.08);
    kit.box([0.57, 0.6, 0.18], DARK, [0, 0.47, 0.256], 'gloss', 0.08);
    kit.add(
      new THREE.CylinderGeometry(0.055, 0.055, 0.07, 16).rotateZ(Math.PI / 2),
      ALU,
      [0.35, 0.56, 0.25],
      'metal',
    );
    screen.mesh.position.set(0, 0.47, 0.348);
    lamp.node.position.set(0.25, 0.06, 0.265);
    front = 0.44;
  }
  screen.show('off');
  const plate = createLabel(0.66, 0.19);
  plate.write(name);
  plate.mesh.position.set(0, 0.02, front + 0.16);
  plate.mesh.rotation.x = -1.1;
  group.add(
    kit.build(kind),
    screen.mesh,
    lamp.node,
    plate.mesh,
    contactShadow(kind === 'computer' ? 1.7 : 1, kind === 'computer' ? 1 : 0.7),
  );
  return { group, screen, lamp };
}
