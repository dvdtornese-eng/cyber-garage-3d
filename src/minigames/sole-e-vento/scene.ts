// Il quartiere in miniatura di Nives: legno chiaro, tetti di rame, finestre di carta accese. Il sole è una lampada che
// corre su un arco d'ottone, le nuvole sono ovatta appesa all'arco, la batteria un cilindro di vetro che si riempie.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { energyRoom } from '../energy-room';
import { mergeStill } from '../shell/merge';
import { createStage, keepWidth, painted, scatter } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import { cover, DAWN, finished, MACHINES, type Day, type MachineId, type Rules } from './logic';

type Point = readonly [number, number, number];

const ARC = { radius: 1.95, tall: 1.42, lift: 0.1, z: -1.0 };
const GLASS = { x: -2.18, z: 0.35, radius: 0.19, low: 0.14, tall: 0.95 };
const DIAL = { x: 2.16, y: 0.72, z: 0.3, radius: 0.3, most: 9, sweep: 1.9 };
const FRONT = 0.52;
/** Quanta batteria serve per la sera: un filo verde sul vetro. */
const EVENING = 0.75;

/** Le case: posto, misure e giro. Niente due uguali. */
const HOMES: readonly (readonly [number, number, number, number, number, number, 0 | 1])[] = [
  [-1.32, -0.42, 0.34, 0.42, 0.3, 0.06, 1],
  [-0.86, -0.5, 0.3, 0.58, 0.3, -0.04, 0],
  [-0.42, -0.4, 0.38, 0.34, 0.3, 0, 1],
  [0.06, -0.52, 0.32, 0.7, 0.3, 0.03, 0],
  [0.5, -0.42, 0.36, 0.44, 0.32, -0.05, 1],
  [0.94, -0.5, 0.3, 0.52, 0.28, 0.05, 1],
];

const face = () =>
  painted(512, 512, (c) => {
    c.translate(256, 256);
    c.fillStyle = '#f4e9cd';
    c.beginPath();
    c.arc(0, 0, 256, 0, Math.PI * 2);
    c.fill();
    const turn = (value: number) => -Math.PI / 2 + value * DIAL.sweep;
    const band = (from: number, to: number, color: string) => {
      c.strokeStyle = color;
      c.lineWidth = 46;
      c.beginPath();
      c.arc(0, 0, 200, turn(from), turn(to));
      c.stroke();
    };
    band(-1, -0.04, '#c8452b');
    band(0.04, 1, '#5f9e1c');
    c.strokeStyle = c.fillStyle = '#2b2118';
    for (let i = -6; i <= 6; i++) {
      const a = turn(i / 6);
      c.lineWidth = i ? 5 : 12;
      c.beginPath();
      c.moveTo(Math.cos(a) * 222, Math.sin(a) * 222);
      c.lineTo(Math.cos(a) * (i ? 180 : 150), Math.sin(a) * (i ? 180 : 150));
      c.stroke();
    }
    // Un meno e un più, disegnati: si leggono anche senza distinguere i colori.
    c.fillRect(-128, 62, 56, 15);
    c.fillRect(72, 62, 56, 15);
    c.fillRect(92.5, 41.5, 15, 56);
  });

/** Il piano: erba di velluto, le strade e i marciapiedi chiari. */
const ground = () =>
  painted(1024, 512, (c) => {
    c.fillStyle = '#6d7a45';
    c.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = i % 2 ? 'rgba(48,58,26,0.22)' : 'rgba(150,160,96,0.2)';
      c.fillRect(scatter(i) * 1024, scatter(i + 5000) * 512, 3, 3);
    }
    const road = (x: number, y: number, w: number, h: number) => {
      c.fillStyle = '#cbb795';
      c.fillRect(x - 9, y - 9, w + 18, h + 18);
      c.fillStyle = '#5a5148';
      c.fillRect(x, y, w, h);
    };
    road(0, 236, 1024, 44);
    road(300, 236, 40, 276);
    road(684, 0, 40, 280);
    c.fillStyle = '#5a5148';
    c.fillRect(0, 236, 1024, 44);
    c.fillStyle = '#e6d9bb';
    for (let x = 12; x < 1024; x += 52) c.fillRect(x, 256, 26, 4);
  });

export function createTownScene(context: Pick<ShellContext, 'environment' | 'quality'>, rules: Rules) {
  const stage = createStage(context);
  const { scene, camera, mesh, standard, keep } = stage;
  scene.background = keep(energyRoom());
  camera.position.set(0, 2.6, 5.35);
  camera.lookAt(0, 0.6, 0);
  keepWidth(scene, camera, 1.62);
  const sun = scene.children.find(
    (node): node is THREE.DirectionalLight => node instanceof THREE.DirectionalLight,
  )!;
  const sky = scene.children.find(
    (node): node is THREE.HemisphereLight => node instanceof THREE.HemisphereLight,
  )!;

  const birch = standard('#dcc096', 0.62);
  const walnut = standard('#7a5236', 0.55);
  const copper = standard('#c8774a', 0.38, 0.5);
  const slate = standard('#454a50', 0.6, 0.1);
  const brass = standard('#e0b05a', 0.32, 0.65);
  const steel = standard('#cfd2d6', 0.32, 0.7);
  const dark = standard('#26221e', 0.6, 0.2);
  const orange = standard('#f08a1c', 0.4, 0.1);
  const moss = standard('#5d7a3a', 0.9);
  const panel = standard('#1c3354', 0.18, 0.5);
  const windows = standard('#4a3a26', 0.5);
  windows.emissive.set('#ffb653');
  const ember = standard('#3a1c10', 0.5);
  ember.emissive.set('#ff7a1e');

  const block = (size: Point, material: THREE.Material, at: Point, parent: THREE.Object3D = scene) =>
    mesh(new RoundedBoxGeometry(...size, 2, Math.min(...size) * 0.14), material, at, parent);
  const rod = (
    radius: number,
    tall: number,
    material: THREE.Material,
    at: Point,
    parent: THREE.Object3D = scene,
    sides = 20,
  ) => mesh(new THREE.CylinderGeometry(radius, radius, tall, sides), material, at, parent);

  // Il piano del plastico, incorniciato di noce.
  const turf = standard('#ffffff', 0.95);
  turf.map = keep(ground());
  block([3.5, 0.1, 1.86], walnut, [0, 0.05, 0]);
  mesh(new THREE.BoxGeometry(3.36, 0.02, 1.72), turf, [0, 0.1, 0]);
  const TOP = 0.11;

  for (const [x, z, w, h, d, turn, flat] of HOMES) {
    const home = new THREE.Group();
    home.position.set(x, TOP, z);
    home.rotation.y = turn;
    scene.add(home);
    block([w, h, d], birch, [0, h / 2, 0], home);
    block([w + 0.03, 0.03, d + 0.03], walnut, [0, 0.015, 0], home);
    for (let row = 0; row * 0.15 + 0.13 < h - 0.05; row++)
      for (let i = 0; i < 3; i++)
        block([0.062, 0.082, 0.02], windows, [(i - 1) * w * 0.29, 0.13 + row * 0.15, d / 2], home);
    if (flat) {
      // Tetto piano con i pannelli inclinati verso il sole.
      block([w + 0.04, 0.03, d + 0.04], slate, [0, h + 0.01, 0], home);
      for (const side of [-1, 1]) {
        const tile = block([w * 0.44, 0.014, d * 0.72], panel, [side * w * 0.24, h + 0.085, 0], home);
        tile.rotation.x = 0.5;
        const frame = block([w * 0.47, 0.01, d * 0.76], steel, [side * w * 0.24, h + 0.078, 0], home);
        frame.rotation.x = 0.5;
      }
    } else {
      const roof = new THREE.Shape([
        new THREE.Vector2(-w / 2 - 0.04, 0),
        new THREE.Vector2(w / 2 + 0.04, 0),
        new THREE.Vector2(0, w * 0.5),
      ]);
      mesh(
        new THREE.ExtrudeGeometry(roof, {
          depth: d + 0.04,
          bevelEnabled: true,
          bevelSize: 0.008,
          bevelThickness: 0.008,
        }),
        copper,
        [0, h, -d / 2 - 0.02],
        home,
      );
      block([0.05, 0.16, 0.05], birch, [w * 0.24, h + w * 0.34, -0.04], home);
    }
  }
  // Alberi di muschio su uno spillo.
  const trees = [
    [-1.56, -0.1],
    [-1.1, -0.06],
    [-0.62, -0.12],
    [0.28, -0.08],
    [0.72, -0.1],
    [1.2, -0.06],
    [1.56, 0.5],
    [-1.58, 0.66],
  ];
  trees.forEach(([x, z], i) => {
    const size = 0.07 + scatter(i) * 0.035;
    rod(0.008, 0.12, walnut, [x!, TOP + 0.06, z!], scene, 8);
    for (let j = 0; j < 3; j++)
      mesh(new THREE.IcosahedronGeometry(size * (1 - j * 0.22), 2), moss, [
        x! + (scatter(i * 7 + j) - 0.5) * 0.06,
        TOP + 0.13 + j * size * 0.75,
        z! + (scatter(i * 11 + j) - 0.5) * 0.05,
      ]);
  });

  // La pala del vento, dietro a destra.
  const MAST = { x: 1.42, z: -0.56, tall: 1.06 };
  mesh(new THREE.CylinderGeometry(0.018, 0.034, MAST.tall, 20), birch, [MAST.x, TOP + MAST.tall / 2, MAST.z]);
  const rotor = new THREE.Group();
  rotor.position.set(MAST.x, TOP + MAST.tall, MAST.z + 0.07);
  scene.add(rotor);
  block([0.07, 0.07, 0.15], steel, [MAST.x, TOP + MAST.tall, MAST.z]);
  const blade = new THREE.Shape();
  blade.moveTo(-0.014, 0);
  blade.bezierCurveTo(-0.05, 0.12, -0.02, 0.3, 0, 0.42);
  blade.bezierCurveTo(0.012, 0.3, 0.02, 0.12, 0.014, 0);
  const vane = new THREE.ExtrudeGeometry(blade, { depth: 0.01, bevelEnabled: false, curveSegments: 10 });
  for (let i = 0; i < 3; i++) mesh(vane, birch, [0, 0, 0], rotor).rotation.z = (i * Math.PI * 2) / 3;
  mesh(new THREE.SphereGeometry(0.03, 16, 12), brass, [0, 0, 0.012], rotor);

  // L'arco d'ottone con le ore, la lampada che fa da sole e l'ovatta delle nuvole.
  const arcAt = (hour: number, into: THREE.Vector3) => {
    const angle = Math.PI * (1 - (hour - DAWN) / 12);
    return into.set(Math.cos(angle) * ARC.radius, ARC.lift + Math.sin(angle) * ARC.tall, ARC.z);
  };
  const point = new THREE.Vector3();
  const arc = new THREE.CatmullRomCurve3(
    Array.from({ length: 25 }, (_, i) => arcAt(DAWN + i / 2, new THREE.Vector3())),
  );
  mesh(new THREE.TubeGeometry(arc, 80, 0.016, 10), brass, [0, 0, 0]);
  for (let hour = DAWN; hour <= 18; hour += 1) {
    arcAt(hour, point);
    mesh(new THREE.SphereGeometry(hour % 3 ? 0.02 : 0.036, 12, 10), brass, point.toArray());
  }
  for (const side of [-1, 1]) {
    block([0.26, 0.07, 0.26], walnut, [side * ARC.radius, 0.035, ARC.z]);
  }
  const lamp = new THREE.Group();
  scene.add(lamp);
  const glow = keep(new THREE.MeshBasicMaterial({ color: '#ffe9a8', toneMapped: false }));
  const ball = mesh(new THREE.SphereGeometry(0.115, 28, 20), glow, [0, 0, 0.02], lamp);
  ball.castShadow = false;
  const collar = mesh(new THREE.TorusGeometry(0.125, 0.016, 10, 36), brass, [0, 0, 0.02], lamp);
  collar.castShadow = false;
  const halo = mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: keep(
        painted(128, 128, (c) => {
          const light = c.createRadialGradient(64, 64, 0, 64, 64, 64);
          light.addColorStop(0, 'rgba(255,225,150,0.85)');
          light.addColorStop(0.35, 'rgba(255,196,100,0.3)');
          light.addColorStop(1, 'rgba(255,180,80,0)');
          c.fillStyle = light;
          c.fillRect(0, 0, 128, 128);
        }),
      ),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
    [0, 0, -0.03],
    lamp,
  );
  halo.castShadow = halo.receiveShadow = false;
  const cotton = standard('#f3efe6', 1);
  const puff = keep(new THREE.IcosahedronGeometry(1, 3));
  const clouds: THREE.Group[] = [];

  // La batteria.
  rod(GLASS.radius + 0.06, 0.1, walnut, [GLASS.x, 0.05, GLASS.z], scene, 40);
  rod(GLASS.radius + 0.02, 0.05, brass, [GLASS.x, GLASS.low - 0.02, GLASS.z], scene, 40);
  rod(GLASS.radius + 0.02, 0.05, brass, [GLASS.x, GLASS.low + GLASS.tall + 0.02, GLASS.z], scene, 40);
  rod(0.06, 0.07, steel, [GLASS.x, GLASS.low + GLASS.tall + 0.08, GLASS.z], scene, 24);
  const juice = standard('#7a3a04', 0.25);
  juice.emissive.set('#ff8a12');
  juice.emissiveIntensity = 0.75;
  const level = mesh(new THREE.CylinderGeometry(GLASS.radius - 0.025, GLASS.radius - 0.025, 1, 40), juice, [
    GLASS.x,
    GLASS.low,
    GLASS.z,
  ]);
  level.castShadow = false;
  const clear = standard('#ffffff', 0.06);
  clear.transparent = true;
  clear.opacity = 0.16;
  clear.depthWrite = false;
  const tube = rod(
    GLASS.radius,
    GLASS.tall,
    clear,
    [GLASS.x, GLASS.low + GLASS.tall / 2, GLASS.z],
    scene,
    40,
  );
  tube.castShadow = false;
  const lime = keep(new THREE.MeshBasicMaterial({ color: '#b8ff3a', toneMapped: false }));
  const mark = mesh(new THREE.TorusGeometry(GLASS.radius + 0.006, 0.011, 8, 48), lime, [
    GLASS.x,
    GLASS.low + GLASS.tall * EVENING,
    GLASS.z,
  ]);
  mark.rotation.x = Math.PI / 2;
  mark.castShadow = false;

  // La lancetta: a destra avanza corrente, a sinistra manca.
  const stand = new THREE.Group();
  stand.position.set(DIAL.x, 0, DIAL.z);
  stand.rotation.y = -0.16;
  scene.add(stand);
  rod(0.13, 0.05, walnut, [0, 0.025, 0], stand, 36);
  rod(0.022, 0.46, brass, [0, 0.24, 0], stand);
  rod(DIAL.radius + 0.035, 0.08, brass, [0, DIAL.y, 0], stand, 56).rotation.x = Math.PI / 2;
  const plate = mesh(
    new THREE.CircleGeometry(DIAL.radius, 56),
    new THREE.MeshStandardMaterial({ map: keep(face()), roughness: 0.5 }),
    [0, DIAL.y, 0.043],
    stand,
  );
  plate.castShadow = false;
  const hand = new THREE.Group();
  hand.position.set(0, DIAL.y, 0.06);
  stand.add(hand);
  block([0.022, 0.24, 0.012], dark, [0, 0.09, 0], hand);
  rod(0.032, 0.02, brass, [0, 0, 0], hand, 24).rotation.x = Math.PI / 2;

  // Le macchine, in fila davanti: ognuna sulla sua mattonella, con l'anello che dice a che punto è.
  const lit = standard('#3b3f2c', 0.45, 0.3);
  lit.emissive.set('#b8ff3a');
  const ring = new THREE.CatmullRomCurve3(
    Array.from({ length: 48 }, (_, i) => {
      const a = Math.PI / 2 - (i / 48) * Math.PI * 2;
      return new THREE.Vector3(Math.cos(a) * 0.255, 0, -Math.sin(a) * 0.255);
    }),
    true,
  );
  const SIDES = 8;
  const LONG = 72;
  const moving: THREE.Object3D[] = [];

  const build: Record<MachineId, (plot: THREE.Group) => (time: number, on: boolean, done: number) => void> = {
    oven(plot) {
      block([0.34, 0.24, 0.26], copper, [0, 0.12, -0.03], plot);
      const dome = mesh(
        new THREE.SphereGeometry(0.15, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2),
        copper,
        [0, 0.22, -0.03],
        plot,
      );
      dome.scale.z = 0.8;
      const mouth = mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.03, 28), ember, [0, 0.13, 0.1], plot);
      mouth.rotation.x = Math.PI / 2;
      mesh(new THREE.TorusGeometry(0.092, 0.016, 10, 32), dark, [0, 0.13, 0.112], plot);
      rod(0.03, 0.2, dark, [0.1, 0.4, -0.08], plot);
      const smoke = [0, 1, 2].map(() => {
        const wisp = new THREE.Mesh(puff, cotton);
        plot.add(wisp);
        moving.push(wisp);
        return wisp;
      });
      return (time, on) => {
        ember.emissiveIntensity = on ? 2 + Math.sin(time * 9) * 0.25 : 0.05;
        smoke.forEach((wisp, i) => {
          const life = (time * 0.5 + i / 3) % 1;
          wisp.visible = on;
          wisp.position.set(0.1 + life * 0.06, 0.52 + life * 0.3, -0.08);
          wisp.scale.setScalar(0.018 + Math.sin(life * Math.PI) * 0.035);
        });
      };
    },
    laundry(plot) {
      block([0.32, 0.36, 0.28], steel, [0, 0.18, -0.02], plot);
      block([0.32, 0.06, 0.285], dark, [0, 0.335, -0.018], plot);
      mesh(new THREE.TorusGeometry(0.1, 0.02, 12, 40), brass, [0, 0.16, 0.125], plot);
      const drum = new THREE.Group();
      drum.position.set(0, 0.16, 0.122);
      plot.add(drum);
      moving.push(drum);
      rod(0.092, 0.01, dark, [0, 0, -0.008], drum, 32).rotation.x = Math.PI / 2;
      ['#e9e2d0', '#f08a1c', '#7fb0a8', '#e9e2d0'].forEach((color, i) => {
        const a = i * 1.7;
        const cloth = mesh(
          puff,
          standard(color, 0.9),
          [Math.cos(a) * 0.045, Math.sin(a) * 0.045, 0.002],
          drum,
        );
        cloth.scale.set(0.038, 0.028, 0.012);
        cloth.rotation.z = a;
      });
      mergeStill(drum, [], keep);
      return (time, on) => {
        if (on) drum.rotation.z = -time * 5;
      };
    },
    pump(plot) {
      for (const x of [-0.1, 0.1])
        for (const z of [-0.1, 0.06]) rod(0.012, 0.3, dark, [x, 0.15, z], plot, 10);
      rod(0.15, 0.03, walnut, [0, 0.3, -0.02], plot, 32);
      rod(0.15, 0.03, copper, [0, 0.53, -0.02], plot, 32);
      mesh(new THREE.ConeGeometry(0.16, 0.09, 32), copper, [0, 0.59, -0.02], plot);
      const wet = standard('#2a7f86', 0.15, 0.1);
      wet.emissive.set('#1d6d78');
      wet.emissiveIntensity = 0.5;
      const water = rod(0.13, 1, wet, [0, 0.32, -0.02], plot, 32);
      const tank = rod(0.14, 0.21, clear, [0, 0.42, -0.02], plot, 32);
      tank.castShadow = false;
      const valve = new THREE.Group();
      valve.position.set(0, 0.14, 0.12);
      plot.add(valve);
      moving.push(valve, water);
      mesh(new THREE.TorusGeometry(0.055, 0.011, 10, 28), orange, [0, 0, 0], valve);
      for (let i = 0; i < 2; i++)
        block([0.1, 0.014, 0.012], orange, [0, 0, 0], valve).rotation.z = (i * Math.PI) / 2;
      mergeStill(valve, [], keep);
      return (time, on, done) => {
        if (on) valve.rotation.z = -time * 4;
        const tall = 0.02 + 0.18 * Math.min(1, done / MACHINES.pump.hours);
        water.scale.y = tall;
        water.position.y = 0.315 + tall / 2;
      };
    },
    tram(plot) {
      for (const z of [-0.035, 0.035]) block([0.46, 0.012, 0.012], steel, [0, 0.02, 0.05 + z], plot);
      block([0.4, 0.03, 0.15], slate, [0, 0.33, -0.1], plot);
      for (const x of [-0.17, 0.17]) rod(0.012, 0.32, dark, [x, 0.16, -0.14], plot, 10);
      const car = new THREE.Group();
      plot.add(car);
      moving.push(car);
      block([0.24, 0.13, 0.1], orange, [0, 0.105, 0.05], car);
      block([0.25, 0.02, 0.11], birch, [0, 0.178, 0.05], car);
      for (let i = 0; i < 3; i++) block([0.05, 0.05, 0.01], windows, [(i - 1) * 0.07, 0.125, 0.1], car);
      for (const x of [-0.07, 0.07])
        rod(0.022, 0.11, dark, [x, 0.035, 0.05], car, 18).rotation.x = Math.PI / 2;
      mergeStill(car, [], keep);
      return (_time, _on, done) => {
        // Va e viene: la strada fatta dipende dal lavoro, quindi ferma dov'è quando lo si spegne.
        car.position.x = Math.sin(done * 14) * 0.11;
      };
    },
  };

  const gap = rules.machines.length > 3 ? 0.78 : 0.92;
  const plots = rules.machines.map((id, i) => {
    const plot = new THREE.Group();
    plot.position.set((i - (rules.machines.length - 1) / 2) * gap, TOP, FRONT);
    scene.add(plot);
    rod(0.285, 0.026, walnut, [0, 0.008, 0], plot, 48);
    const progress = new THREE.Mesh(keep(new THREE.TubeGeometry(ring, LONG, 0.017, SIDES, true)), lime);
    progress.position.y = 0.026;
    progress.geometry.setDrawRange(0, 0);
    plot.add(progress);
    const lights = lit.clone();
    keep(lights);
    const edge = mesh(new THREE.TorusGeometry(0.286, 0.012, 8, 56), lights, [0, 0.012, 0], plot);
    edge.rotation.x = Math.PI / 2;
    edge.castShadow = false;
    const run = build[id](plot);
    moving.push(progress, edge);
    // Più grande di ciò che si vede: ci si arriva anche con il dito.
    const target = new THREE.Mesh(
      keep(new THREE.BoxGeometry(gap - 0.06, 0.78, 0.74)),
      keep(new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })),
    );
    target.position.set(0, 0.34, 0.02);
    plot.add(target);
    moving.push(target);
    return { plot, progress, lights, run, target };
  });

  mergeStill(rotor, [], keep);
  mergeStill(hand, [], keep);
  mergeStill(lamp, [halo], keep);
  mergeStill(scene, [...moving, rotor, hand, lamp, level, tube], keep);

  const evening = new THREE.Color('#ff9a52');
  const noon = new THREE.Color('#fff0d2');
  return {
    scene,
    camera,
    targets: plots.map(({ target }) => target),
    /** Le nuvole del giorno: ovatta appesa dove passerà il sole. */
    hang(day: Day): void {
      day.clouds.forEach((hour, n) => {
        const cloud = new THREE.Group();
        arcAt(hour, cloud.position);
        cloud.position.z += 0.17;
        for (let i = 0; i < 8; i++) {
          const ball = new THREE.Mesh(puff, cotton);
          const size = 0.085 + scatter(n * 20 + i) * 0.075;
          ball.scale.set(size * 1.25, size, size);
          ball.position.set(
            (i - 3.5) * 0.066,
            (scatter(n * 20 + i + 9) - 0.4) * 0.11,
            (scatter(n * 9 + i) - 0.5) * 0.1,
          );
          ball.castShadow = true;
          cloud.add(ball);
        }
        mergeStill(cloud, [], keep);
        scene.add(cloud);
        clouds.push(cloud);
      });
    },
    draw(day: Day, time: number, needle: number): void {
      const height = Math.max(0, Math.sin(((day.hour - DAWN) / 12) * Math.PI));
      const veil = 1 - cover(day) * 0.75;
      const bright = Math.min(1, height * 1.6) * veil;
      arcAt(Math.min(18, day.hour), lamp.position);
      glow.color
        .copy(evening)
        .lerp(noon, Math.min(1, height * 1.5))
        .multiplyScalar(height > 0 ? 1.15 : 0.16);
      (halo.material as THREE.MeshBasicMaterial).opacity = height > 0 ? 0.35 + height * 0.65 : 0;
      halo.scale.setScalar(0.9 + height * 0.5);
      sun.position.set(lamp.position.x * 1.5, 0.7 + lamp.position.y * 1.4, 2.4);
      sun.color.copy(evening).lerp(noon, Math.min(1, height * 1.5));
      sun.intensity = 0.15 + bright * 3.2;
      sky.intensity = 0.3 + bright * 0.75;
      scene.environmentIntensity = 0.22 + bright * 0.75;
      scene.backgroundIntensity = 0.32 + bright * 0.75;

      const powered = day.out ? 0 : 1;
      windows.emissiveIntensity = powered * (0.25 + (1 - Math.min(1, height * 2)) * 2.1);
      const full = day.battery / rules.battery;
      level.scale.y = Math.max(0.004, full * GLASS.tall);
      level.position.y = GLASS.low + level.scale.y / 2;
      // Quasi vuota: la luce del cilindro trema.
      juice.emissiveIntensity = full < 0.15 ? 0.6 + Math.sin(time * 12) * 0.4 : 0.75;
      hand.rotation.z = -Math.max(-1, Math.min(1, needle / DIAL.most)) * DIAL.sweep;
      plots.forEach(({ progress, lights, run }, i) => {
        const machine = day.machines[i]!;
        const part = Math.min(1, machine.done / MACHINES[machine.id].hours);
        progress.geometry.setDrawRange(0, Math.round(part * LONG) * SIDES * 6);
        lights.emissiveIntensity = machine.on && powered ? 1.8 : finished(machine) ? 0.5 : 0.04;
        run(time, machine.on && !day.out, machine.done);
      });
    },
    /** La pala gira quanto tira il vento. */
    blow(turned: number): void {
      rotor.rotation.z = -turned;
    },
    spot(what: 'dial' | number, into: THREE.Vector3): THREE.Vector3 {
      if (what === 'dial') return into.set(DIAL.x, DIAL.y, DIAL.z);
      plots[what]!.plot.getWorldPosition(into);
      into.y += 0.2;
      return into;
    },
    dispose: stage.dispose,
  };
}
