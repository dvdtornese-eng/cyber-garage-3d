// Isole di legno e ottone sospese nella luce, con mezzi ponti di corda e un robottino di latta. La telecamera sta molto
// lontano: così due capi distanti fra loro si toccano davvero, sullo schermo, dal punto di vista giusto.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mergeStill } from '../shell/merge';
import { createStage, painted, scatter } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import { across, HALF, ISLAND, toward, type Spot, type View, type World } from './logic';

/** Quanto sta lontana la telecamera, e quanti metri di mondo devono stare nella parte libera dello schermo. */
const FAR = 34;
const FRAME = { near: 1.5, side: 2.3 };
/** Pixel lasciati vuoti fra la scena e le scritte del guscio. */
const MARGIN = 10;
const SKY = 2;
const WIDTH = 0.17;
/** Una stoffa per ponte: i due capi dello stesso ponte hanno la stessa. */
const CLOTH = ['#d9592b', '#e0b13a', '#3f8f86', '#a8442f', '#7b6bb0'];

/** Il cielo del visore: luce chiara in alto, foschia calda in basso, nuvole morbide. Si ripete girando. */
const sky = () => {
  const map = painted(2048, 1024, (c) => {
    const air = c.createLinearGradient(0, 0, 0, 1024);
    air.addColorStop(0, '#5f9fb4');
    air.addColorStop(0.42, '#a9cdcb');
    air.addColorStop(0.68, '#efdcb9');
    air.addColorStop(1, '#d99f6b');
    c.fillStyle = air;
    c.fillRect(0, 0, 2048, 1024);
    const puff = (x: number, y: number, r: number, color: string, alpha: number) => {
      for (const at of [x - 2048, x, x + 2048]) {
        if (at < -r || at > 2048 + r) continue;
        const soft = c.createRadialGradient(at, y, 0, at, y, r);
        soft.addColorStop(0, `rgba(${color},${alpha})`);
        soft.addColorStop(0.5, `rgba(${color},${alpha * 0.5})`);
        soft.addColorStop(1, `rgba(${color},0)`);
        c.fillStyle = soft;
        c.fillRect(at - r, y - r, r * 2, r * 2);
      }
    };
    for (let bank = 0; bank < 15; bank++) {
      const low = bank > 7;
      const x = scatter(bank) * 2048;
      const y = low ? 800 + scatter(bank + 20) * 190 : 300 + scatter(bank + 20) * 330;
      const size = (low ? 250 : 120) * (0.7 + scatter(bank + 40) * 0.7);
      for (let i = 0; i < 26; i++) {
        const along = (scatter(bank * 31 + i) - 0.5) * 2;
        const up = scatter(bank * 17 + i + 300) * (1 - along * along);
        const r = size * (0.24 + scatter(bank * 7 + i + 600) * 0.3);
        puff(x + along * size * 1.5, y + size * 0.1, r, '196,150,118', 0.1);
        puff(x + along * size * 1.5, y - up * size * 0.55, r, '255,246,228', 0.34);
      }
    }
  });
  map.wrapS = THREE.RepeatWrapping;
  map.repeat.x = 1 / SKY;
  return map;
};

const planks = () =>
  painted(256, 256, (c) => {
    for (let i = 0; i < 6; i++) {
      const light = 46 + scatter(i) * 12;
      c.fillStyle = `hsl(28 44% ${light}%)`;
      c.fillRect(0, i * 43, 256, 43);
      for (let k = 0; k < 15; k++) {
        c.fillStyle = `hsla(24 50% ${light - 20}% / 0.3)`;
        c.fillRect(scatter(i * 40 + k) * 200, i * 43 + scatter(i * 9 + k) * 42, 40 + scatter(k) * 90, 1.4);
      }
      c.fillStyle = 'rgba(44,24,12,0.85)';
      c.fillRect(0, i * 43, 256, 3);
    }
  });

const earth = () =>
  painted(256, 256, (c) => {
    const down = c.createLinearGradient(0, 0, 0, 256);
    down.addColorStop(0, '#5a7a34');
    down.addColorStop(0.13, '#7d6240');
    down.addColorStop(1, '#8f765c');
    c.fillStyle = down;
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) {
      const s = 2 + scatter(i) * 9;
      c.fillStyle = scatter(i + 50) > 0.5 ? 'rgba(52,34,20,0.24)' : 'rgba(206,182,148,0.2)';
      c.fillRect(scatter(i + 100) * 256, 24 + scatter(i + 900) * 232, s, s * 0.6);
    }
  });

/** Un ciuffo di foglie disegnate, ritagliato: gli alberi sono fatti di questi, non di palle. */
const leaves = () =>
  painted(128, 128, (c) => {
    c.clearRect(0, 0, 128, 128);
    for (let i = 0; i < 34; i++) {
      const a = scatter(i) * Math.PI * 2;
      const r = Math.sqrt(scatter(i + 70)) * 48;
      c.save();
      c.translate(64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
      c.rotate(a + scatter(i + 9));
      c.fillStyle = `hsl(${78 + scatter(i + 30) * 26} 46% ${26 + scatter(i + 60) * 22}%)`;
      c.beginPath();
      c.ellipse(0, 0, 13, 5.5, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
  });

export function createBridgeScene(context: ShellContext, world: World) {
  const stage = createStage(context, true);
  const { scene, camera, mesh, standard, keep } = stage;
  const heaven = keep(sky());
  scene.background = heaven;
  scene.environmentIntensity = 0.75;
  for (const light of scene.children)
    if (light instanceof THREE.HemisphereLight) {
      light.color.set('#dff0f2');
      light.groundColor.set('#c98f5c');
      light.intensity = 1.25;
    }

  const wood = keep(new THREE.MeshStandardMaterial({ map: keep(planks()), roughness: 0.7 }));
  const beam = standard('#6b4427', 0.75);
  const rock = keep(new THREE.MeshStandardMaterial({ map: keep(earth()), roughness: 0.95 }));
  const brass = standard('#c89243', 0.32, 0.9);
  const steel = standard('#59626a', 0.4, 0.85);
  const rope = standard('#d8c195', 0.9);
  const leaf = keep(
    new THREE.MeshStandardMaterial({
      map: keep(leaves()),
      alphaTest: 0.5,
      roughness: 0.85,
      side: THREE.DoubleSide,
    }),
  );

  /** Il mondo gira intorno a `pivot`, che è il centro del ponte da unire. */
  const turning = new THREE.Group();
  const ground = new THREE.Group();
  turning.add(ground);
  scene.add(turning);

  const tube = (points: readonly Spot[], radius: number, material: THREE.Material, parent: THREE.Object3D) =>
    mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))),
        points.length * 3,
        radius,
        5,
      ),
      material,
      [0, 0, 0],
      parent,
    );

  /** Una chioma: tante foglie ritagliate intorno a un centro. */
  function crown(parent: THREE.Object3D, at: Spot, size: number, count: number, seed: number): void {
    const cards: THREE.BufferGeometry[] = [];
    const pose = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const up = scatter(seed + i) * 2 - 1;
      const a = scatter(seed + i + 200) * Math.PI * 2;
      const r = size * (0.45 + scatter(seed + i + 400) * 0.5);
      const flat = Math.sqrt(1 - up * up);
      pose.position.set(Math.cos(a) * flat * r, up * r * 0.8, Math.sin(a) * flat * r);
      pose.rotation.set(scatter(i + seed) * 3, a, scatter(i + seed + 9) * 3);
      pose.updateMatrix();
      const card = new THREE.PlaneGeometry(size * 1.1, size * 1.1).applyMatrix4(pose.matrix);
      // La luce la prende come se fosse una palla piena: niente foglie nere.
      const normal = card.attributes.normal!;
      for (let k = 0; k < 4; k++) normal.setXYZ(k, Math.cos(a) * flat, up * 0.7 + 0.5, Math.sin(a) * flat);
      cards.push(card);
    }
    const merged = mergeGeometries(cards);
    for (const card of cards) card.dispose();
    mesh(merged, leaf, at, parent);
  }

  const bell = new THREE.Group();

  /** Ciò che sta su un'isola: niente due uguali, e sempre lontano da dove si cammina. */
  function furnish(island: THREE.Group, index: number): void {
    const last = index === world.islands.length - 1;
    if (last) {
      // L'arrivo: un arco di legno con la campana.
      for (const z of [-0.085, 0.085])
        mesh(new RoundedBoxGeometry(0.026, 0.3, 0.026, 2, 0.006), beam, [0, 0.15, z], island);
      mesh(new RoundedBoxGeometry(0.036, 0.026, 0.24, 2, 0.008), beam, [0, 0.305, 0], island);
      bell.position.set(0, 0.29, 0);
      island.add(bell);
      const shape = [
        [0.001, 0],
        [0.02, -0.004],
        [0.032, -0.03],
        [0.038, -0.07],
        [0.056, -0.096],
        [0.05, -0.096],
      ].map(([x, y]) => new THREE.Vector2(x, y));
      mesh(new THREE.LatheGeometry(shape, 20), brass, [0, 0, 0], bell);
      mesh(new THREE.SphereGeometry(0.014, 10, 8), steel, [0, -0.1, 0], bell);
      return;
    }
    const kind = index % 4;
    if (kind === 0) {
      tube(
        [
          [0, 0, 0],
          [0.012, 0.09, 0.006],
          [-0.006, 0.19, 0],
        ],
        0.014,
        beam,
        island,
      );
      crown(island, [0, 0.26, 0], 0.105, 64, 5 + index);
    } else if (kind === 1) {
      mesh(new RoundedBoxGeometry(0.1, 0.085, 0.1, 2, 0.008), wood, [0, 0.043, 0], island);
      mesh(
        new RoundedBoxGeometry(0.07, 0.06, 0.07, 2, 0.006),
        wood,
        [0.005, 0.115, 0.008],
        island,
      ).rotation.y = 0.5;
      mesh(new THREE.TorusGeometry(0.034, 0.008, 6, 18), rope, [0.005, 0.153, 0.008], island).rotation.x =
        Math.PI / 2;
    } else if (kind === 2) {
      for (let leg = 0; leg < 3; leg++) {
        const a = (leg / 3) * Math.PI * 2;
        tube(
          [
            [0, 0.13, 0],
            [Math.cos(a) * 0.055, 0, Math.sin(a) * 0.055],
          ],
          0.006,
          beam,
          island,
        );
      }
      const tubeAt = mesh(new THREE.CylinderGeometry(0.022, 0.016, 0.17, 16), brass, [0, 0.155, 0], island);
      tubeAt.rotation.z = -1.05;
      const ring = mesh(new THREE.TorusGeometry(0.022, 0.004, 6, 18), steel, [0.073, 0.197, 0], island);
      ring.rotation.set(0, Math.PI / 2, 0.5);
    } else {
      mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.11, 18), wood, [0, 0.055, 0], island);
      for (const y of [0.024, 0.088])
        mesh(new THREE.TorusGeometry(0.047, 0.005, 6, 22), steel, [0, y, 0], island).rotation.x = Math.PI / 2;
      crown(island, [0, 0.135, 0], 0.05, 22, 40 + index);
    }
  }

  world.islands.forEach((at, index) => {
    const island = new THREE.Group();
    island.position.set(...at);
    ground.add(island);
    mesh(new THREE.CylinderGeometry(ISLAND, ISLAND * 0.97, 0.045, 30), wood, [0, -0.0225, 0], island);
    mesh(new THREE.TorusGeometry(ISLAND, 0.011, 8, 40), brass, [0, -0.012, 0], island).rotation.x =
      Math.PI / 2;
    // Sotto, la terra che pende: un cono mosso, con le radici.
    const under = new THREE.LatheGeometry(
      [
        [0.285, -0.04],
        [0.275, -0.08],
        [0.22, -0.14],
        [0.17, -0.2],
        [0.1, -0.27],
        [0.05, -0.34],
        [0.001, -0.38],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
      22,
    );
    const spot = under.attributes.position!;
    for (let i = 0; i < spot.count; i++) {
      const [x, y, z] = [spot.getX(i), spot.getY(i), spot.getZ(i)];
      const a = Math.atan2(z, x);
      const rough = 1 + (Math.sin(a * 3 + index * 2 + y * 9) + Math.sin(a * 7 - y * 31 + index)) * 0.08;
      spot.setXYZ(i, x * rough, y * (1 + Math.sin(a * 2 + index) * 0.12), z * rough);
    }
    under.computeVertexNormals();
    mesh(under, rock, [0, 0, 0], island);
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + index;
      const r = 0.12 + scatter(i + index * 5) * 0.1;
      const long = 0.16 + scatter(i * 3 + index) * 0.16;
      tube(
        [
          [Math.cos(a) * r, -0.14, Math.sin(a) * r],
          [Math.cos(a) * r * 1.15, -0.16 - long * 0.5, Math.sin(a) * r * 1.1],
          [Math.cos(a) * r * 0.9, -0.14 - long, Math.sin(a) * r],
        ],
        0.004,
        beam,
        island,
      );
    }
    for (let i = 0; i < 3; i++) {
      const a = index + i * 2.3;
      crown(island, [Math.cos(a) * 0.265, -0.05, Math.sin(a) * 0.265], 0.045, 7, index * 9 + i * 3);
    }

    // I lati da cui si passa restano liberi, e all'inizio niente copre il robottino.
    const [front, , side] = toward(world.start);
    const ways: Spot[] = [];
    const [out, back] = [world.bridges[index], world.bridges[index - 1]];
    if (out) ways.push(across(out.view));
    if (back) ways.push(across(back.view).map((v) => -v) as unknown as Spot);
    let best = 0;
    let room = -2;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const near = Math.max(...ways.map((way) => way[0] * Math.cos(a) + way[2] * Math.sin(a)));
      const free = Math.min(-near, 0.7) - (front * Math.cos(a) + side * Math.sin(a)) * 0.25;
      if (free > room) [room, best] = [free, a];
    }
    const corner = new THREE.Group();
    corner.position.set(Math.cos(best) * 0.185, 0, Math.sin(best) * 0.185);
    corner.rotation.y = -best;
    island.add(corner);
    furnish(corner, index);
  });

  const lamps = world.bridges.map(() => {
    const glass = standard('#5b4a34', 0.3);
    glass.emissive.set('#ffb24a');
    glass.emissiveIntensity = 0;
    return glass;
  });
  const cloths = world.bridges.map((_, i) => {
    const cloth = standard(CLOTH[i % CLOTH.length]!, 0.85);
    cloth.side = THREE.DoubleSide;
    return cloth;
  });

  /** Mezzo ponte, dal bordo dell'isola (x = 0) al capo (x = HALF). Quello che non c'entra ha la ringhiera di ferro. */
  function half(at: Spot, turn: number, bridge: number, iron: boolean): void {
    const part = new THREE.Group();
    part.position.set(...at);
    part.rotation.y = turn;
    ground.add(part);
    for (let i = 0; i < 6; i++)
      mesh(
        new RoundedBoxGeometry(HALF / 6 - 0.006, 0.016, WIDTH, 2, 0.004),
        wood,
        [((i + 0.5) * HALF) / 6, -0.008, 0],
        part,
      );
    for (const z of [-WIDTH / 2, WIDTH / 2]) {
      mesh(new RoundedBoxGeometry(HALF, 0.02, 0.016, 2, 0.004), beam, [HALF / 2, -0.024, z], part);
      const posts = iron ? [0.03, 0.11, 0.19, 0.27] : [0.03, HALF - 0.03];
      for (const x of posts)
        mesh(
          new THREE.CylinderGeometry(iron ? 0.005 : 0.0085, iron ? 0.005 : 0.0085, 0.11, 8),
          iron ? steel : beam,
          [x, 0.05, z],
          part,
        );
      if (iron)
        for (const y of [0.06, 0.104])
          mesh(new RoundedBoxGeometry(HALF - 0.03, 0.009, 0.009, 1, 0.002), steel, [HALF / 2, y, z], part);
      else
        for (const y of [0.055, 0.095])
          tube(
            [
              [0.03, y, z],
              [HALF / 2, y - 0.024, z],
              [HALF - 0.03, y, z],
            ],
            0.0045,
            rope,
            part,
          );
      // La stoffa dice di quale ponte è.
      const flag = mesh(new THREE.PlaneGeometry(0.1, 0.062, 4, 1), cloths[bridge]!, [0.15, 0.058, z], part);
      const wave = (flag.geometry as THREE.PlaneGeometry).attributes.position!;
      for (let i = 0; i < wave.count; i++) wave.setZ(i, Math.sin(wave.getX(i) * 60) * 0.006);
      flag.geometry.computeVertexNormals();
    }
    // La lanterna sul capo: accesa quando tocca a questo ponte.
    const z = -WIDTH / 2;
    mesh(new THREE.CylinderGeometry(0.014, 0.017, 0.034, 10), lamps[bridge]!, [HALF - 0.03, 0.124, z], part);
    mesh(new THREE.ConeGeometry(0.021, 0.018, 10), brass, [HALF - 0.03, 0.15, z], part);
  }

  const along = (at: Spot, view: View, by: number): Spot => {
    const right = across(view);
    return [at[0] + right[0] * by, at[1], at[2] + right[2] * by];
  };
  world.bridges.forEach(({ view, from, to }, i) => {
    half(along(from, view, -HALF), -view.turn, i, false);
    half(along(to, view, HALF), Math.PI - view.turn, i, false);
  });
  for (const { view, end, bridge } of world.decoys) {
    const base = along(end, view, HALF);
    half(base, Math.PI - view.turn, bridge, true);
    const stub = new THREE.Group();
    stub.position.set(...along(end, view, HALF + 0.09));
    ground.add(stub);
    mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.04, 18), wood, [0, -0.02, 0], stub);
    const tip = new THREE.ConeGeometry(0.095, 0.2, 12, 3);
    tip.rotateX(Math.PI);
    mesh(tip, rock, [0, -0.13, 0], stub);
    crown(stub, [0.03, 0.02, 0.02], 0.045, 12, 90 + bridge);
  }

  // Il robottino di latta.
  const robot = new THREE.Group();
  const body = new THREE.Group();
  const head = new THREE.Group();
  robot.add(body);
  robot.scale.setScalar(1.45);
  body.add(head);
  ground.add(robot);
  const tin = standard('#c4c9c8', 0.34, 0.8);
  const enamel = standard('#e0722a', 0.36, 0.25);
  const eye = standard('#dfffa8', 0.4);
  eye.emissive.set('#b8ff3a');
  eye.emissiveIntensity = 1.3;
  mesh(new RoundedBoxGeometry(0.066, 0.064, 0.08, 4, 0.014), enamel, [0, 0.082, 0], body);
  mesh(new RoundedBoxGeometry(0.006, 0.028, 0.042, 2, 0.003), tin, [0.034, 0.086, 0], body);
  mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.014, 12), tin, [0, 0.118, 0], body);
  head.position.y = 0.122;
  mesh(new RoundedBoxGeometry(0.056, 0.05, 0.072, 4, 0.015), tin, [0, 0.026, 0], head);
  for (const z of [-0.017, 0.017]) mesh(new THREE.SphereGeometry(0.009, 12, 10), eye, [0.027, 0.03, z], head);
  mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.034, 6), steel, [0, 0.066, 0], head);
  mesh(new THREE.SphereGeometry(0.007, 10, 8), enamel, [0, 0.085, 0], head);
  const limb = (x: number, y: number, z: number, long: number, foot: boolean) => {
    const joint = new THREE.Group();
    joint.position.set(x, y, z);
    body.add(joint);
    mesh(new THREE.CapsuleGeometry(0.0085, long, 3, 8), steel, [0, -long / 2, 0], joint);
    if (foot)
      mesh(new RoundedBoxGeometry(0.04, 0.016, 0.026, 3, 0.006), enamel, [0.007, -long - 0.006, 0], joint);
    else mesh(new THREE.SphereGeometry(0.011, 10, 8), tin, [0, -long - 0.006, 0], joint);
    return joint;
  };
  const legs = [limb(0, 0.05, -0.021, 0.036, true), limb(0, 0.05, 0.021, 0.036, true)];
  const arms = [limb(0, 0.104, -0.05, 0.034, false), limb(0, 0.104, 0.05, 0.034, false)];
  for (const part of [head, ...legs, ...arms]) mergeStill(part, [], keep);
  mergeStill(body, [head, ...legs, ...arms], keep);
  mergeStill(bell, [], keep);
  mergeStill(ground, [robot, bell], keep);

  // I cerchi sui capi da far combaciare: si vedono sempre, anche dietro un'isola.
  const hoop = keep(new THREE.TorusGeometry(0.095, 0.0095, 8, 44));
  const rings = [0, 1, 2].map((i) => {
    const material = keep(
      new THREE.MeshBasicMaterial({
        color: '#b8ff3a',
        transparent: true,
        depthTest: false,
        toneMapped: false,
      }),
    );
    const ring = new THREE.Mesh(hoop, material);
    // Un bordo scuro sotto: si legge anche sulle nuvole chiare.
    const edge = new THREE.Mesh(
      hoop,
      keep(new THREE.MeshBasicMaterial({ color: '#1c2408', transparent: true, depthTest: false })),
    );
    edge.scale.set(1, 1, 1);
    edge.position.z = -0.01;
    ring.renderOrder = 11 + i;
    edge.renderOrder = 10;
    edge.scale.setScalar(1.07);
    ring.add(edge);
    ring.visible = false;
    scene.add(ring);
    return { ring, material, edge: edge.material };
  });

  const pivot = new THREE.Vector3();
  const goal = new THREE.Vector3();
  let size = FRAME.near;
  let wanted = size;
  let fitted = '';
  const point = new THREE.Vector3();
  const tint = { still: new THREE.Color('#b8ff3a'), wrong: new THREE.Color('#ff6a2a') };

  camera.near = FAR - 6;
  camera.far = FAR + 6;
  const fit = () => {
    const height = context.canvas.clientHeight || 562;
    const open = context.free();
    const above = open.top + MARGIN;
    const below = Math.max(0, height - open.bottom) + MARGIN;
    const key = `${height} ${above} ${below} ${camera.aspect} ${size.toFixed(3)}`;
    if (key === fitted) return;
    fitted = key;
    const free = Math.max(120, height - above - below);
    const tall = Math.max((size * height) / free, (size * FRAME.side) / FRAME.near / camera.aspect);
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(tall / 2 / FAR));
    camera.position.set(0, ((above - below) / 2 / height) * tall, FAR);
    camera.updateProjectionMatrix();
  };
  camera.rotation.set(0, 0, 0);

  const middle = (bridge: number): THREE.Vector3 => {
    const { from, to } = world.bridges[bridge]!;
    return goal.set((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2);
  };
  pivot.copy(middle(0));

  return {
    scene,
    camera,
    /** Guarda il ponte `bridge`, oppure tutto il mondo quando sono finiti. */
    aim(bridge: number): void {
      if (bridge < world.bridges.length) {
        middle(bridge);
        wanted = FRAME.near;
      } else {
        goal.set(0, 0, 0);
        for (const island of world.islands) goal.add(point.set(...island));
        goal.divideScalar(world.islands.length);
        const reach = Math.max(...world.islands.map((island) => goal.distanceTo(point.set(...island))));
        wanted = (reach + ISLAND) * 1.7;
      }
    },
    /** Quale ponte ha le lanterne accese. */
    light(bridge: number): void {
      lamps.forEach((lamp, i) => (lamp.emissiveIntensity = i <= bridge ? 2.2 : 0));
    },
    turn(view: View, delta: number): void {
      const ease = Math.min(1, delta * 4.5);
      pivot.lerp(goal, ease);
      size += (wanted - size) * ease;
      ground.position.copy(pivot).negate();
      turning.rotation.set(view.tilt, view.turn, 0);
      heaven.offset.x = (((-view.turn / (Math.PI * 2)) % 1) + 1) % 1;
      heaven.offset.y = 0;
      fit();
    },
    /** I cerchi del ponte da unire. `near` 0..1, `wrong` = si insegue quello di ferro, `burst` 0..1 = appena uniti. */
    hoops(bridge: number, near: number, time: number, wrong: boolean, burst: number): void {
      const now = world.bridges[bridge];
      const fake = world.decoys.find((decoy) => decoy.bridge === bridge);
      turning.updateWorldMatrix(true, true);
      rings.forEach(({ ring, material, edge }, i) => {
        const at = now && (i === 0 ? now.from : i === 1 ? now.to : fake?.end);
        ring.visible = !!at && !(burst && i === 2);
        if (!at) return;
        ground.localToWorld(ring.position.set(...at));
        const beat = 1 + Math.sin(time * 4 + i) * 0.05;
        ring.scale.setScalar(burst ? 1 + burst * 1.6 : (1.15 - near * 0.3) * beat);
        material.opacity = burst ? 1 - burst : 1;
        edge.opacity = burst ? 0 : 0.7;
        material.color.copy(wrong && i !== 1 ? tint.wrong : tint.still);
      });
    },
    /** Il robottino fermo su un'isola, girato verso il ponte da fare. */
    stand(island: number, toward: View | null, time: number, glad: boolean): void {
      robot.position.set(...world.islands[island]!);
      const face = toward ? -toward.turn : robot.rotation.y;
      robot.rotation.y +=
        Math.atan2(Math.sin(face - robot.rotation.y), Math.cos(face - robot.rotation.y)) * 0.2;
      const hop = glad ? Math.abs(Math.sin(time * 6)) : 0;
      body.position.y = hop * 0.045;
      body.rotation.z = 0;
      head.rotation.y = glad ? 0 : Math.sin(time * 0.9) * 0.5;
      legs.forEach((leg) => (leg.rotation.z = glad ? hop * 0.3 : 0));
      arms.forEach((arm, i) => {
        arm.rotation.z = glad ? 2.6 + Math.sin(time * 12 + i) * 0.2 : Math.sin(time * 1.6) * 0.06;
        arm.rotation.x = glad ? (i ? -0.3 : 0.3) : 0;
      });
      bell.rotation.x = glad ? Math.sin(time * 9) * 0.5 : 0;
    },
    /** In cammino sul ponte, da 0 a 1. A metà passa dall'altro capo: sullo schermo non si vede nessuno stacco. */
    walk(bridge: number, part: number): void {
      const { view, from, to } = world.bridges[bridge]!;
      const long = ISLAND + HALF;
      const at =
        part < 0.5 ? along(from, view, (part * 2 - 1) * long) : along(to, view, (part * 2 - 1) * long);
      robot.position.set(...at);
      robot.rotation.y = -view.turn;
      // Un passo ogni dieci centimetri: il piede a terra non scivola.
      const stride = ((part * long * 2) / 0.1) * Math.PI;
      const swing = Math.sin(stride) * 0.55;
      legs[0]!.rotation.z = swing;
      legs[1]!.rotation.z = -swing;
      arms[0]!.rotation.z = -swing * 0.8;
      arms[1]!.rotation.z = swing * 0.8;
      arms.forEach((arm) => (arm.rotation.x = 0));
      body.position.y = Math.abs(Math.cos(stride)) * 0.006;
      body.rotation.z = -0.07;
      head.rotation.y = 0;
    },
    /** Il punto dello spazio dove stanno i cerchi, per la prova guidata. */
    spot(bridge: number, which: 'from' | 'to', into: THREE.Vector3): THREE.Vector3 {
      turning.updateWorldMatrix(true, true);
      return ground.localToWorld(
        into.set(...world.bridges[Math.min(bridge, world.bridges.length - 1)]![which]),
      );
    },
    dispose: () => stage.dispose(),
  };
}
