// I pezzi del banco costruiti in codice: breadboard, mini scheda con i piedini, LED, resistenza, fili.

import * as THREE from 'three';
import { createKit, softDisc } from '../../explorer/kit';
import { disposeTree } from '../../rendering/dispose';
import { COLUMNS, columnZ, HOLES, PIN_X, ROWS, rowX, SWITCH, terminalPoint, TOP } from './layout';
import type { Terminal } from './types';

const METAL = 0xc7d0dc;
export const WIRE_COLORS = { red: 0xe0485a, black: 0x2a3140 } as const;
const BANDS: Record<number, readonly [number, number, number]> = {
  10: [0x7a4a21, 0x14161c, 0x14161c],
  330: [0xf28c28, 0xf28c28, 0x7a4a21],
  10000: [0x7a4a21, 0x14161c, 0xf28c28],
};

const at = (terminal: Terminal) => new THREE.Vector3(...terminalPoint(terminal));

/** Lettere delle colonne e numeri delle righe, disegnati su una tela. Senza documento (prove) non si vedono. */
function printedFace(width: number, depth: number): THREE.Mesh | null {
  if (typeof document === 'undefined') return null;
  const scale = 140;
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = depth * scale;
  const paint = canvas.getContext('2d');
  if (!paint) return null;
  const px = (x: number) => (x + width / 2) * scale;
  const pz = (z: number) => (z + depth / 2) * scale;
  paint.fillStyle = '#4a5468';
  paint.font = `bold ${scale * 0.24}px system-ui, sans-serif`;
  paint.textAlign = 'center';
  paint.textBaseline = 'middle';
  for (let row = 1; row <= ROWS; row++) {
    for (const z of [-depth / 2 + 0.22, depth / 2 - 0.22]) paint.fillText(String(row), px(rowX(row)), pz(z));
  }
  [...COLUMNS].forEach((letter, column) => {
    for (const x of [rowX(1) - 0.45, rowX(ROWS) + 0.45])
      paint.fillText(letter.toUpperCase(), px(x), pz(columnZ(column)));
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
  );
  mesh.position.y = TOP + 0.006;
  return mesh;
}

export function createBreadboard() {
  const group = new THREE.Group();
  group.name = 'breadboard';
  const [width, depth] = [6.6, 5.4];
  const kit = createKit();
  kit.box([width, TOP, depth], 0xdedacd, [0, TOP / 2, 0], 'matte', 0.09);
  kit.box([width - 0.3, 0.012, 0.24], 0xb3ae9f, [0, TOP, 0]);
  // Le strisce rossa e blu sono decorazioni: non fanno parte del circuito.
  kit.box([width - 0.9, 0.012, 0.035], 0xd9606d, [0, TOP, -depth / 2 + 0.42]);
  kit.box([width - 0.9, 0.012, 0.035], 0x4d7fd1, [0, TOP, depth / 2 - 0.42]);
  group.add(kit.build('corpo'));

  const holes = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.17, 0.05, 0.17),
    new THREE.MeshLambertMaterial({ color: 0x3b4254 }),
    HOLES.length,
  );
  const matrix = new THREE.Matrix4();
  HOLES.forEach((hole, i) => {
    const [x, y, z] = terminalPoint(hole);
    holes.setMatrixAt(i, matrix.makeTranslation(x, y - 0.015, z));
  });
  holes.computeBoundingSphere();
  group.add(holes);
  const face = printedFace(width, depth);
  if (face) group.add(face);
  return group;
}

/** La piccola sorgente: due piedini e un interruttore. `lever` e `pins` si possono toccare. */
export function createSource() {
  const group = new THREE.Group();
  group.name = 'sorgente';
  const kit = createKit();
  kit.box([1.7, 0.2, 5], 0x14617a, [PIN_X, 0.2, 0.55], 'matte', 0.05);
  kit.box([0.9, 0.16, 0.8], 0x1b202b, [PIN_X - 0.1, 0.38, -0.05], 'matte', 0.03);
  for (const z of [-1.9, 1.75]) kit.cylinder(0.14, 0.04, 0xe6b450, [PIN_X - 0.55, 0.31, z], 'metal');
  // Segni + e − accanto ai piedini.
  for (const z of [-1, 1]) kit.box([0.34, 0.02, 0.08], 0xffffff, [PIN_X + 0.55, 0.31, z]);
  kit.box([0.08, 0.02, 0.34], 0xffffff, [PIN_X + 0.55, 0.31, -1]);
  kit.box([1, 0.3, 1], 0x1b202b, [SWITCH.x, 0.42, SWITCH.z], 'matte', 0.08);
  group.add(kit.build('scheda-sorgente'));

  const pins = (['pin-uscita', 'pin-massa'] as const).map((terminal) => {
    const p = at(terminal);
    const pinKit = createKit();
    pinKit.box([0.5, 0.22, 0.5], 0x151a23, [0, -0.5, 0], 'matte', 0.04);
    pinKit.box([0.18, 0.62, 0.18], 0xe6b450, [0, -0.2, 0], 'metal', 0.04);
    pinKit.box(
      [0.34, 0.14, 0.34],
      terminal === 'pin-uscita' ? 0xe0485a : 0x2a3140,
      [0, 0.08, 0],
      'matte',
      0.05,
    );
    const pin = pinKit.build(terminal);
    pin.position.copy(p);
    pin.userData.terminal = terminal;
    group.add(pin);
    return pin;
  });

  const lever = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.6, 0.5).translate(0, 0.3, 0),
    new THREE.MeshLambertMaterial({ color: 0x9aa4b8 }),
  );
  lever.position.set(SWITCH.x, 0.52, SWITCH.z);
  lever.rotation.z = 0.45;
  group.add(lever);
  return { group, lever, pins };
}

function tube(curve: THREE.Curve<THREE.Vector3>, radius: number, color: number, segments = 32): THREE.Mesh {
  return new THREE.Mesh(
    new THREE.TubeGeometry(curve, segments, radius, 8),
    new THREE.MeshLambertMaterial({ color }),
  );
}

export function wireCurve(from: Terminal, to: Terminal): THREE.QuadraticBezierCurve3 {
  const a = at(from);
  const b = at(to);
  const middle = a.clone().add(b).multiplyScalar(0.5);
  middle.y = Math.max(a.y, b.y) + 0.35 + a.distanceTo(b) * 0.1;
  return new THREE.QuadraticBezierCurve3(a, middle, b);
}

export function createWire(from: Terminal, to: Terminal, color: number): THREE.Group {
  const group = new THREE.Group();
  const curve = wireCurve(from, to);
  const cable = tube(curve, 0.075, color, 40);
  cable.userData.grow = true;
  group.add(cable);
  for (const t of [0, 1]) {
    const tip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.3, 10),
      new THREE.MeshLambertMaterial({ color }),
    );
    tip.position.copy(curve.getPoint(t)).y += 0.12;
    group.add(tip);
  }
  return group;
}

export interface LedPiece {
  group: THREE.Group;
  /** `level` da 0 (spento) a 1 (acceso). */
  glow(level: number): void;
}

export function createLed(anode: Terminal, cathode: Terminal): LedPiece {
  const group = new THREE.Group();
  const a = at(anode);
  const c = at(cathode);
  const head = a.clone().add(c).multiplyScalar(0.5);
  head.y = TOP + 1.05;

  const lens = new THREE.MeshPhongMaterial({ color: 0xd9433b, emissive: 0x000000, shininess: 90 });
  const dome = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.22, 6, 16), lens);
  dome.position.copy(head);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.08, 20), lens);
  rim.position.copy(head).y -= 0.2;
  group.add(dome, rim);

  // La gamba lunga (+) fa un gomito e ha un anellino, così si riconosce anche a LED montato.
  const leg = (foot: THREE.Vector3, side: number, long: boolean) => {
    const bend = foot.clone().setY(TOP + 0.45);
    const top = head.clone().add(new THREE.Vector3(side * 0.1, -0.24, 0));
    const points = long
      ? [
          foot,
          bend,
          bend
            .clone()
            .lerp(top, 0.5)
            .add(new THREE.Vector3(side * 0.16, 0, 0)),
          top,
        ]
      : [foot, bend, top];
    group.add(tube(new THREE.CatmullRomCurve3(points), 0.038, METAL, 16));
  };
  const side = Math.sign(a.x - c.x) || -1;
  leg(a, side, true);
  leg(c, -side, false);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.13, 0.035, 8, 20).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffc14d }),
  );
  ring.position.copy(a).y += 0.05;
  group.add(ring);

  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: softDisc(0xff5a3c),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    }),
  );
  halo.position.copy(head);
  halo.scale.setScalar(1.9);
  const light = new THREE.PointLight(0xff4a30, 0, 5, 1.6);
  light.position.copy(head).y += 0.2;
  group.add(halo, light);

  const glow = (level: number) => {
    lens.emissive.setRGB(level, level * 0.14, level * 0.08);
    halo.material.opacity = level * 0.6;
    halo.visible = level > 0.01;
    light.intensity = level * 2.2;
  };
  glow(0);
  return { group, glow };
}

export function createResistor(from: Terminal, to: Terminal, ohms: number): THREE.Group {
  const a = at(from);
  const b = at(to);
  const height = TOP + 0.34;
  const up = (p: THREE.Vector3) => p.clone().setY(height);
  const group = new THREE.Group();
  for (const [foot, end] of [
    [a, up(a).lerp(up(b), 0.2)],
    [b, up(b).lerp(up(a), 0.2)],
  ] as const) {
    group.add(
      tube(new THREE.CatmullRomCurve3([foot, up(foot), end], false, 'catmullrom', 0.2), 0.035, METAL, 16),
    );
  }
  const length = Math.min(1.15, a.distanceTo(b) * 0.66) || 0.5;
  const body = createKit();
  body.add(new THREE.CapsuleGeometry(0.16, length - 0.2, 4, 14), 0xd9c59a);
  for (const end of [-1, 1]) body.cylinder(0.185, 0.14, 0xd9c59a, [0, end * (length / 2 - 0.16), 0]);
  (BANDS[ohms] ?? []).forEach((color, i) => body.cylinder(0.19, 0.075, color, [0, -0.24 + i * 0.16, 0]));
  body.cylinder(0.19, 0.06, 0xc9a13b, [0, 0.3, 0]);
  const shell = body.build('corpo');
  shell.position.copy(up(a)).add(up(b)).multiplyScalar(0.5);
  shell.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).setY(0).normalize());
  group.add(shell);
  return group;
}

export function replace<T extends THREE.Object3D>(
  parent: THREE.Object3D,
  old: T | null,
  next: T | null,
): T | null {
  if (old) {
    parent.remove(old);
    disposeTree(old);
  }
  if (next) parent.add(next);
  return next;
}
