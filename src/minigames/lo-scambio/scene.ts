// La linea di smistamento del reparto Robotica: nastri a rulli, scambi a piattaforma girevole con la loro
// leva, un braccio di carico e in fondo le casse, ognuna con il suo simbolo di forma e colore.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createStage, painted, scatter } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import { END, bend, type Puzzle } from './logic';

/** Il piano del nastro, e la sua larghezza. */
const TOP = 0.3;
const WIDE = 0.36;
/** Quanto sta prima del primo scambio il pacco 1, e quanto sono distanti i pacchi in fila. */
export const HEAD = 0.55;
export const GAP = 0.4;
/** Il colore di ogni cassa; la forma è nello stesso posto di `outline`. */
const COLORS = ['#fa9f0b', '#38c6e8', '#8fdc14', '#f7f8f2'] as const;

type Geo = THREE.BufferGeometry;
const join = (parts: Geo[]): Geo => {
  const merged = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)))!;
  parts.forEach((p) => p.dispose());
  return merged;
};
const block = (w: number, h: number, d: number, x: number, y: number, z: number): Geo =>
  new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.2).translate(x, y, z);
const drum = (r: number, high: number, x: number, y: number, z: number, sides = 28): Geo =>
  new THREE.CylinderGeometry(r, r, high, sides).translate(x, y, z);
const ball = (r: number, x: number, y: number, z: number): Geo =>
  new THREE.SphereGeometry(r, 14, 10).translate(x, y, z);

/** Tondo, triangolo, quadrato, stella: il contorno in un quadrato da -1 a 1. */
function outline(c: CanvasRenderingContext2D, goal: number, x: number, y: number, r: number): void {
  c.beginPath();
  if (goal === 0) c.arc(x, y, r * 0.95, 0, Math.PI * 2);
  else if (goal === 2) c.rect(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7);
  else {
    const corners = goal === 1 ? 3 : 10;
    for (let i = 0; i < corners; i++) {
      const a = (i / corners) * Math.PI * 2 - Math.PI / 2;
      const far = goal === 1 ? r * 1.15 : i % 2 ? r * 0.5 : r * 1.18;
      const down = goal === 1 ? r * 0.2 : 0;
      if (i) c.lineTo(x + Math.cos(a) * far, y + Math.sin(a) * far + down);
      else c.moveTo(x, y - far + down);
    }
  }
  c.closePath();
}

function emblem(c: CanvasRenderingContext2D, goal: number, x: number, y: number, r: number): void {
  outline(c, goal, x, y, r);
  c.fillStyle = COLORS[goal]!;
  c.fill();
  c.lineWidth = r * 0.14;
  c.strokeStyle = '#17140f';
  c.stroke();
}

/** L'etichetta incollata sul pacco: simbolo grande, numero di partenza, righe stampate. */
const label = (goal: number, n: number) =>
  painted(128, 128, (c) => {
    c.fillStyle = '#eee9dc';
    c.fillRect(0, 0, 128, 128);
    emblem(c, goal, 72, 62, 40);
    c.fillStyle = '#17140f';
    c.fillRect(0, 0, 38, 40);
    c.fillStyle = '#ffffff';
    c.font = 'bold 34px sans-serif';
    c.textAlign = 'center';
    c.fillText(String(n), 19, 33);
    c.fillStyle = '#17140f';
    for (let x = 16; x < 112; x += 5) c.fillRect(x, 112, 1 + Math.round(scatter(x + n) * 2), 12);
  });

/** La targa di smalto di fianco alla cassa. */
const badge = (goal: number) =>
  painted(256, 256, (c) => {
    c.fillStyle = '#1b1c1e';
    c.fillRect(0, 0, 256, 256);
    c.strokeStyle = '#c9ccd0';
    c.lineWidth = 8;
    c.strokeRect(12, 12, 232, 232);
    emblem(c, goal, 128, 128, 82);
    c.fillStyle = '#9a9ea3';
    for (const x of [28, 228])
      for (const y of [28, 228]) {
        c.beginPath();
        c.arc(x, y, 7, 0, Math.PI * 2);
        c.fill();
      }
  });

const cardboard = () =>
  painted(128, 128, (c) => {
    c.fillStyle = '#b3834f';
    c.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 500; i++) {
      c.fillStyle = i % 2 ? 'rgba(70,40,15,0.16)' : 'rgba(255,225,180,0.14)';
      c.fillRect(scatter(i) * 128, scatter(i + 9) * 128, 3, 1);
    }
    // Il nastro adesivo e gli spigoli consumati.
    c.fillStyle = 'rgba(225,190,130,0.55)';
    c.fillRect(50, 0, 28, 128);
    c.strokeStyle = 'rgba(70,40,18,0.5)';
    c.lineWidth = 6;
    c.strokeRect(0, 0, 128, 128);
  });

/** La gomma del nastro: tasselli, si vede scorrere. */
const rubber = () => {
  const texture = painted(64, 64, (c) => {
    c.fillStyle = '#2b2b2c';
    c.fillRect(0, 0, 64, 64);
    c.fillStyle = '#131314';
    c.fillRect(0, 0, 9, 64);
    c.fillStyle = '#4a4947';
    c.fillRect(9, 0, 3, 64);
    for (let i = 0; i < 90; i++) {
      c.fillStyle = 'rgba(200,190,170,0.12)';
      c.fillRect(scatter(i) * 64, scatter(i + 5) * 64, 2, 1);
    }
  });
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
};

/** Il pavimento: cemento scuro con giunti, macchie e la riga gialla della zona macchine. */
const concrete = () =>
  painted(1024, 512, (c) => {
    c.fillStyle = '#57524b';
    c.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = i % 2 ? 'rgba(0,0,0,0.13)' : 'rgba(255,245,225,0.08)';
      c.fillRect(scatter(i) * 1024, scatter(i + 11) * 512, 1 + scatter(i + 3) * 3, 2);
    }
    for (let i = 0; i < 16; i++) {
      const x = scatter(i + 71) * 1024;
      const y = scatter(i + 23) * 512;
      const r = 14 + scatter(i) * 50;
      const stain = c.createRadialGradient(x, y, 0, x, y, r);
      stain.addColorStop(0, 'rgba(20,14,8,0.28)');
      stain.addColorStop(1, 'rgba(20,14,8,0)');
      c.fillStyle = stain;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    c.fillStyle = 'rgba(15,12,9,0.6)';
    for (let x = 60; x < 1024; x += 170) c.fillRect(x, 0, 3, 512);
    c.fillRect(0, 254, 1024, 3);
    const shade = c.createRadialGradient(440, 220, 90, 512, 256, 600);
    shade.addColorStop(0, 'rgba(255,200,130,0.1)');
    shade.addColorStop(1, 'rgba(0,0,0,0.6)');
    c.fillStyle = shade;
    c.fillRect(0, 0, 1024, 512);
  });

interface Belt {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

export interface Region {
  left: number;
  top: number;
  width: number;
  height: number;
}

export function createLine(
  context: Pick<ShellContext, 'environment' | 'quality' | 'canvas' | 'reducedMotion'>,
  puzzle: Puzzle,
) {
  const { rules, queue, fixed } = puzzle;
  const still = context.reducedMotion;
  const stage = createStage(context, true);
  const { scene, camera, keep, mesh, standard } = stage;
  camera.fov = 24;
  scene.background = new THREE.Color('#14110e');
  scene.environmentIntensity = 0.55;
  scene.traverse((node) => {
    if (node instanceof THREE.DirectionalLight && node.castShadow)
      Object.assign(node.shadow.camera, { left: -5.5, right: 5.5, top: 4, bottom: -4, far: 14 });
  });
  const reflections = context.environment('studio');
  const metal = (color: string, roughness: number) =>
    keep(
      new THREE.MeshStandardMaterial({
        color,
        metalness: 0.9,
        roughness,
        envMap: reflections,
        envMapIntensity: 0.8,
      }),
    );
  const steel = metal('#c3c7cb', 0.32);
  const iron = metal('#55595f', 0.48);
  const orange = standard('#e8870c', 0.4, 0.25);
  const red = standard('#c1302a', 0.4, 0.25);
  const dark = standard('#24211e', 0.65, 0.35);
  const add = (parts: Geo[], material: THREE.Material) => mesh(join(parts), material, [0, 0, 0]);

  const floorPaint = standard('#ffffff', 0.85);
  floorPaint.map = keep(concrete());
  mesh(new THREE.PlaneGeometry(22, 11).rotateX(-Math.PI / 2), floorPaint, [0.2, 0, 0]).castShadow = false;

  const first = rules.switches[0]!;
  const entry = first.x - HEAD - (queue.length - 1) * GAP - 0.28;
  const belts: Belt[] = [{ x0: entry, z0: first.z, x1: first.x, z1: first.z }];
  for (const from of rules.switches)
    for (const to of from.out) {
      const next = to >= 0 ? rules.switches[to]! : null;
      belts.push({
        x0: from.x,
        z0: from.z,
        x1: next ? next.x : END + 0.04,
        z1: next ? next.z : rules.crates[-1 - to]!,
      });
    }
  const zOf = (belt: Belt, x: number) => bend(belt.x0, belt.z0, belt.x1, belt.z1, x);

  // I nastri: la gomma, i fianchi, le sponde di alluminio (dove non passerebbero sopra un altro nastro).
  const rubberMap = keep(rubber());
  const tread = standard('#ffffff', 0.86);
  tread.map = rubberMap;
  const treads: Geo[] = [];
  const skirts: Geo[] = [];
  const rails: Geo[] = [];
  const legs: Geo[] = [];
  const rollerAt: { x: number; y: number; z: number; yaw: number }[] = [];
  const strip = (a: THREE.Vector3[], b: THREE.Vector3[], v: readonly [number, number]): Geo => {
    const position: number[] = [];
    const uv: number[] = [];
    const index: number[] = [];
    a.forEach((point, i) => {
      position.push(point.x, point.y, point.z, b[i]!.x, b[i]!.y, b[i]!.z);
      uv.push(point.x * 5, v[0], point.x * 5, v[1]);
      if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return geometry;
  };
  belts.forEach((belt, n) => {
    const steps = Math.max(2, Math.ceil((belt.x1 - belt.x0) / 0.06));
    const xs = Array.from({ length: steps + 1 }, (_, i) => belt.x0 + ((belt.x1 - belt.x0) * i) / steps);
    // Un capello più su uno dell'altro, dove si sovrappongono non sfarfallano.
    const y = TOP - n * 0.0012;
    const side = (offset: number, high: number) =>
      xs.map((x) => new THREE.Vector3(x, high, zOf(belt, x) + offset));
    treads.push(strip(side(-WIDE / 2, y), side(WIDE / 2, y), [0, 1]));
    for (const s of [-1, 1]) {
      const at = (s * WIDE) / 2;
      skirts.push(strip(side(at, y - 0.1), side(at, y), [0, 1]));
      let run: THREE.Vector3[] = [];
      const close = () => {
        if (run.length > 2)
          rails.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(run), run.length * 2, 0.018, 7));
        run = [];
      };
      for (const point of side(s * (WIDE / 2 + 0.012), TOP + 0.022)) {
        const covered =
          rules.switches.some((node) => Math.hypot(node.x - point.x, node.z - point.z) < 0.33) ||
          belts.some(
            (other) =>
              other !== belt &&
              point.x > other.x0 &&
              point.x < other.x1 &&
              Math.abs(zOf(other, point.x) - point.z) < WIDE / 2,
          );
        if (covered) close();
        else run.push(point);
      }
      close();
    }
    for (let x = belt.x0 + 0.12; x < belt.x1 - 0.1; x += 0.22) {
      const slope = (zOf(belt, x + 0.02) - zOf(belt, x - 0.02)) / 0.04;
      rollerAt.push({ x, y: y - 0.052, z: zOf(belt, x), yaw: -Math.atan(slope) });
    }
    for (let x = belt.x0 + 0.5; x < belt.x1 - 0.25; x += 0.75)
      legs.push(
        block(0.06, TOP - 0.1, 0.22, x, (TOP - 0.1) / 2, zOf(belt, x)),
        block(0.14, 0.025, 0.3, x, 0.012, zOf(belt, x)),
      );
  });
  const treadMesh = add(treads, tread);
  treadMesh.castShadow = false;
  const skirt = standard('#3a3f46', 0.45, 0.6);
  skirt.side = THREE.DoubleSide;
  add(skirts, skirt);
  add(rails, steel);
  add(legs, iron);

  const rollers = new THREE.InstancedMesh(
    keep(
      join([
        drum(0.034, WIDE + 0.09, 0, 0, 0, 12).rotateX(Math.PI / 2),
        // La tacca fa vedere che il rullo gira.
        new THREE.BoxGeometry(0.014, 0.075, WIDE + 0.07),
      ]),
    ),
    steel,
    rollerAt.length,
  );
  rollers.castShadow = rollers.receiveShadow = true;
  rollers.frustumCulled = false;
  scene.add(rollers);
  const dummy = new THREE.Object3D();
  dummy.rotation.order = 'YXZ';
  function roll(spin: number): void {
    for (let i = 0; i < rollerAt.length; i++) {
      const at = rollerAt[i]!;
      dummy.position.set(at.x, at.y, at.z);
      dummy.rotation.set(0, at.yaw, spin);
      dummy.updateMatrix();
      rollers.setMatrixAt(i, dummy.matrix);
    }
    rollers.instanceMatrix.needsUpdate = true;
  }

  // Gli scambi: basamento, corona, piattaforma con la freccia e la leva a bascula dietro. Quello rosso è bloccato.
  const arrow = new THREE.Shape()
    .moveTo(-0.19, -0.035)
    .lineTo(0.03, -0.035)
    .lineTo(0.03, -0.11)
    .lineTo(0.22, 0)
    .lineTo(0.03, 0.11)
    .lineTo(0.03, 0.035)
    .lineTo(-0.19, 0.035)
    .closePath();
  const bolts: Geo[] = [];
  const stations = rules.switches.map((node, i) => {
    const paint = i === fixed ? red : orange;
    add(
      [drum(0.28, TOP - 0.02, node.x, (TOP - 0.02) / 2, node.z), drum(0.33, 0.04, node.x, 0.02, node.z)],
      dark,
    );
    add(
      [new THREE.TorusGeometry(0.275, 0.028, 10, 40).rotateX(Math.PI / 2).translate(node.x, TOP, node.z)],
      paint,
    );
    mesh(new THREE.CylinderGeometry(0.255, 0.255, 0.026, 40), steel, [node.x, TOP + 0.002, node.z]);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + 0.5;
      bolts.push(
        drum(0.018, 0.02, node.x + Math.cos(a) * 0.275, TOP + 0.03, node.z + Math.sin(a) * 0.275, 8),
      );
    }
    const pointer = mesh(
      new THREE.ExtrudeGeometry(arrow, { depth: 0.014, bevelSize: 0.008, bevelThickness: 0.006 }).rotateX(
        -Math.PI / 2,
      ),
      paint,
      [node.x, TOP + 0.018, node.z],
    );
    const back = node.z - 0.37;
    add([block(0.16, 0.16, 0.12, node.x, 0.28, back), block(0.07, 0.24, 0.07, node.x, 0.12, back)], dark);
    const lever = new THREE.Group();
    lever.position.set(node.x, 0.36, back);
    scene.add(lever);
    mesh(drum(0.022, 0.24, 0, 0.12, 0, 10), steel, [0, 0, 0], lever);
    mesh(ball(0.058, 0, 0.26, 0), paint, [0, 0, 0], lever);
    if (i === fixed) {
      // Il perno che la tiene ferma.
      add(
        [block(0.24, 0.05, 0.05, node.x, 0.44, back), block(0.05, 0.16, 0.06, node.x - 0.12, 0.38, back)],
        steel,
      );
    }
    return { pointer, lever, aim: 0, now: 0 };
  });
  add(bolts, steel);

  // Le frecce lime sul nastro scelto.
  const chevron = new THREE.Shape()
    .moveTo(-0.05, -0.085)
    .lineTo(0.045, 0)
    .lineTo(-0.05, 0.085)
    .lineTo(-0.012, 0)
    .closePath();
  const marks = new THREE.InstancedMesh(
    keep(new THREE.ShapeGeometry(chevron).rotateX(-Math.PI / 2)),
    keep(new THREE.MeshBasicMaterial({ color: '#a6f21a', toneMapped: false })),
    rules.switches.length * 2,
  );
  marks.frustumCulled = false;
  scene.add(marks);
  const flat = new THREE.Object3D();
  function lever(i: number, way: number, snap = false): void {
    const station = stations[i]!;
    station.aim = way ? 1 : -1;
    if (snap || still) {
      station.now = station.aim;
      pose(station);
    }
    const node = rules.switches[i]!;
    const belt = belts[1 + i * 2 + way]!;
    for (let k = 0; k < 2; k++) {
      const x = node.x + 0.4 + k * 0.15;
      const z = zOf(belt, x);
      flat.position.set(x, TOP + 0.006, z);
      flat.rotation.y = -Math.atan2(zOf(belt, x + 0.05) - z, 0.05);
      flat.updateMatrix();
      marks.setMatrixAt(i * 2 + k, flat.matrix);
    }
    marks.instanceMatrix.needsUpdate = true;
  }
  /** Da -1 (verso il fondo) a 1 (verso chi gioca). */
  function pose(station: (typeof stations)[number]): void {
    station.pointer.rotation.y = -0.68 * station.now;
    station.lever.rotation.x = 0.6 * station.now;
  }

  // Le casse: fondo, quattro sponde, la fascia del suo colore, la targa e la spia.
  const shells: Geo[] = [];
  const floors: Geo[] = [];
  const edges: Geo[] = [];
  const lamps = rules.crates.map((z, goal) => {
    const x = END + 0.28;
    floors.push(block(0.54, 0.05, 0.72, x, 0.025, z));
    shells.push(
      block(0.54, 0.22, 0.04, x, 0.14, z - 0.34),
      block(0.54, 0.22, 0.04, x, 0.14, z + 0.34),
      block(0.04, 0.22, 0.64, x - 0.25, 0.14, z),
      block(0.04, 0.22, 0.64, x + 0.25, 0.14, z),
    );
    edges.push(
      block(0.57, 0.03, 0.06, x, 0.26, z - 0.34),
      block(0.57, 0.03, 0.06, x, 0.26, z + 0.34),
      block(0.06, 0.03, 0.62, x + 0.25, 0.26, z),
    );
    add([block(0.5, 0.075, 0.015, x, 0.14, z + 0.367)], standard(COLORS[goal]!, 0.35, 0.2));
    const plate = standard('#ffffff', 0.35, 0.15);
    plate.map = keep(badge(goal));
    plate.emissiveMap = plate.map;
    plate.emissive.set('#3a3a3a');
    const sign = mesh(new THREE.PlaneGeometry(0.66, 0.66).rotateX(-Math.PI / 2), plate, [
      END + 0.93,
      0.24,
      z,
    ]);
    sign.rotation.x = 0.24;
    add([block(0.5, 0.12, 0.26, END + 0.93, 0.06, z)], dark);
    const glass = standard('#6b665e', 0.25);
    const lamp = mesh(ball(0.06, 0, 0, 0), glass, [END + 0.54, 0.31, z + 0.3]);
    return { lamp, glass, flash: 0 };
  });
  add(floors, dark);
  add(shells, iron);
  add(edges, steel);

  // Il braccio di carico, fermo dietro la fila.
  const arm = { x: entry + 0.75, z: Math.min(first.z - 0.85, rules.crates[0]! + 0.3) };
  {
    const { x, z } = arm;
    const point = (dx: number, y: number, dz: number) => new THREE.Vector3(x + dx, y, z + dz);
    const hip = point(0, 0.26, 0);
    const elbow = point(0.08, 0.86, -0.08);
    const wrist = point(0.72, 0.66, 0.16);
    const limb = (from: THREE.Vector3, to: THREE.Vector3, r: number) => {
      const way = to.clone().sub(from);
      const turn = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        way.clone().normalize(),
      );
      return new THREE.CylinderGeometry(r * 0.8, r, way.length(), 18)
        .applyQuaternion(turn)
        .translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
    };
    add([limb(hip, elbow, 0.1), limb(elbow, wrist, 0.075)], orange);
    const joint = (at: THREE.Vector3, r: number) => [
      new THREE.CylinderGeometry(r, r, r * 2.1, 18).rotateX(Math.PI / 2).translate(at.x, at.y, at.z),
      ball(r * 0.4, at.x, at.y, at.z + r),
    ];
    add(
      [
        drum(0.25, 0.08, x, 0.04, z),
        drum(0.17, 0.18, x, 0.16, z),
        ...joint(hip, 0.115),
        ...joint(elbow, 0.1),
        ...joint(wrist, 0.072),
        block(0.24, 0.055, 0.12, wrist.x, wrist.y - 0.09, wrist.z),
        block(0.035, 0.18, 0.1, wrist.x - 0.11, wrist.y - 0.19, wrist.z),
        block(0.035, 0.18, 0.1, wrist.x + 0.11, wrist.y - 0.19, wrist.z),
      ],
      dark,
    );
    // Il cavo che segue il braccio.
    const cable = new THREE.CatmullRomCurve3([
      hip,
      point(-0.2, 0.7, -0.08),
      point(0.15, 1.06, -0.04),
      point(0.5, 0.92, 0.14),
      wrist,
    ]);
    add([new THREE.TubeGeometry(cable, 30, 0.018, 7)], standard('#121212', 0.6));
  }

  // I pacchi in fila, ognuno con la sua etichetta sopra.
  const box = keep(new RoundedBoxGeometry(0.3, 0.2, 0.3, 2, 0.018));
  const card = keep(new THREE.MeshStandardMaterial({ map: keep(cardboard()), roughness: 0.82 }));
  const face = keep(new THREE.PlaneGeometry(0.27, 0.27).rotateX(-Math.PI / 2));
  const parcels = queue.map((goal, i) => {
    const group = new THREE.Group();
    const body = new THREE.Mesh(box, card);
    body.castShadow = body.receiveShadow = true;
    const sticker = new THREE.Mesh(
      face,
      keep(new THREE.MeshBasicMaterial({ map: keep(label(goal, i + 1)), color: '#e4e0d6' })),
    );
    sticker.position.y = 0.102;
    group.add(body, sticker);
    scene.add(group);
    return group;
  });

  /** Il pacco `i` è arrivato a `x` sul suo nastro, largo `z`; oltre la fine scende al suo posto nella cassa. */
  function parcel(i: number, x: number, z: number, slot: number): void {
    const node = parcels[i]!;
    const k = Math.max(0, Math.min(1, (x - END + 0.05) / 0.35));
    const drop = k * k;
    node.position.set(
      k ? END - 0.05 + (0.18 + (slot % 2) * 0.23) * k : x,
      TOP + 0.13 + (0.13 + Math.floor(slot / 4) * 0.15 - TOP - 0.13) * drop + Math.sin(k * Math.PI) * 0.1,
      z + (slot % 4 < 2 ? -0.14 : 0.14) * k,
    );
    node.scale.setScalar(1 - 0.26 * k);
  }

  // L'inquadratura: tutta la linea dentro il riquadro libero, dall'alto e un poco davanti.
  const tilt = 0.98;
  const direction = new THREE.Vector3(0, Math.sin(tilt), Math.cos(tilt));
  const low = rules.crates[0]! - 0.42;
  const high = rules.crates[rules.crates.length - 1]! + 0.42;
  const left = entry - 0.05;
  const right = END + 1.28;
  const corners = [left, right].flatMap((x) => [low, high].map((z) => new THREE.Vector3(x, TOP, z)));
  // Anche la cima del braccio deve stare nel riquadro.
  corners.push(new THREE.Vector3(arm.x, 1.15, arm.z));
  const middle = new THREE.Vector3((left + right) / 2, TOP, (low + high) / 2);
  const projected = new THREE.Vector3();
  let distance = 12;

  function aimCamera(): void {
    camera.position.copy(direction).multiplyScalar(distance).add(middle);
    camera.lookAt(middle);
    camera.updateMatrixWorld();
  }

  /** Dove finisce sullo schermo, in pixel della finestra, un punto della scena. */
  function onScreen(x: number, y: number, z: number, all: DOMRect): readonly [number, number] {
    projected.set(x, y, z).project(camera);
    return [all.left + ((projected.x + 1) / 2) * all.width, all.top + ((1 - projected.y) / 2) * all.height];
  }

  function frame(region: Region): void {
    const all = context.canvas.getBoundingClientRect();
    if (!all.width || region.width <= 0 || region.height <= 0) return;
    camera.aspect = region.width / region.height;
    camera.setViewOffset(
      region.width,
      region.height,
      all.left - region.left,
      all.top - region.top,
      all.width,
      all.height,
    );
    for (let turn = 0; turn < 6; turn++) {
      aimCamera();
      let worst = 0;
      for (const corner of corners) {
        const [px, py] = onScreen(corner.x, corner.y, corner.z, all);
        worst = Math.max(
          worst,
          Math.abs(px - region.left - region.width / 2) / (region.width / 2),
          Math.abs(py - region.top - region.height / 2) / (region.height / 2),
        );
      }
      distance *= worst;
    }
    aimCamera();
  }

  roll(0);
  let rolled = 0;
  return {
    scene,
    camera,
    frame,
    lever,
    parcel,
    /** La spia di una cassa: arriva un pacco giusto o sbagliato; `null` la spegne. */
    lamp(goal: number, right: boolean | null): void {
      const lamp = lamps[goal]!;
      // Una spia rossa resta rossa fino al prossimo avvio.
      if (right && lamp.glass.emissive.r > lamp.glass.emissive.g) return;
      lamp.glass.color.set(right === null ? '#6b665e' : right ? '#8fdc14' : '#d8322a');
      lamp.glass.emissive.set(right === null ? '#000000' : right ? '#5f9a0a' : '#b01810');
      lamp.flash = right === null ? 0 : 0.5;
    },
    /** Dove sta sullo schermo uno scambio, e quanti pixel vale un passo della scena. */
    switchAt(i: number): { x: number; y: number; unit: number } {
      const all = context.canvas.getBoundingClientRect();
      const node = rules.switches[i]!;
      const [x, y] = onScreen(node.x, TOP + 0.08, node.z - 0.06, all);
      const [beside] = onScreen(node.x + 1, TOP + 0.08, node.z - 0.06, all);
      return { x, y, unit: beside - x };
    },
    parcelAt: (i: number): THREE.Vector3 => parcels[i]!.position,
    /** `travel`: quanta strada ha fatto il nastro dall'avvio. */
    update(delta: number, travel: number): void {
      if (travel !== rolled && !still) {
        rolled = travel;
        rubberMap.offset.x = -(travel * 5) % 1;
        roll(-travel / 0.034);
      }
      const ease = 1 - Math.exp(-14 * delta);
      for (const station of stations) {
        const off = station.aim - station.now;
        if (!off) continue;
        station.now = Math.abs(off) < 0.01 ? station.aim : station.now + off * ease;
        pose(station);
      }
      for (const lamp of lamps) {
        lamp.flash = Math.max(0, lamp.flash - delta);
        lamp.lamp.scale.setScalar(still ? 1 : 1 + Math.sin(lamp.flash * 2 * Math.PI) * 0.6);
      }
    },
    dispose(): void {
      rollers.dispose();
      marks.dispose();
      stage.dispose();
    },
  };
}
