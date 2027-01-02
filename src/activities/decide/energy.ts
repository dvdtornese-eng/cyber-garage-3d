// I banchi dell'energia: la casa che va avanti con una batteria sola, e la lavatrice che aspetta il sole.

import * as THREE from 'three';
import { createKit, type Detail, type Vec } from '../../explorer/kit';
import { CREAM, createSheet, INK, LIME, NIGHT, ORANGE, rounded } from '../paper';
import type { EvidenceView, Hero } from './evidence';
import { createFlow, createGlow, createNotches, ease, mix } from './moving';
import { dot, line, mono } from './screens';

const AMBER = 0xff9a2e;
const GREEN = 0x9be02a;
const RED = 0xff4a22;
const WARM = 0xffc46b;
const read = (view: EvidenceView, id: string) =>
  view.cards.some((card) => card.id === id && card.value !== '');

// ---------------------------------------------------------------- una sera senza rete

interface Evening {
  /** Quanta scorta resta, da 0 a 1, e quante ore sono passate. */
  left: number;
  hours: number;
  needed: boolean;
  heater?: boolean;
  oven?: boolean;
}
const EVENINGS: Record<string, Evening> = {
  tutto: { left: 0, hours: 1, needed: true, heater: true },
  necessario: { left: 0.6, hours: 5, needed: true },
  buio: { left: 1, hours: 5, needed: false },
  forno: { left: 0, hours: 0.5, needed: true, oven: true },
};

/** Una casa di bambola aperta davanti: cucina, soggiorno, bagno. */
function dollHouse(detail: Detail): THREE.Group {
  const kit = createKit(1, detail);
  const [left, right, top] = [-2.05, 1, 1.42];
  const wide = right - left;
  const middle = (left + right) / 2;
  kit.box([wide + 0.2, 0.1, 1.15], 0x6b4a32, [middle, 0.05, -0.28], 'matte', 0.02);
  kit.box([wide, 0.02, 0.98], 0xb07a45, [middle, 0.11, -0.27], 'gloss', 0);
  for (let i = 1; i < 12; i++)
    kit.box([0.008, 0.004, 0.98], 0x7c5330, [left + (wide * i) / 12, 0.122, -0.27], 'matte', 0);
  // Le tre stanze, ognuna col suo muro.
  for (const [x, w, color] of [
    [-1.53, 1.02, 0x4f8f86],
    [-0.49, 1.04, 0xd9a85c],
    [0.52, 0.94, 0xb9614a],
  ] as const)
    kit.box([w, top - 0.12, 0.05], color, [x, (top + 0.12) / 2, -0.76], 'matte', 0);
  for (const x of [left, -1.02, 0.04, right])
    kit.box([0.07, top - 0.1, 1], 0xeadfc8, [x, (top + 0.1) / 2, -0.28], 'matte', 0.01);
  kit.box([wide + 0.08, 0.07, 1.02], 0xeadfc8, [middle, top, -0.28], 'matte', 0.01);
  // Il timpano e le due falde di coppi.
  const gable = new THREE.Shape([
    new THREE.Vector2(-wide / 2, 0),
    new THREE.Vector2(wide / 2, 0),
    new THREE.Vector2(0, 0.66),
  ]);
  const front = new THREE.ExtrudeGeometry(gable, { depth: 0.06, bevelEnabled: false });
  front.translate(middle, top + 0.03, -0.62);
  kit.add(front, 0xeadfc8, [0, 0, 0], 'matte');
  const slope = Math.atan2(0.66, wide / 2);
  const long = Math.hypot(0.66, wide / 2) + 0.16;
  for (const side of [-1, 1]) {
    const turn = new THREE.Matrix4()
      .makeTranslation(middle + (side * wide) / 4, top + 0.4, -0.28)
      .multiply(new THREE.Matrix4().makeRotationZ(-side * slope));
    kit.place(turn);
    kit.box([long, 0.07, 1.16], 0x9a4428, [side * 0.03, 0, 0], 'matte', 0.02);
    for (let i = 0; i < 9; i++)
      kit.box(
        [0.05, 0.03, 1.18],
        0xb65a38,
        [side * 0.03 + (i / 8 - 0.5) * (long - 0.1), 0.045, 0],
        'matte',
        0.01,
      );
  }
  kit.place(null);

  // Cucina: il frigo bombato e il mobile del forno.
  kit.box([0.44, 0.98, 0.42], 0x8fd0c4, [-1.76, 0.62, -0.5], 'gloss', 0.07);
  kit.box([0.45, 0.02, 0.43], 0x5d9c92, [-1.76, 0.82, -0.5], 'matte', 0);
  for (const [y, h] of [
    [0.94, 0.12],
    [0.62, 0.26],
  ] as const)
    kit.box([0.03, h, 0.04], 0xd6d9dc, [-1.6, y, -0.27], 'metal', 0.01);
  kit.box([0.46, 0.5, 0.42], 0x3b3f44, [-1.28, 0.38, -0.5], 'gloss', 0.02);
  kit.box([0.5, 0.05, 0.46], 0xd9cdb6, [-1.28, 0.655, -0.5], 'matte', 0.01);
  for (const x of [-1.42, -1.33, -1.24]) kit.cylinder(0.022, 0.02, 0xd6d9dc, [x, 0.69, -0.36], 'metal', 12);
  kit.box([0.36, 0.02, 0.03], 0xd6d9dc, [-1.28, 0.55, -0.28], 'metal', 0);
  kit.box([0.48, 0.3, 0.2], 0xeadfc8, [-1.28, 1.17, -0.62], 'matte', 0.01);

  // Soggiorno: divano, tavolino, mensola col router.
  kit.box([0.6, 0.16, 0.32], 0x2f6f7a, [-0.62, 0.24, -0.5], 'matte', 0.05);
  kit.box([0.6, 0.3, 0.1], 0x2f6f7a, [-0.62, 0.4, -0.64], 'matte', 0.05);
  for (const x of [-0.95, -0.29]) kit.box([0.09, 0.26, 0.34], 0x265b64, [x, 0.27, -0.5], 'matte', 0.04);
  kit.cylinder(0.17, 0.03, 0x8a5a30, [-0.5, 0.3, -0.08], 'gloss', 24);
  kit.cylinder(0.02, 0.18, 0x2a2622, [-0.5, 0.2, -0.08], 'metal', 10);
  kit.box([0.34, 0.03, 0.18], 0x8a5a30, [-0.18, 0.86, -0.65], 'matte', 0.005);
  kit.box([0.26, 0.06, 0.13], 0x22252a, [-0.18, 0.905, -0.65], 'gloss', 0.015);
  for (const x of [-0.27, -0.09]) kit.box([0.018, 0.2, 0.018], 0x22252a, [x, 1.02, -0.69], 'rubber', 0.005);
  kit.tube(
    [
      [-0.62, 1.38, -0.3],
      [-0.62, 1.2, -0.3],
    ],
    0.01,
    0x2a2622,
    'rubber',
  );
  kit.lathe(
    [
      [0.03, 0.16],
      [0.05, 0.14],
      [0.17, 0.02],
      [0.18, 0],
      [0.16, 0],
      [0.04, 0.12],
    ],
    0xe8740c,
    [-0.62, 1.06, -0.3],
    'gloss',
    28,
  );

  // Bagno: vasca e stufetta.
  kit.box([0.66, 0.3, 0.34], 0xf4efe4, [0.5, 0.27, -0.54], 'gloss', 0.1);
  kit.box([0.52, 0.02, 0.22], 0x9fd0d8, [0.5, 0.415, -0.54], 'gloss', 0);
  kit.tube(
    [
      [0.78, 0.42, -0.66],
      [0.78, 0.6, -0.66],
      [0.68, 0.62, -0.62],
    ],
    0.018,
    0xd6d9dc,
  );
  kit.box([0.44, 0.34, 0.1], 0xd6d9dc, [0.52, 0.31, 0.04], 'brushed', 0.02);
  kit.box([0.36, 0.24, 0.02], 0x1d1714, [0.52, 0.32, 0.095], 'matte', 0);
  for (const x of [0.36, 0.68]) kit.box([0.05, 0.03, 0.2], 0x2a2622, [x, 0.13, 0.04], 'rubber', 0.01);
  kit.box([0.3, 0.38, 0.02], 0xf4efe4, [0.52, 1.02, -0.73], 'gloss', 0.01);
  kit.box([0.24, 0.32, 0.02], 0x9fb8c0, [0.52, 1.02, -0.72], 'metal', 0);
  return kit.build('casa');
}

export function createBlackout(detail: Detail): Hero {
  const group = new THREE.Group();
  const home = new THREE.Group();
  home.add(dollHouse(detail));
  const bar = (w: number, h: number) => new THREE.BoxGeometry(w, h, 0.02);
  const lamp = createGlow(new THREE.SphereGeometry(0.07, 16, 12), WARM, [-0.62, 1.08, -0.3], 1.9);
  const fridge = createGlow(bar(0.16, 0.05), 0xbfe8ff, [-1.84, 0.98, -0.285], 0.5);
  const router = createGlow(bar(0.14, 0.02), GREEN, [-0.18, 0.905, -0.58], 0.34);
  const oven = createGlow(bar(0.34, 0.24), AMBER, [-1.28, 0.38, -0.285], 1);
  const heater = createGlow(bar(0.34, 0.035), RED, [0.52, 0.27, 0.11], 1.3);
  const heaterTop = createGlow(bar(0.34, 0.035), RED, [0.52, 0.37, 0.11]);
  home.add(...[lamp, fridge, router, oven, heater, heaterTop].map((glow) => glow.group));
  // L'orologio sul timpano: cinque spicchi, uno per ora.
  const clock = createSheet(0.52, 0.52, 260, true);
  clock.mesh.geometry.dispose();
  clock.mesh.geometry = new THREE.CircleGeometry(0.25, 40);
  clock.mesh.position.set(-0.525, 1.7, -0.545);
  home.add(clock.mesh);
  home.position.x = -0.15;
  group.add(home);

  // La batteria da muro, più grande del vero: è la protagonista.
  const kit = createKit(1, detail);
  kit.box([0.98, 1.9, 0.42], 0xe9e4d8, [1.62, 1, -0.42], 'gloss', 0.1);
  kit.box([1.0, 0.1, 0.44], 0xe8740c, [1.62, 1.6, -0.42], 'gloss', 0.02);
  kit.box([0.5, 1.2, 0.03], 0x11160c, [1.62, 0.86, -0.2], 'gloss', 0.03);
  for (const x of [1.24, 2])
    for (const y of [0.16, 1.84]) kit.cylinder(0.025, 0.01, 0x8d9094, [x, y, -0.2], 'metal', 10);
  kit.tube(
    [
      [1.14, 0.3, -0.42],
      [1.02, 0.12, -0.3],
      [0.84, 0.1, -0.1],
    ],
    0.035,
    0x2a2622,
    'rubber',
  );
  group.add(kit.build('batteria'));
  const notches = createNotches(10, 0.38, 1.08, [1.62, 0.32, -0.17]);
  group.add(notches.mesh);

  let evening: Evening | null = null;
  let ready = false;
  let needed = false;
  let asked = false;
  let painted = -1;
  const paintClock = (hours: number) => {
    const key = asked ? hours : -2;
    if (key === painted) return;
    painted = key;
    clock.draw((pen, w, h) => {
      dot(pen, w / 2, h / 2, w / 2, CREAM);
      for (let i = 0; i < 5; i++) {
        const from = -Math.PI / 2 + (i * Math.PI * 2) / 5;
        pen.fillStyle = !asked ? '#d8c9a4' : i < hours ? '#6fa51c' : '#3a2c20';
        pen.beginPath();
        pen.moveTo(w / 2, h / 2);
        pen.arc(w / 2, h / 2, w * 0.43, from + 0.05, from + (Math.PI * 2) / 5 - 0.05);
        pen.fill();
      }
      dot(pen, w / 2, h / 2, w * 0.17, CREAM);
      pen.fillStyle = INK;
      pen.textAlign = 'center';
      pen.textBaseline = 'middle';
      mono(pen, 62);
      pen.fillText(asked ? '5' : '?', w / 2, h / 2 + 3);
    });
  };
  return {
    group,
    seconds: 1.9,
    show(view) {
      evening = EVENINGS[view.mood] ?? null;
      ready = read(view, 'scorta');
      needed = read(view, 'consumi');
      asked = read(view, 'durata');
    },
    pose(settle, time) {
      const u = ease(settle);
      const left = evening ? mix(1, evening.left, u) : ready ? u : 0;
      const empty = !!evening && evening.left === 0 && settle > 0.82;
      const on = !empty && (evening ? evening.needed : needed) ? 1 : 0;
      notches.set(left, left > 0.35 ? GREEN : left > 0.12 ? AMBER : RED);
      lamp.set(on);
      router.set(on * (0.7 + 0.3 * Math.sin(time * 9)));
      // Senza corrente per ore il frigo si scalda: la spia diventa rossa.
      const warm = evening && !evening.needed && settle > 0.7;
      if (warm) fridge.set(0.7 + 0.3 * Math.sin(time * 6), RED);
      else fridge.set(on, 0xbfe8ff);
      oven.set(!empty && evening?.oven ? 0.85 + 0.15 * Math.sin(time * 7) : 0);
      const hot = !empty && evening?.heater ? 0.85 + 0.15 * Math.sin(time * 8) : 0;
      heater.set(hot);
      heaterTop.set(hot);
      paintClock(evening ? Math.floor(evening.hours * u + 0.001) : 0);
    },
  };
}

// ---------------------------------------------------------------- quando lavare

interface Wash {
  night: boolean;
  from: 'panels' | 'battery' | 'grid';
  trips?: boolean;
}
const WASHES: Record<string, Wash> = {
  subito20: { night: true, from: 'grid' },
  batteria: { night: true, from: 'battery' },
  sole: { night: false, from: 'panels' },
  insieme: { night: false, from: 'panels', trips: true },
};

export function createWashing(detail: Detail): Hero {
  const group = new THREE.Group();
  const kit = createKit(1, detail);
  kit.box([4.7, 0.1, 1.5], 0x6b4a32, [0, 0.03, -0.2], 'matte', 0.03);
  kit.box([4.5, 0.04, 1.34], 0x5f8f3a, [0, 0.09, -0.2], 'matte', 0.02);
  kit.box([4.5, 2.28, 0.06], 0x6b4a32, [0, 1.2, -0.98], 'matte', 0.02);

  // La casetta con i pannelli sulla falda davanti.
  kit.box([1.3, 0.8, 0.78], 0xf0e2c6, [-1.3, 0.5, -0.42], 'matte', 0.02);
  kit.box([0.26, 0.46, 0.03], 0x8a4b28, [-1.3, 0.34, -0.02], 'gloss', 0.01);
  for (const x of [-1.7, -0.9]) kit.box([0.28, 0.3, 0.03], 0x7c5330, [x, 0.55, -0.02], 'matte', 0.01);
  const roof = new THREE.Matrix4()
    .makeTranslation(-1.3, 1.16, -0.28)
    .multiply(new THREE.Matrix4().makeRotationX(0.78));
  kit.place(roof);
  kit.box([1.5, 0.06, 0.94], 0x9a4428, [0, 0, 0], 'matte', 0.02);
  for (let row = 0; row < 2; row++)
    for (let n = 0; n < 4; n++) {
      const [x, z] = [(n - 1.5) * 0.35, (row - 0.5) * 0.42];
      kit.box([0.33, 0.03, 0.4], 0xb9bcc0, [x, 0.05, z], 'metal', 0.004);
      kit.box([0.3, 0.012, 0.37], 0x0d1f42, [x, 0.068, z], 'brushed', 0);
      for (const dx of [-0.075, 0, 0.075])
        kit.box([0.006, 0.004, 0.37], 0x3f5f92, [x + dx, 0.076, z], 'matte', 0);
      for (const dz of [-0.09, 0, 0.09])
        kit.box([0.3, 0.004, 0.006], 0x3f5f92, [x, 0.076, z + dz], 'matte', 0);
    }
  kit.place(null);
  // Il traliccio, in fondo a sinistra.
  for (const side of [-1, 1]) {
    kit.tube(
      [
        [-2.12 + side * 0.12, 0.1, -0.7],
        [-2.12 + side * 0.03, 1.75, -0.7],
      ],
      0.014,
      0x7d8288,
    );
    for (let i = 0; i < 5; i++) {
      const [a, b] = [0.12 - i * 0.018, 0.12 - (i + 1) * 0.018];
      kit.tube(
        [
          [-2.12 - side * a, 0.1 + i * 0.33, -0.7],
          [-2.12 + side * b, 0.43 + i * 0.33, -0.7],
        ],
        0.008,
        0x7d8288,
      );
    }
  }
  for (const y of [1.36, 1.58]) kit.box([0.5, 0.025, 0.025], 0x7d8288, [-2.12, y, -0.7], 'metal', 0);
  // La batteria piccola, accanto alla casa.
  kit.box([0.34, 0.68, 0.26], 0xe9e4d8, [-0.3, 0.45, -0.3], 'gloss', 0.05);
  kit.box([0.2, 0.46, 0.02], 0x11160c, [-0.3, 0.43, -0.165], 'gloss', 0.01);

  // La lavatrice, grande: l'oblò è ciò che si guarda.
  const X = 0.98;
  kit.box([1.3, 1.5, 0.9], 0xf1eee6, [X, 0.86, -0.3], 'gloss', 0.06);
  kit.box([1.24, 0.24, 0.03], 0xd9d4c6, [X, 1.46, 0.155], 'gloss', 0.02);
  kit.cylinder(0.01, 0.01, 0xd9d4c6, [X, 1.4, 0.1], 'gloss', 8);
  const rim = new THREE.TorusGeometry(0.43, 0.06, 14, detail === 'high' ? 44 : 28);
  kit.add(rim, 0xb9bcc0, [X, 0.78, 0.17], 'metal');
  const well = new THREE.CylinderGeometry(0.41, 0.34, 0.1, 36);
  well.rotateX(Math.PI / 2);
  kit.add(well, 0x2b2f33, [X, 0.78, 0.12], 'metal');
  for (const x of [X - 0.5, X + 0.5]) kit.box([0.16, 0.06, 0.16], 0x2a2622, [x, 0.12, 0.05], 'rubber', 0.02);
  kit.box([0.06, 0.16, 0.05], 0x8d9094, [X + 0.47, 0.78, 0.2], 'metal', 0.015);
  const knob = new THREE.CylinderGeometry(0.075, 0.085, 0.07, 24);
  knob.rotateX(Math.PI / 2);
  kit.add(knob, 0xe8740c, [X + 0.42, 1.46, 0.19], 'gloss');
  // Il fornetto con il bollitore sopra.
  kit.box([0.5, 0.46, 0.5], 0x3b3f44, [1.97, 0.34, -0.2], 'gloss', 0.03);
  kit.lathe(
    [
      [0, 0],
      [0.14, 0],
      [0.15, 0.03],
      [0.11, 0.22],
      [0.05, 0.25],
      [0, 0.26],
    ],
    0xc8412f,
    [1.97, 0.57, -0.2],
    'gloss',
    28,
  );
  kit.tube(
    [
      [2.07, 0.62, -0.2],
      [2.18, 0.72, -0.2],
      [2.05, 0.82, -0.2],
    ],
    0.018,
    0x2a2622,
    'rubber',
  );
  group.add(kit.build('casa'));

  const sky = createSheet(4.36, 2.14, 720, true);
  sky.mesh.position.set(0, 1.2, -0.945);
  const star = createGlow(new THREE.SphereGeometry(0.17, 24, 16), 0xffd45a, [0, 0, 0], 1.3, 0xffd45a);
  const windows = [-1.7, -0.9].map((x) =>
    createGlow(new THREE.BoxGeometry(0.22, 0.24, 0.02), WARM, [x, 0.55, 0], 0.5),
  );
  const oven = createGlow(new THREE.BoxGeometry(0.38, 0.26, 0.02), AMBER, [1.97, 0.32, 0.06], 0.7);
  const display = createSheet(0.5, 0.17, 300, true);
  display.mesh.position.set(X - 0.02, 1.46, 0.175);
  const notches = createNotches(5, 0.15, 0.4, [-0.3, 0.23, -0.15]);
  // Il bucato dentro l'oblò.
  const laundry = new THREE.Group();
  laundry.position.set(X, 0.78, 0.15);
  for (const [x, y, r, color] of [
    [-0.13, -0.16, 0.17, 0xe8740c],
    [0.14, -0.14, 0.16, 0x3f8fa8],
    [0.02, -0.02, 0.13, 0xf3e7c9],
    [-0.2, 0.06, 0.09, 0x8fbf2a],
  ] as const) {
    const cloth = new THREE.Mesh(
      new THREE.SphereGeometry(r, 18, 12),
      new THREE.MeshStandardMaterial({ color, roughness: 0.9 }),
    );
    cloth.scale.set(1, 0.82, 0.32);
    cloth.position.set(x, y, 0);
    laundry.add(cloth);
  }
  const glass = new THREE.Mesh(
    new THREE.SphereGeometry(0.4, 28, 12, 0, Math.PI * 2, 0, 0.9),
    new THREE.MeshStandardMaterial({
      color: 0xbfd8de,
      roughness: 0.05,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    }),
  );
  glass.rotation.x = Math.PI / 2;
  glass.scale.set(1.25, 0.34, 1.25);
  glass.position.set(X, 0.78, 0.09);
  // Il biglietto di Nives: una maglia, e la luna di domani.
  const note = createSheet(0.42, 0.42, 240);
  note.mesh.position.set(X - 0.44, 1.2, 0.17);
  note.mesh.rotation.z = 0.08;
  note.draw((pen, w, h) => {
    rounded(pen, 0, 0, w, h, 6, '#ffd95c');
    line(
      pen,
      12,
      INK,
      [40, 90],
      [76, 56],
      [104, 74],
      [132, 56],
      [168, 90],
      [146, 112],
      [136, 102],
      [136, 176],
      [72, 176],
      [72, 102],
      [62, 112],
      [40, 90],
    );
    dot(pen, 196, 186, 26, INK);
    dot(pen, 208, 176, 22, '#ffd95c');
  });
  group.add(
    sky.mesh,
    star.group,
    ...windows.map((glow) => glow.group),
    oven.group,
    display.mesh,
    notches.mesh,
    laundry,
    glass,
    note.mesh,
  );

  const into: Vec[] = [
    [0.1, 0.16, 0.36],
    [0.55, 0.2, 0.42],
    [X - 0.3, 0.42, 0.32],
  ];
  const flows = {
    panels: createFlow([[-1.15, 1.2, 0.02], [-0.72, 0.8, 0.2], [-0.5, 0.2, 0.34], ...into], GREEN, 11),
    battery: createFlow([[-0.3, 0.5, -0.05], [-0.24, 0.2, 0.2], ...into], AMBER, 7),
    grid: createFlow(
      [[-2.1, 1.5, -0.6], [-1.9, 0.9, 0.1], [-1.3, 0.2, 0.34], [-0.6, 0.15, 0.4], ...into],
      RED,
      14,
    ),
  };
  group.add(...Object.values(flows).map((flow) => flow.mesh));

  let wash: Wash | null = null;
  let night = false;
  let asked = false;
  let hour = '';
  const paintSky = (dark: boolean) =>
    sky.draw((pen, w, h) => {
      const fade = pen.createLinearGradient(0, 0, 0, h);
      fade.addColorStop(0, dark ? '#0d1430' : '#58a9d6');
      fade.addColorStop(1, dark ? '#3a2f5c' : '#ffe6b8');
      pen.fillStyle = fade;
      pen.fillRect(0, 0, w, h);
      if (dark)
        for (let i = 0; i < 46; i++)
          dot(pen, (i * 137.5) % w, (i * 61.8) % (h * 0.62), 1.4 + (i % 3) * 0.8, '#fff3d0');
      else
        for (const [x, y, r] of [
          [150, 90, 26],
          [185, 80, 34],
          [224, 92, 26],
          [560, 120, 20],
          [590, 112, 28],
          [622, 122, 20],
        ] as const)
          dot(pen, x, y, r, 'rgba(255, 255, 255, 0.85)');
      // Le colline, e di sera tutte le finestre accese del quartiere.
      for (const [height, shade] of [
        [0.66, dark ? '#1d2440' : '#8fb877'],
        [0.76, dark ? '#141a30' : '#6c9c55'],
      ] as const) {
        pen.fillStyle = shade;
        pen.beginPath();
        pen.moveTo(0, h);
        pen.lineTo(0, h * height);
        pen.bezierCurveTo(w * 0.25, h * (height - 0.16), w * 0.4, h * (height + 0.1), w * 0.62, h * height);
        pen.bezierCurveTo(w * 0.8, h * (height - 0.1), w * 0.9, h * height, w, h * (height - 0.05));
        pen.lineTo(w, h);
        pen.fill();
      }
      for (let i = 0; i < 15; i++) {
        const x = 20 + i * 48;
        const tall = 34 + ((i * 29) % 40);
        pen.fillStyle = dark ? '#0b0f1e' : '#c98d62';
        pen.fillRect(x, h * 0.84 - tall, 34, tall + 60);
        if (dark)
          for (let n = 0; n < 4; n++) {
            pen.fillStyle = '#ffc46b';
            pen.fillRect(x + 6 + (n % 2) * 13, h * 0.84 - tall + 8 + (n >> 1) * 15, 8, 9);
          }
      }
    });

  return {
    group,
    seconds: 1.8,
    show(view) {
      wash = WASHES[view.mood] ?? null;
      const last = view.cards.filter((card) => card.value && card.id !== 'fretta').at(-1)?.id;
      night = wash ? wash.night : last === 'sera' && !read(view, 'fretta');
      // Le letture arrivano in ordine: l'ora che si vede è quella appena guardata.
      asked = read(view, 'fretta');
      hour = wash || last ? (night ? '20:00' : '13:00') : '--:--';
      paintSky(night);
      note.mesh.visible = asked;
      display.draw((pen, w, h) => {
        rounded(pen, 0, 0, w, h, 0, NIGHT);
        pen.fillStyle = night ? ORANGE : LIME;
        pen.textAlign = 'center';
        pen.textBaseline = 'middle';
        mono(pen, 88);
        pen.fillText(hour, w / 2, h / 2 + 4);
      });
      for (const [key, flow] of Object.entries(flows)) flow.mesh.visible = wash?.from === key;
    },
    pose(settle, time) {
      const u = ease(settle);
      const off = !!wash?.trips && settle > 0.72;
      // Il sole sale al suo posto; di sera al posto suo c'è la luna.
      const at = mix(0.25, 1, u) * (night ? 2.3 : 1.35);
      star.group.position.set(-Math.cos(at) * 1.1, 1.05 + Math.sin(at) * 0.95, -0.72);
      star.set(1, night ? 0xdfe6ff : 0xffd45a);
      star.group.scale.setScalar(night ? 0.72 : 1);
      for (const glow of windows) glow.set(night && !off ? 1 : 0);
      oven.set((night || wash?.trips) && !off ? 0.9 : 0);
      const spins = wash && !off ? 1 : 0;
      laundry.rotation.z = spins ? -time * 4.5 : 0;
      laundry.position.y = 0.78 + (spins ? Math.sin(time * 19) * 0.008 : 0);
      for (const flow of Object.values(flows)) {
        if (off) flow.mesh.visible = false;
        else if (flow.mesh.visible) flow.run(time, 0.45);
      }
      const charge = wash?.from === 'battery' ? mix(1, 0, u) : 1;
      notches.set(charge, charge > 0.5 ? GREEN : charge > 0.2 ? AMBER : RED);
      display.mesh.visible = !off;
      note.mesh.scale.setScalar(asked && !wash ? 0.6 + 0.4 * u : 1);
    },
  };
}
