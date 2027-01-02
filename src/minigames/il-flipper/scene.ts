// Il flipper costruito in Officina con quello che c'era: una cassetta di compensato tagliata a macchina, ingranaggi,
// lampadine vere, due palette stampate. Sta su un tavolo dell'Area pausa.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { addBreakRoom } from '../break-room';
import { mergeStill } from '../shell/merge';
import { createStage, painted, scatter } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import {
  BALL,
  BAND,
  BAR,
  BULB,
  FLIPPER,
  GEAR,
  LONG,
  PIVOTS,
  RAILS,
  WIDE,
  lean,
  type Level,
  type Table,
} from './logic';

const MARGIN = 6;
const FOV = 26;
const PITCH = 0.98;
/** Quanto misura un'unità del piano, e quanto è alta la sponda. */
const S = 0.1;
const HIGH = 0.1;
/** Il piano pende verso chi gioca. */
const SLOPE = 0.1;
/** Dove sta il tavolo nella stanza, e a che altezza. */
const PLACE = { x: -0.5, z: 3.5, y: 0.98 };
/** La cassetta esce dal piano di gioco: sotto ci sono le palline di scorta e i due tasti. */
const BOX = { side: 0.6, top: 0.55, bottom: 2.15 };
const DRAIN = -0.95;
const SPARES = 8;

const at = (x: number, y: number, up = 0) => new THREE.Vector3((x - WIDE / 2) * S, up, (LONG / 2 - y) * S);

/** Il disegno sul piano: fondo scuro, righe crema e arancioni a pennello, un cerchio sotto ogni cosa da colpire. */
const board = (level: Level) =>
  painted(1120, 1000, (c) => {
    const px = (x: number) => x * 80;
    const py = (y: number) => (LONG + 0.2 - y) * 80;
    const deep = c.createRadialGradient(560, 380, 60, 560, 480, 760);
    deep.addColorStop(0, '#1f5a5c');
    deep.addColorStop(0.6, '#123c40');
    deep.addColorStop(1, '#0a2428');
    c.fillStyle = deep;
    c.fillRect(0, 0, 1120, 1000);
    c.lineCap = 'round';
    // Gli archi che partono dalle palette: dicono dove va la pallina.
    for (const [r, color, wide] of [
      [7.6, '#f07a1a', 20],
      [7.05, '#f3e6c8', 9],
      [6.65, '#f3e6c8', 4],
    ] as const) {
      c.strokeStyle = color;
      c.lineWidth = wide;
      c.beginPath();
      c.arc(px(7), py(1.4), r * 80, Math.PI * 1.14, Math.PI * 1.86);
      c.stroke();
    }
    c.strokeStyle = 'rgba(243,230,200,0.5)';
    c.lineWidth = 5;
    for (const side of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const [x, y] = [7 + side * (1.5 + i * 0.75), 3 + i * 0.28];
        c.beginPath();
        c.moveTo(px(x - side * 0.28), py(y - 0.3));
        c.lineTo(px(x), py(y + 0.2));
        c.lineTo(px(x + side * 0.28), py(y - 0.3));
        c.stroke();
      }
    // La stella dei denti al centro, come su un pezzo verniciato.
    c.save();
    c.translate(px(7), py(5.4));
    c.globalAlpha = 0.2;
    c.fillStyle = '#f3e6c8';
    c.beginPath();
    for (let i = 0; i < 48; i++) {
      const r = (i % 4 < 2 ? 2.15 : 1.75) * 80;
      c.lineTo(Math.cos((i / 48) * Math.PI * 2) * r, Math.sin((i / 48) * Math.PI * 2) * r);
    }
    c.closePath();
    c.moveTo(90, 0);
    c.arc(0, 0, 90, 0, Math.PI * 2, true);
    c.fill('evenodd');
    c.restore();
    for (const { x, y, ride } of level.bulbs) {
      if (ride) {
        c.strokeStyle = '#06181a';
        c.lineWidth = 22;
        c.beginPath();
        c.moveTo(px(x - ride), py(y));
        c.lineTo(px(x + ride), py(y));
        c.stroke();
        continue;
      }
      c.fillStyle = '#f07a1a';
      c.beginPath();
      for (let i = 0; i < 24; i++) {
        const r = (i % 2 ? 0.74 : 1.02) * 80;
        c.lineTo(px(x) + Math.cos((i / 24) * Math.PI * 2) * r, py(y) + Math.sin((i / 24) * Math.PI * 2) * r);
      }
      c.fill();
    }
    for (const [x, y] of level.gears) {
      c.strokeStyle = '#a8f030';
      c.lineWidth = 8;
      c.beginPath();
      c.arc(px(x), py(y), 1.12 * 80, 0, 7);
      c.stroke();
    }
    // Dove si perde: strisce di pericolo, scritte a pennello.
    for (let i = 0; i < 10; i++) {
      c.fillStyle = i % 2 ? '#15120d' : '#e9a51a';
      c.beginPath();
      c.moveTo(px(4.2) + i * 46, py(-0.15));
      c.lineTo(px(4.2) + i * 46 + 46, py(-0.15));
      c.lineTo(px(4.2) + i * 46 + 22, py(-1));
      c.lineTo(px(4.2) + i * 46 - 24, py(-1));
      c.fill();
    }
    // I graffi di chi ci ha già giocato.
    c.strokeStyle = '#d9efe8';
    for (let i = 0; i < 46; i++) {
      c.globalAlpha = 0.05 + scatter(i) * 0.08;
      c.lineWidth = 1 + scatter(i + 5) * 1.5;
      c.beginPath();
      const [x, y] = [scatter(i + 90) * 1120, scatter(i + 190) * 1000];
      c.moveTo(x, y);
      c.lineTo(x + (scatter(i + 290) - 0.5) * 160, y + scatter(i + 390) * 200);
      c.stroke();
    }
  });

/** Compensato: chiaro, con la venatura larga. */
const ply = () =>
  painted(512, 512, (c) => {
    c.fillStyle = '#c79a63';
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 90; i++) {
      c.strokeStyle = i % 3 ? '#9a6c3b' : '#e0ba86';
      c.globalAlpha = 0.1 + scatter(i) * 0.22;
      c.lineWidth = 1 + scatter(i + 3) * 3;
      const y = scatter(i + 50) * 512;
      c.beginPath();
      c.moveTo(-10, y);
      c.bezierCurveTo(
        150,
        y + 50 * (scatter(i + 8) - 0.5),
        340,
        y - 60 * (scatter(i + 9) - 0.5),
        522,
        y + 14,
      );
      c.stroke();
    }
  });

const halo = () =>
  painted(128, 128, (c) => {
    const soft = c.createRadialGradient(64, 64, 2, 64, 64, 63);
    soft.addColorStop(0, 'rgba(255,214,120,0.95)');
    soft.addColorStop(0.3, 'rgba(255,170,50,0.42)');
    soft.addColorStop(1, 'rgba(255,140,20,0)');
    c.fillStyle = soft;
    c.fillRect(0, 0, 128, 128);
  });
const shade = () =>
  painted(64, 64, (c) => {
    const soft = c.createRadialGradient(32, 32, 4, 32, 32, 31);
    soft.addColorStop(0, 'rgba(0,0,0,0.75)');
    soft.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = soft;
    c.fillRect(0, 0, 64, 64);
  });

function gearShape(teeth: number, outer: number, inner: number): THREE.Shape {
  const shape = new THREE.Shape();
  for (let i = 0; i < teeth; i++)
    for (const [k, r] of [
      [0.02, inner],
      [0.26, outer],
      [0.52, outer],
      [0.76, inner],
    ] as const) {
      const a = ((i + k) / teeth) * Math.PI * 2;
      const [x, y] = [Math.cos(a) * r, Math.sin(a) * r];
      if (i || k > 0.1) shape.lineTo(x, y);
      else shape.moveTo(x, y);
    }
  shape.closePath();
  return shape;
}
/** Una forma stesa sul piano: il suo `y` si allontana da chi gioca. */
const lay = (shape: THREE.Shape, tall: number, bevel: number, smooth = 8) =>
  new THREE.ExtrudeGeometry(shape, {
    depth: tall - bevel * 2,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
    curveSegments: smooth,
  })
    .translate(0, 0, bevel)
    .rotateX(-Math.PI / 2);

function paddle(thin: number): THREE.Shape {
  const [big, small, long] = [(0.36 - thin) * S, (FLIPPER.thick - thin) * S, FLIPPER.long * S];
  const slant = Math.asin((big - small) / long);
  const shape = new THREE.Shape();
  shape.absarc(0, 0, big, Math.PI / 2 - slant, Math.PI * 1.5 + slant, false);
  shape.absarc(long, 0, small, -Math.PI / 2 + slant, Math.PI / 2 - slant, false);
  shape.closePath();
  return shape;
}

export function createFlipperScene(context: ShellContext, level: Level) {
  const stage = createStage(context, true);
  const { scene, camera, mesh, standard, keep } = stage;
  scene.background = new THREE.Color('#171210');
  scene.environmentIntensity = 0.7;
  for (const light of scene.children)
    if (light instanceof THREE.DirectionalLight && light.castShadow) {
      light.position.set(-1.1, 2.6, 0.5);
      light.intensity = 2.3;
      light.color.set('#ffe2bd');
      Object.assign(light.shadow.camera, { left: -1, right: 1, top: 0.9, bottom: -0.9, near: 1, far: 4 });
    }
  const fill = new THREE.DirectionalLight('#ffe9d2', 0.7);
  fill.position.set(0.8, 2, 2.4);
  scene.add(fill);
  const room = new THREE.Group();
  room.position.set(-PLACE.x, -PLACE.y, -PLACE.z);
  scene.add(room);
  const leaveRoom = addBreakRoom(room, context.models);

  const steel = standard('#c5cbce', 0.24, 0.92);
  const black = standard('#17181a', 0.55, 0.1);
  const orange = standard('#f0761c', 0.42);
  const cream = standard('#efe2c4', 0.45);
  const brass = standard('#c8973c', 0.3, 0.85);
  const grain = keep(ply());
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.repeat.set(0.9, 0.9);
  const birch = keep(new THREE.MeshStandardMaterial({ map: grain, roughness: 0.6 }));
  const walnut = keep(new THREE.MeshStandardMaterial({ map: grain, color: '#7a5134', roughness: 0.42 }));

  const table = new THREE.Group();
  scene.add(table);
  mesh(new RoundedBoxGeometry(2.05, 0.06, 1.72, 3, 0.025), walnut, [0, -0.15, 0.06], table);
  for (const x of [-0.92, 0.92])
    for (const z of [-0.68, 0.8])
      mesh(new THREE.CylinderGeometry(0.03, 0.024, 0.8, 12), black, [x, -0.58, z], table);
  mergeStill(table, [], keep);

  const deck = new THREE.Group();
  deck.rotation.x = SLOPE;
  scene.add(deck);
  const still = new THREE.Group();
  deck.add(still);

  // Il piano dipinto, e sopra la cornice: una tavola sola con il campo di gioco ritagliato dentro.
  const field = mesh(
    new THREE.PlaneGeometry(WIDE * S, 12.5 * S).rotateX(-Math.PI / 2),
    keep(new THREE.MeshStandardMaterial({ map: keep(board(level)), roughness: 0.38, metalness: 0.05 })),
    [0, 0, (LONG / 2 - 4.95) * S],
    deck,
  );
  field.castShadow = false;
  const frame = new THREE.Shape();
  const flat = (x: number, y: number) => [(x - WIDE / 2) * S, (y - LONG / 2) * S] as const;
  const corners = [
    flat(-BOX.side, -BOX.bottom),
    flat(WIDE + BOX.side, -BOX.bottom),
    flat(WIDE + BOX.side, LONG + BOX.top),
    flat(-BOX.side, LONG + BOX.top),
  ];
  corners.forEach(([x, y], i) => (i ? frame.lineTo(x, y) : frame.moveTo(x, y)));
  frame.closePath();
  const hole = new THREE.Path();
  const half = RAILS.slice(0, RAILS.length / 2);
  const mouth = half[0]![0];
  const edge: (readonly [number, number])[] = [
    [mouth, DRAIN],
    [half[0]![0], half[0]![1]],
    ...half.map(([, , x, y]) => [x, y] as const),
  ];
  [
    ...edge,
    ...edge
      .slice(0, -1)
      .reverse()
      .map(([x, y]) => [WIDE - x, y] as const),
  ].forEach(([x, y], i) => {
    const [a, b] = flat(x, y);
    if (i) hole.lineTo(a, b);
    else hole.moveTo(a, b);
  });
  hole.closePath();
  frame.holes.push(hole);
  mesh(lay(frame, HIGH, 0.006), birch, [0, -0.005, 0], still);
  mesh(
    new THREE.BoxGeometry((WIDE + BOX.side * 2) * S, 0.09, (LONG + BOX.top + BOX.bottom) * S),
    birch,
    [0, -0.052, ((BOX.bottom - BOX.top) / 2) * S],
    still,
  );
  // Il bordo di gomma arancione lungo le sponde: si vede dove rimbalza.
  for (const [x1, y1, x2, y2] of RAILS) {
    const long = Math.hypot(x2 - x1, y2 - y1) * S;
    const strip = mesh(
      new RoundedBoxGeometry(long + 0.008, 0.022, 0.018, 2, 0.007),
      orange,
      at((x1 + x2) / 2, (y1 + y2) / 2, HIGH).toArray(),
      still,
    );
    strip.rotation.y = Math.atan2(y2 - y1, x2 - x1);
  }
  for (const x of [-0.38, WIDE + 0.38])
    for (const y of [-1.8, 3, 7, 11.3]) {
      const head = mesh(
        new THREE.CylinderGeometry(0.016, 0.016, 0.008, 16),
        steel,
        at(x, y, HIGH).toArray(),
        still,
      );
      head.castShadow = false;
    }
  // Il tubo di rame da cui scende la pallina.
  const copper = standard('#b8693c', 0.3, 0.85);
  const pipe = mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 0.16, 24, 1, true),
    copper,
    at(WIDE / 2, LONG + 0.35, 0.075).toArray(),
    still,
  );
  pipe.rotation.x = Math.PI / 2 - 0.2;
  (pipe.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  mesh(
    new THREE.TorusGeometry(0.052, 0.009, 10, 28),
    brass,
    at(WIDE / 2, LONG - 0.42, 0.062).toArray(),
    still,
  );
  // La vaschetta delle palline di scorta, scavata davanti.
  const few = level.balls < 99;
  if (few)
    mesh(
      new RoundedBoxGeometry((SPARES + 0.6) * 0.085, 0.012, 0.1, 2, 0.005),
      black,
      at(WIDE / 2, -1.62, HIGH - 0.002).toArray(),
      still,
    );
  for (const [x, y] of level.gears) {
    mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.09, 18), steel, at(x, y, 0.045).toArray(), still);
  }

  // I due tasti da sala giochi, davanti: si abbassano insieme alle palette.
  const buttons = [1.55, WIDE - 1.55].map((x) => {
    mesh(
      new THREE.CylinderGeometry(0.088, 0.094, 0.02, 32),
      black,
      at(x, -1.5, HIGH + 0.006).toArray(),
      still,
    );
    return mesh(
      new THREE.CylinderGeometry(0.066, 0.07, 0.045, 32),
      orange,
      at(x, -1.5, HIGH + 0.03).toArray(),
      deck,
    );
  });
  mergeStill(still, [], keep);

  const paddles = PIVOTS.map(({ x, y }, side) => {
    const group = new THREE.Group();
    group.position.copy(at(x, y, 0.016));
    deck.add(group);
    mesh(lay(paddle(0), 0.05, 0.004), black, [0, 0, 0], group);
    mesh(lay(paddle(0.07), 0.066, 0.006), orange, [0, 0, 0], group);
    mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.01, 16), steel, [0, 0.069, 0], group);
    group.rotation.y = lean(side, FLIPPER.rest);
    mergeStill(group, [], keep);
    return group;
  });

  const wheels = level.gears.map(([x, y], i) => {
    const group = new THREE.Group();
    group.position.copy(at(x, y, 0.012));
    deck.add(group);
    mesh(
      lay(gearShape(12, GEAR * S, (GEAR - 0.17) * S), 0.06, 0.005, 2),
      i % 2 ? orange : cream,
      [0, 0, 0],
      group,
    );
    mesh(new THREE.TorusGeometry(0.045, 0.01, 10, 32).rotateX(Math.PI / 2), black, [0, 0.064, 0], group);
    for (let k = 0; k < 5; k++)
      mesh(
        new THREE.CylinderGeometry(0.008, 0.008, 0.004, 12),
        black,
        [Math.cos(k * 1.2566) * 0.026, 0.061, Math.sin(k * 1.2566) * 0.026],
        group,
      );
    mergeStill(group, [], keep);
    return group;
  });

  // Le lampadine: vetro, filo, ghiera di ottone. Accese hanno la luce dentro e l'alone sul piano.
  const dull = keep(
    new THREE.MeshStandardMaterial({
      color: '#d8d3c4',
      roughness: 0.12,
      metalness: 0.1,
      transparent: true,
      opacity: 0.62,
    }),
  );
  const bright = keep(
    new THREE.MeshStandardMaterial({
      color: '#ffdf9a',
      emissive: '#ffb42e',
      emissiveIntensity: 2.1,
      roughness: 0.2,
    }),
  );
  const glow = keep(halo());
  const glass = keep(new THREE.SphereGeometry(BULB * S * 0.86, 24, 18));
  const thread = keep(new THREE.TorusGeometry(0.012, 0.0022, 6, 20, Math.PI));
  const lamps = level.bulbs.map(({ ride, need }) => {
    const group = new THREE.Group();
    deck.add(group);
    const base = new THREE.Group();
    group.add(base);
    if (ride) {
      mesh(new RoundedBoxGeometry(0.13, 0.03, 0.1, 3, 0.01), steel, [0, 0.025, 0], base);
      for (const x of [-0.05, 0.05])
        for (const z of [-0.05, 0.05])
          mesh(
            new THREE.CylinderGeometry(0.016, 0.016, 0.014, 16).rotateX(Math.PI / 2),
            black,
            [x, 0.016, z],
            base,
          );
    }
    const lift = ride ? 0.03 : 0;
    mesh(
      new THREE.TorusGeometry(BULB * S - 0.008, 0.009, 10, 32).rotateX(Math.PI / 2),
      black,
      [0, 0.03 + lift, 0],
      base,
    );
    mesh(new THREE.CylinderGeometry(0.03, 0.036, 0.05, 20), brass, [0, 0.025 + lift, 0], base);
    mesh(thread, black, [0, 0.085 + lift, 0], base);
    mergeStill(base, [], keep);
    const ball = mesh(glass, dull, [0, 0.085 + lift, 0], group);
    const light = new THREE.Sprite(
      keep(
        new THREE.SpriteMaterial({
          map: glow,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
          transparent: true,
        }),
      ),
    );
    light.position.y = 0.1 + lift;
    group.add(light);
    // Il carrellino ha una tacca per ogni colpo che serve.
    const notches =
      need > 1
        ? Array.from({ length: need }, (_, k) =>
            mesh(
              new THREE.CylinderGeometry(0.01, 0.01, 0.006, 14),
              dull,
              [(k - (need - 1) / 2) * 0.036, 0.044, 0.04],
              group,
            ),
          )
        : [];
    return { group, ball, light, notches, pop: 0 };
  });

  const spinner = new THREE.Group();
  if (level.bar) {
    spinner.position.copy(at(level.bar.x, level.bar.y, 0.018));
    deck.add(spinner);
    const rod = new THREE.Shape();
    const [h, r] = [BAR.half * S, BAR.thick * S];
    rod.absarc(h, 0, r, -Math.PI / 2, Math.PI / 2, false);
    rod.absarc(-h, 0, r, Math.PI / 2, Math.PI * 1.5, false);
    rod.closePath();
    mesh(lay(rod, 0.05, 0.005), cream, [0, 0, 0], spinner);
    for (const k of [-0.75, -0.45, 0.45, 0.75])
      mesh(new THREE.BoxGeometry(0.016, 0.003, 0.034), black, [k * h, 0.051, 0], spinner);
    mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.07, 20), steel, [0, 0.035, 0], spinner);
    mergeStill(spinner, [], keep);
  }

  // L'elastico: due tratti fra i pioli, che si piegano dove la pallina lo tocca.
  const elastic: THREE.Mesh[] = [];
  const pegs = [at(4.45, BAND - 0.15, 0.035), at(WIDE - 4.45, BAND - 0.15, 0.035)];
  const pulled = { x: 0, deep: 0 };
  if (level.band) {
    const red = standard('#e23b2a', 0.5);
    for (const peg of pegs)
      mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.075, 14), steel, peg.toArray(), deck);
    for (let i = 0; i < 2; i++)
      elastic.push(mesh(new THREE.CylinderGeometry(0.009, 0.009, 1, 10), red, [0, 0, 0], deck));
  }

  const marble = keep(new THREE.SphereGeometry(BALL * S, 28, 20));
  const mirror = keep(
    new THREE.MeshStandardMaterial({ color: '#eef2f4', roughness: 0.1, metalness: 1, envMapIntensity: 1.5 }),
  );
  const dark = keep(shade());
  const balls = Array.from({ length: level.together }, () => {
    const body = mesh(marble, mirror, [0, BALL * S, 0], deck);
    const blob = mesh(
      new THREE.PlaneGeometry(0.11, 0.11).rotateX(-Math.PI / 2),
      keep(new THREE.MeshBasicMaterial({ map: dark, transparent: true, depthWrite: false })),
      [0, 0.002, 0],
      deck,
    );
    blob.castShadow = blob.receiveShadow = false;
    return { body, blob };
  });
  const spares = Array.from({ length: few ? level.balls : 0 }, (_, i) =>
    mesh(
      marble,
      mirror,
      at(WIDE / 2 + (i - (level.balls - 1) / 2) * 0.85, -1.62, HIGH + 0.03).toArray(),
      deck,
    ),
  );

  const [from, to, knot] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const UP = new THREE.Vector3(0, 1, 0);
  let fitted = '';
  const fit = () => {
    const height = context.canvas.clientHeight || 562;
    const open = context.free();
    const above = open.top + MARGIN;
    const below = Math.max(0, height - open.bottom) + MARGIN;
    const name = `${height} ${above} ${below} ${camera.aspect}`;
    if (name === fitted) return;
    fitted = name;
    const free = Math.max(120, height - above - below);
    const view = Math.max((1.3 * height) / free, 1.7 / camera.aspect);
    const far = view / 2 / Math.tan(THREE.MathUtils.degToRad(FOV) / 2);
    const middle = 0.08 - ((above - below) / 2 / height) * view * 1.18;
    camera.fov = FOV;
    camera.position.set(0, far * Math.sin(PITCH), middle + far * Math.cos(PITCH));
    camera.lookAt(0, 0, middle);
    camera.updateProjectionMatrix();
  };

  return {
    scene,
    camera,
    fit,
    /** Dove sta il tasto di un lato, per la prova guidata. */
    button: (side: number, into: THREE.Vector3) => deck.localToWorld(into.copy(buttons[side]!.position)),
    lamp: (i: number, into: THREE.Vector3) => lamps[i]!.group.getWorldPosition(into),
    /** Una cosa è stata colpita: dà un piccolo salto. */
    knock(kind: 'bulb' | 'gear' | 'band', i: number, x: number): void {
      if (kind === 'bulb') lamps[i]!.pop = 1;
      else if (kind === 'gear') wheels[i]!.userData.pop = 1;
      else {
        pulled.x = (x - WIDE / 2) * S;
        pulled.deep = 1;
      }
    },
    pose(state: Table, up: readonly [boolean, boolean], party: number, time: number, delta: number): void {
      paddles.forEach((group, side) => (group.rotation.y = lean(side, state.angles[side]!)));
      buttons.forEach((cap, side) => {
        const low = HIGH + (up[side] ? 0.014 : 0.03);
        cap.position.y += (low - cap.position.y) * Math.min(1, delta * 30);
      });
      spinner.rotation.y = state.turn;
      wheels.forEach((group, i) => {
        const pop = (group.userData.pop = Math.max(0, ((group.userData.pop as number) || 0) - delta * 5));
        const size = 1 + Math.sin(pop * Math.PI) * 0.16;
        group.scale.set(size, 1, size);
        group.rotation.y += delta * (pop * 9 + 0.15) * (i % 2 ? -1 : 1);
      });
      lamps.forEach((lamp, i) => {
        const { x, y } = state.bulbs[i]!;
        lamp.group.position.copy(at(x, y));
        lamp.pop = Math.max(0, lamp.pop - delta * 4);
        const size = 1 + Math.sin(lamp.pop * Math.PI) * 0.22;
        lamp.group.scale.setScalar(size);
        const hits = state.hits[i]!;
        const full = hits >= level.bulbs[i]!.need;
        // Alla fine si rincorrono, una dopo l'altra.
        const blink = party > 0 ? (Math.sin(time * 14 - i * 1.1) > -0.2 ? 1 : 0.15) : 1;
        const on = full ? blink : lamp.pop * 0.7;
        lamp.ball.material = on > 0.3 ? bright : dull;
        lamp.light.visible = on > 0.02;
        lamp.light.scale.setScalar(0.34 * (0.6 + on * 0.5) + lamp.pop * 0.1);
        lamp.light.material.opacity = on;
        lamp.notches.forEach((notch, k) => (notch.material = k < hits ? bright : dull));
      });
      balls.forEach(({ body, blob }, i) => {
        const ball = state.balls[i];
        body.visible = blob.visible = !!ball;
        if (!ball) return;
        body.position.copy(at(ball.x, ball.y, BALL * S));
        blob.position.copy(at(ball.x + 0.08, ball.y - 0.06, 0.002));
      });
      spares.forEach((ball, i) => (ball.visible = i < state.left));
      if (!elastic.length) return;
      pulled.deep = Math.max(0, pulled.deep - delta * 5);
      const wave = pulled.deep > 0.5 ? pulled.deep : Math.sin(pulled.deep * 18) * pulled.deep * 0.6;
      knot.set(pulled.x, 0.05, pegs[0]!.z + wave * 0.045);
      elastic.forEach((piece, i) => {
        from.copy(pegs[i]!).setY(0.05);
        to.subVectors(knot, from);
        const long = to.length();
        piece.position.copy(from).addScaledVector(to, 0.5);
        piece.scale.y = long;
        piece.quaternion.setFromUnitVectors(UP, to.divideScalar(long));
      });
    },
    dispose() {
      leaveRoom();
      stage.dispose();
    },
  };
}
