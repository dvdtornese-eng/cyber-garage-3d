// I banchi della sala server: l'aria che gira intorno a un armadio, e il server che si ferma di notte.

import * as THREE from 'three';
import { createKit, type Detail } from '../../explorer/kit';
import { createSheet, LIME, NIGHT, ORANGE, rounded, type Pen } from '../paper';
import type { EvidenceView, Hero } from './evidence';
import { createFlow, createGlow, ease, mix } from './moving';
import { dot, line, mono } from './screens';

const COLD = 0x58c6ff;
const HOT = 0xff5a2a;
const GREEN = 0x9be02a;
const read = (view: EvidenceView, id: string) =>
  view.cards.some((card) => card.id === id && card.value !== '');

/** Un termometro alto: la colonna e il numero in cima. */
function thermometer(detail: Detail, x: number, z: number) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  const kit = createKit(1, detail);
  kit.cylinder(0.24, 0.07, 0x2a2622, [0, 0.035, 0], 'rubber', 32);
  kit.box([0.34, 1.34, 0.06], 0xeadfc8, [0, 0.74, -0.03], 'gloss', 0.04);
  for (let i = 0; i < 9; i++)
    kit.box([i % 2 ? 0.05 : 0.09, 0.01, 0.01], 0x2a1d12, [0.11, 0.36 + i * 0.1, 0.005], 'matte', 0);
  kit.add(new THREE.SphereGeometry(0.085, 20, 14), 0xd8dde0, [0, 0.24, 0.02], 'gloss');
  group.add(kit.build('termometro'));
  const fluid = createGlow(new THREE.BoxGeometry(0.05, 1, 0.04).translate(0, 0.5, 0), COLD, [0, 0.26, 0.02]);
  const bulb = createGlow(new THREE.SphereGeometry(0.075, 20, 14), COLD, [0, 0.24, 0.045], 0.4);
  const plate = createSheet(0.5, 0.25, 220, true);
  plate.mesh.position.set(0, 1.52, 0.02);
  group.add(fluid.group, bulb.group, plate.mesh);
  let shown = '';
  return {
    group,
    set(degrees: number | null) {
      const at = degrees ?? 18;
      const color = at > 30 ? HOT : at > 26 ? 0xffa030 : COLD;
      fluid.group.scale.y = ((at - 14) / 30) * 0.95;
      fluid.set(degrees === null ? 0.15 : 0.9, color);
      bulb.set(degrees === null ? 0.15 : 0.9, color);
      const text = degrees === null ? '--' : `${Math.round(at)}°`;
      if (text === shown) return;
      shown = text;
      plate.draw((pen, w, h) => {
        rounded(pen, 0, 0, w, h, 14, NIGHT);
        pen.fillStyle = degrees === null ? '#5d6a44' : at > 30 ? '#ff8a4a' : LIME;
        pen.textAlign = 'center';
        pen.textBaseline = 'middle';
        mono(pen, 92);
        pen.fillText(text, w / 2, h / 2 + 4);
      });
    },
  };
}

const ROWS = 7;
const HOLE = 4;
const ROW = 0.235;
const BASE = 0.24;

export function createAirflow(detail: Detail): Hero {
  const group = new THREE.Group();
  const kit = createKit(1, detail);
  // Il pavimento rialzato, con la grata da cui sale il freddo.
  kit.box([4.7, 0.12, 1.5], 0x39424c, [0, 0.0, -0.2], 'matte', 0.02);
  for (const x of [-1.57, -0.78, 0, 0.78, 1.57])
    kit.box([0.01, 0.004, 1.5], 0x1f262d, [x, 0.062, -0.2], 'matte', 0);
  kit.box([0.74, 0.02, 0.9], 0x1a2026, [-1.18, 0.065, -0.2], 'metal', 0);
  for (let i = 0; i < 9; i++)
    kit.box([0.72, 0.02, 0.04], 0x8fb0c4, [-1.18, 0.075, -0.58 + i * 0.095], 'brushed', 0);
  // L'armadio visto di fianco, senza la parete: si guarda l'aria passare.
  const [w, top] = [1.3, BASE + ROWS * ROW];
  kit.box([w + 0.16, 0.14, 1], 0x1b2026, [0, 0.14, -0.35], 'gloss', 0.02);
  kit.box([w + 0.16, 0.1, 1], 0x1b2026, [0, top + 0.08, -0.35], 'gloss', 0.02);
  kit.box([w, top - 0.1, 0.05], 0x10151a, [0, top / 2 + 0.1, -0.83], 'matte', 0);
  for (const x of [-w / 2 - 0.04, w / 2 + 0.04])
    for (const z of [-0.82, 0.1])
      kit.box([0.07, top - 0.06, 0.07], 0x2c343c, [x, top / 2 + 0.1, z], 'brushed', 0.01);
  for (let row = 0; row < ROWS; row++) {
    const y = BASE + (row + 0.5) * ROW;
    for (const z of [-0.8, 0.09]) kit.box([w, 0.02, 0.03], 0x4a545e, [0, y - ROW / 2, z], 'metal', 0);
    if (row === HOLE) continue;
    kit.box([w - 0.06, ROW * 0.78, 0.8], 0x59646f, [0, y, -0.37], 'brushed', 0.012);
    kit.box([0.02, ROW * 0.7, 0.74], 0x12171c, [-w / 2 + 0.02, y, -0.37], 'rubber', 0);
    // Sul fianco: le feritoie e la targhetta.
    for (let i = 0; i < 9; i++)
      kit.box([0.035, ROW * 0.42, 0.01], 0x1a2026, [-0.1 + i * 0.07, y, 0.035], 'matte', 0);
    kit.box([0.2, ROW * 0.36, 0.01], row % 2 ? 0xe8740c : 0xc9ced4, [-0.38, y, 0.036], 'matte', 0);
  }
  // Il camino che porta via il caldo.
  kit.box([0.9, 0.12, 0.9], 0x8d9094, [1.3, 2.42, -0.35], 'brushed', 0.02);
  kit.box([0.62, 0.3, 0.62], 0x8d9094, [1.3, 2.6, -0.35], 'brushed', 0.02);
  for (let i = 0; i < 6; i++)
    kit.box([0.78, 0.02, 0.06], 0x22282e, [1.3, 2.35, -0.66 + i * 0.125], 'metal', 0);
  group.add(kit.build('armadio'));

  const leds = Array.from({ length: ROWS }, (_, row) =>
    createGlow(
      new THREE.BoxGeometry(0.05, 0.05, 0.02),
      GREEN,
      [-0.56, BASE + (row + 0.5) * ROW, 0.045],
      0.22,
    ),
  ).filter((_, row) => row !== HOLE);
  const front = thermometer(detail, -2.02, 0.1);
  const back = thermometer(detail, 2.02, 0.1);
  group.add(front.group, back.group, ...leds.map((led) => led.group));

  // Il pannello che chiude il buco, la coperta, il ventilatore.
  const hole = BASE + (HOLE + 0.5) * ROW;
  const plug = createKit(1, detail);
  plug.box([0.05, ROW * 0.94, 0.92], 0xb8ff3a, [0, 0, 0], 'gloss', 0.01);
  plug.box([w - 0.1, ROW * 0.8, 0.84], 0x39424c, [w / 2, 0, 0], 'matte', 0.01);
  const panel = plug.build('pannello');
  const cloth = createKit(1, detail);
  const fold = new THREE.PlaneGeometry(1, 1.75, 24, 20);
  const points = fold.getAttribute('position');
  for (let i = 0; i < points.count; i++) {
    const [x, y] = [points.getX(i), points.getY(i)];
    points.setZ(i, Math.sin(x * 17 + y * 2) * 0.035 * (1 - y * 0.4) + Math.max(0, y - 0.72) * 0.9);
  }
  fold.computeVertexNormals();
  fold.rotateY(-Math.PI / 2 + 0.5);
  cloth.add(fold, 0xc8412f, [0, 0, 0], 'matte');
  const blanket = cloth.build('coperta');
  blanket.traverse((node) => {
    if ((node as THREE.Mesh).isMesh)
      ((node as THREE.Mesh).material as THREE.Material).side = THREE.DoubleSide;
  });
  blanket.position.set(-0.86, 1.1, -0.1);
  const stand = createKit(1, detail);
  stand.cylinder(0.26, 0.06, 0x2a2622, [0, 0.09, 0], 'rubber', 28);
  stand.cylinder(0.035, 0.9, 0xb9bcc0, [0, 0.5, 0], 'metal', 14);
  for (const r of [0.16, 0.28, 0.38]) {
    const cage = new THREE.TorusGeometry(r, 0.01, 8, 32);
    cage.rotateY(Math.PI / 2);
    stand.add(cage, 0xd6d9dc, [-0.14, 1.12, 0], 'metal');
  }
  const fan = stand.build('ventilatore');
  const blades = createKit(1, detail);
  blades.cylinder(0.05, 0.08, 0xe8740c, [0, 0, 0], 'gloss', 16);
  for (let i = 0; i < 3; i++) {
    blades.place(
      new THREE.Matrix4()
        .makeRotationY((i * Math.PI * 2) / 3)
        .multiply(new THREE.Matrix4().makeRotationX(0.35)),
    );
    blades.box([0.3, 0.015, 0.17], 0xe8740c, [0.2, 0, 0], 'gloss', 0.006);
  }
  blades.place(null);
  const rotor = blades.build('pale');
  const hub = new THREE.Group();
  hub.rotation.z = Math.PI / 2;
  hub.position.set(-0.08, 1.12, 0);
  hub.add(rotor);
  fan.add(hub);
  fan.position.set(1.42, 0, 0.1);
  group.add(panel, blanket, fan);

  const through = (row: number, color: number) => {
    const y = BASE + (row + 0.5) * ROW;
    return createFlow(
      [
        [-1.05, y, 0.16],
        [-0.4, y, 0.16],
        [0.4, y, 0.16],
        [1, y, 0.16],
        [1.3, y + 0.25, 0.1],
        [1.3, 2.3, -0.1],
      ],
      color,
      7,
      0.052,
    );
  };
  const rise = [-1.34, -1.04].map((x, i) =>
    createFlow(
      [
        [x, 0.1, 0.05],
        [x + 0.05, 0.5 + i * 0.5, 0.1],
        [x + 0.35, 0.72 + i * 0.52, 0.15],
      ],
      COLD,
      5,
      0.06,
    ),
  );
  const pass = [through(1, HOT), through(3, HOT), through(6, HOT)];
  // Il caldo che torna davanti passando dal buco.
  const loop = createFlow(
    [
      [1.05, 1.9, 0.18],
      [1.12, hole + 0.1, 0.2],
      [0.6, hole, 0.1],
      [-0.6, hole, 0.1],
      [-1.05, hole - 0.02, 0.18],
      [-1.1, hole - 0.5, 0.2],
      [-0.72, hole - 0.72, 0.2],
    ],
    0xffa030,
    12,
    0.072,
  );
  const outside = createFlow(
    [
      [-2.3, 0.6, 0.55],
      [-1.7, 0.75, 0.5],
      [-1.15, 0.9, 0.3],
      [-0.75, 0.95, 0.2],
    ],
    HOT,
    7,
    0.085,
  );
  group.add(...[...rise, ...pass, loop, outside].map((flow) => flow.mesh));

  let view: EvidenceView | null = null;
  return {
    group,
    seconds: 1.7,
    show(next) {
      view = next;
      const fixed = next.mood === 'pannello';
      panel.visible = fixed;
      blanket.visible = next.mood === 'coperta';
      fan.visible = next.mood === 'ventola';
      outside.mesh.visible = next.mood === 'porta';
      loop.mesh.visible = !fixed && (read(next, 'vuoto') || next.right !== null);
      for (const flow of rise) flow.mesh.visible = next.mood !== 'coperta';
      for (const flow of pass) flow.mesh.visible = next.mood !== 'coperta' && (read(next, 'dietro') || fixed);
    },
    pose(settle, time) {
      if (!view) return;
      const u = ease(settle);
      const { mood } = view;
      const start = read(view, 'davanti') ? 34 : null;
      const ends: Record<string, number> = { pannello: 21, porta: 36, ventola: 38, coperta: 41 };
      const end = ends[mood];
      front.set(end === undefined ? start : mix(34, end, u));
      back.set(read(view, 'dietro') || end !== undefined ? (mood === 'coperta' ? mix(40, 43, u) : 40) : null);
      panel.position.set(mix(-1.4, -0.69, u), hole, mix(0.5, -0.36, u));
      blanket.position.y = mix(2.1, 1.1, u);
      rotor.rotation.y = time * 16;
      const good = mood === 'pannello' && settle > 0.5;
      const bad = mood !== 'pannello' && view.right === false;
      for (const [i, led] of leds.entries())
        led.set(0.75 + 0.25 * Math.sin(time * (good ? 3 : 7) + i * 1.9), good ? GREEN : bad ? HOT : 0xffa030);
      for (const flow of rise) flow.run(time, 0.5);
      for (const flow of pass) flow.run(time, 0.32);
      loop.run(time, mood === 'ventola' ? 0.55 : 0.26);
      outside.run(time, 0.4);
    },
  };
}

// ---------------------------------------------------------------- la notte del guasto

/** La pagina del sito: intera, vuota, a metà. */
function paintSite(pen: Pen, w: number, h: number, mood: string, known: boolean): void {
  rounded(pen, 0, 0, w, h, 0, NIGHT);
  if (!known) {
    for (let i = 0; i < 3; i++) dot(pen, w / 2 - 40 + i * 40, h / 2, 9, '#3c4636');
    return;
  }
  const good = mood === 'ripristina';
  rounded(pen, 24, 22, w - 48, h - 44, 16, good ? '#f3e7c9' : '#1d231a');
  rounded(pen, 24, 22, w - 48, 50, 16, good ? '#e8740c' : '#2c3324');
  for (let i = 0; i < 3; i++) dot(pen, 56 + i * 30, 47, 8, good ? '#f3e7c9' : '#5d6a44');
  if (good) {
    // Il Garage di nuovo in rete: l'insegna, una foto, le righe.
    rounded(pen, 50, 96, 230, 160, 10, '#2f6f7a');
    pen.fillStyle = '#ffd45a';
    pen.beginPath();
    pen.moveTo(74, 236);
    pen.lineTo(134, 150);
    pen.lineTo(176, 206);
    pen.lineTo(206, 172);
    pen.lineTo(256, 236);
    pen.fill();
    dot(pen, 226, 130, 17, '#ffd45a');
    for (let i = 0; i < 5; i++)
      rounded(pen, 310, 104 + i * 32, [210, 180, 204, 150, 90][i]!, 15, 7, i ? '#b79a72' : '#2a1d12');
    line(pen, 20, '#5f9a14', [w - 150, h - 88], [w - 120, h - 60], [w - 66, h - 122]);
    return;
  }
  const [x, y] = [w / 2, h / 2 + 24];
  if (mood === 'riavvia') {
    pen.strokeStyle = ORANGE;
    pen.lineWidth = 18;
    pen.lineCap = 'round';
    pen.beginPath();
    pen.arc(x, y, 62, -0.6, 4.4);
    pen.stroke();
    line(pen, 18, ORANGE, [x + 22, y - 84], [x + 52, y - 36], [x + 82, y - 82]);
  } else if (mood === 'sovrascrivi') {
    rounded(pen, 90, y - 30, w - 180, 60, 12, '#3a2c20');
    rounded(pen, 98, y - 22, (w - 196) * 0.48, 44, 8, ORANGE);
    line(pen, 9, NIGHT, [x - 6, y - 34], [x + 12, y - 10], [x - 10, y + 8], [x + 8, y + 34]);
  } else {
    // Una pagina strappata.
    pen.fillStyle = '#8c8a7c';
    pen.beginPath();
    for (const [i, [px, py]] of [
      [-58, -76],
      [30, -76],
      [58, -48],
      [58, 2],
      [34, -14],
      [10, 12],
      [-16, -10],
      [-38, 10],
      [-58, -4],
    ].entries())
      if (i) pen.lineTo(x + px!, y + py!);
      else pen.moveTo(x + px!, y + py!);
    pen.fill();
    pen.beginPath();
    for (const [i, [px, py]] of [
      [-58, 22],
      [-38, 36],
      [-16, 16],
      [10, 38],
      [34, 12],
      [58, 28],
      [58, 84],
      [-58, 84],
    ].entries())
      if (i) pen.lineTo(x + px!, y + py!);
      else pen.moveTo(x + px!, y + py!);
    pen.fill();
  }
}

/** Un disco nel suo cassettino, con la maniglia. */
function caddy(detail: Detail, color: number): THREE.Group {
  const kit = createKit(1, detail);
  kit.box([0.36, 0.5, 0.62], 0x8d9399, [0, 0, -0.34], 'brushed', 0.015);
  kit.box([0.4, 0.54, 0.05], 0x23282d, [0, 0, 0], 'gloss', 0.015);
  for (let i = 0; i < 6; i++)
    kit.box([0.22, 0.02, 0.02], 0x0c0f12, [-0.02, 0.17 - i * 0.05, 0.025], 'matte', 0);
  kit.box([0.28, 0.07, 0.05], color, [0, -0.19, 0.045], 'gloss', 0.015);
  return kit.build('disco');
}

export function createFault(detail: Detail): Hero {
  const group = new THREE.Group();
  const kit = createKit(1, detail);
  // Il server, aperto davanti: sei posti per i dischi.
  const [X, Y, W] = [-0.35, 0.46, 2.84];
  for (const y of [0.1, 0.84]) kit.box([W, 0.08, 1.02], 0x2c343c, [X, y, -0.55], 'brushed', 0.02);
  for (const x of [X - W / 2, X + W / 2])
    kit.box([0.08, 0.82, 1.02], 0x2c343c, [x, Y + 0.01, -0.55], 'brushed', 0.02);
  kit.box([W, 0.72, 0.04], 0x0c0f12, [X, Y, -0.98], 'matte', 0);
  for (const x of [X - W / 2 - 0.1, X + W / 2 + 0.1]) {
    kit.box([0.14, 0.82, 0.06], 0x59646f, [x, Y, -0.06], 'brushed', 0.02);
    for (const y of [0.18, 0.74]) kit.cylinder(0.03, 0.02, 0xc9ced4, [x, y, -0.02], 'metal', 12);
  }
  kit.box([W + 0.3, 0.06, 1.1], 0x1b2026, [X, 0.03, -0.55], 'rubber', 0.02);
  // Lo schermo, appoggiato sopra.
  kit.box([1.96, 1.3, 0.09], 0x22282e, [X, 1.66, -0.62], 'gloss', 0.05);
  kit.box([0.2, 0.2, 0.1], 0x22282e, [X, 0.98, -0.66], 'metal', 0.02);
  kit.box([0.8, 0.04, 0.46], 0x22282e, [X, 0.9, -0.6], 'metal', 0.015);
  // La tazza di tè di Irene.
  kit.lathe(
    [
      [0, 0],
      [0.14, 0],
      [0.17, 0.04],
      [0.17, 0.3],
      [0.15, 0.3],
      [0.14, 0.05],
      [0, 0.05],
    ],
    0x2f8f83,
    [-2.16, 0, 0.3],
    'gloss',
    32,
  );
  kit.cylinder(0.145, 0.01, 0x9a5a1c, [-2.16, 0.25, 0.3], 'gloss', 28);
  kit.tube(
    [
      [-2.0, 0.24, 0.3],
      [-1.88, 0.21, 0.3],
      [-1.88, 0.1, 0.3],
      [-2.0, 0.07, 0.3],
    ],
    0.022,
    0x2f8f83,
    'gloss',
  );
  // La valigetta con la copia di ieri.
  kit.box([0.92, 0.3, 0.74], 0xe8740c, [1.78, 0.15, 0.05], 'gloss', 0.06);
  kit.box([0.78, 0.04, 0.6], 0x1a1714, [1.78, 0.3, 0.05], 'rubber', 0.02);
  kit.box([0.44, 0.03, 0.42], 0x0c0a08, [1.78, 0.315, 0.05], 'rubber', 0.01);
  for (const x of [1.5, 2.06]) kit.box([0.1, 0.12, 0.04], 0xd6d9dc, [x, 0.2, 0.43], 'metal', 0.01);
  group.add(kit.build('server'));
  const lidKit = createKit(1, detail);
  lidKit.box([0.92, 0.16, 0.74], 0xe8740c, [0, 0.08, 0.37], 'gloss', 0.06);
  lidKit.box([0.78, 0.03, 0.6], 0x1a1714, [0, 0.005, 0.37], 'rubber', 0.02);
  lidKit.box([0.3, 0.04, 0.05], 0x2a2622, [0, 0.1, 0.77], 'rubber', 0.02);
  const lid = lidKit.build('coperchio');
  lid.position.set(1.78, 0.31, -0.32);
  group.add(lid);

  const screen = createSheet(1.8, 1.14, 640, true);
  screen.mesh.position.set(X, 1.66, -0.57);
  group.add(screen.mesh);

  const bays = Array.from({ length: 6 }, (_, i) => X + (i - 2.5) * 0.45);
  const SICK = 3;
  const lights = bays.map((x) =>
    createGlow(new THREE.BoxGeometry(0.07, 0.05, 0.02), GREEN, [x + 0.1, 0.71, 0.0], 0.26),
  );
  bays.forEach((x, i) => {
    if (i === SICK) return;
    const disk = caddy(detail, 0x59646f);
    disk.position.set(x, Y, -0.03);
    group.add(disk);
  });
  const sick = caddy(detail, 0xc8412f);
  const fresh = caddy(detail, 0xb8ff3a);
  const copy = caddy(detail, 0x8fbf2a);
  copy.scale.setScalar(0.72);
  const saved = createGlow(new THREE.BoxGeometry(0.1, 0.02, 0.06), GREEN, [2.1, 0.33, 0.32], 0.4);
  group.add(sick, fresh, copy, saved.group, ...lights.map((light) => light.group));

  let view: EvidenceView | null = null;
  return {
    group,
    seconds: 1.5,
    show(next) {
      view = next;
      screen.draw((pen, w, h) => paintSite(pen, w, h, next.mood, read(next, 'stato') || next.right !== null));
      fresh.visible = next.mood === 'ripristina';
    },
    pose(settle, time) {
      if (!view) return;
      const u = ease(settle);
      const { mood } = view;
      const found = read(view, 'disco');
      const latest = view.cards.filter((card) => card.value).at(-1)?.id;
      const x = bays[SICK]!;
      const pulled = mood === 'ripristina' ? 1 : found ? (latest === 'disco' && mood === 'start' ? u : 1) : 0;
      if (mood === 'ripristina') {
        // Il malato esce e si posa sul banco, quello nuovo entra al suo posto.
        const out = Math.min(1, u * 2);
        const into = Math.max(0, u * 2 - 1);
        sick.position.set(mix(x, x - 0.05, out), mix(Y, 0.28, out), mix(0.25, 0.95, out));
        sick.rotation.set(-1.35 * out, 0.35 * out, 0);
        fresh.position.set(x, Y, mix(1.1, -0.03, into));
        fresh.visible = u > 0.45;
      } else {
        sick.position.set(x, Y, mix(-0.03, 0.25, pulled));
        sick.rotation.set(0, 0, mood === 'riavvia' && settle < 1 ? Math.sin(time * 55) * 0.02 : 0);
      }
      const healed = mood === 'ripristina' && u > 0.9;
      lights.forEach((light, i) => {
        if (i !== SICK || healed) light.set(0.7 + 0.3 * Math.sin(time * 4 + i * 1.3), GREEN);
        else if (mood === 'ripristina') light.set(0);
        else light.set(found || view!.right !== null ? 0.5 + 0.5 * Math.sign(Math.sin(time * 8)) : 0.35, HOT);
      });
      const open = read(view, 'copia') || view.right !== null;
      const lifted = open ? (latest === 'copia' && mood === 'start' ? u : 1) : 0;
      lid.rotation.x = -1.95 * lifted;
      const lost = mood === 'unica' || mood === 'sovrascrivi';
      copy.visible = open && !(mood === 'unica' && settle > 0.5);
      copy.position.set(1.78, mix(0.38, 0.5, mood === 'unica' ? u : 0), 0.3);
      copy.rotation.x = -Math.PI / 2;
      if (mood === 'unica') copy.scale.setScalar(0.72 * Math.max(0.01, 1 - u * 1.6));
      else copy.scale.setScalar(0.72);
      saved.set(open ? 0.9 : 0, lost ? HOT : GREEN);
    },
  };
}
