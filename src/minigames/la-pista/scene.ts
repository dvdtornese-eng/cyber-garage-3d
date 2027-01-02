// La pista montata sul pavimento dell'Officina: pezzi di plastica con le guide di metallo, cordoli dove bisogna
// rallentare, pile di gomme all'esterno delle curve, un ponte di assi.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeStill } from '../shell/merge';
import { createStage, painted, scatter } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import { S, buildCar } from './car';
import { AWAY, TOP, find, spotAt, trace, type Car, type Level, type Race, type Spot } from './logic';

const MARGIN = 8;
const FOV = 24;
/** Da quanto in alto si guarda: nelle finestre larghe e basse un po' meno, così la pista riempie lo schermo. */
const PITCH = { tall: 0.92, low: 0.74 };
/** La pista: metà larghezza e spessore, in decimetri. */
const HALF = 1.42;
const THICK = 0.14;
/** Sopra questa velocità una curva chiede di rallentare: lì c'è il cordolo. */
const CALM = 11.5;
const PIECE = 4.2;

const floor = () =>
  painted(1024, 640, (c) => {
    c.fillStyle = '#57554f';
    c.fillRect(0, 0, 1024, 640);
    for (let i = 0; i < 260; i++) {
      const [x, y, r] = [scatter(i) * 1024, scatter(i + 300) * 640, 20 + scatter(i + 600) * 90];
      const blot = c.createRadialGradient(x, y, 0, x, y, r);
      blot.addColorStop(0, i % 2 ? 'rgba(122,118,108,0.13)' : 'rgba(38,36,34,0.14)');
      blot.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = blot;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 1800; i++) {
      c.fillStyle = i % 3 ? 'rgba(20,19,18,0.25)' : 'rgba(190,184,168,0.2)';
      c.fillRect(scatter(i + 11) * 1024, scatter(i + 5011) * 640, 1.6, 1.6);
    }
    // I giunti del cemento e la riga gialla consumata dei posti di lavoro.
    c.strokeStyle = 'rgba(24,23,22,0.75)';
    c.lineWidth = 3;
    for (const x of [170, 512, 854]) c.strokeRect(x, -10, 0.1, 660);
    c.strokeRect(-10, 322, 1044, 0.1);
    c.strokeStyle = 'rgba(232,166,32,0.75)';
    c.lineWidth = 13;
    c.setLineDash([190, 9, 60, 5]);
    c.strokeRect(46, 30, 932, 580);
    c.setLineDash([]);
  });

/** Un pezzo di pista visto da sopra: di traverso le guide e i bordi, per il lungo la giunta. */
const plastic = () =>
  painted(256, 256, (c) => {
    c.fillStyle = '#2b2d30';
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) {
      c.fillStyle = i % 2 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.12)';
      c.fillRect(scatter(i) * 256, scatter(i + 1000) * 256, 2, 2);
    }
    const at = (aside: number) => (aside / (HALF * 2) + 0.5) * 256;
    c.fillStyle = '#efe9da';
    for (const aside of [-1.28, 1.28]) c.fillRect(at(aside) - 4, 0, 8, 256);
    for (const aside of [-0.66, 0.66]) {
      c.fillStyle = '#a9afb2';
      c.fillRect(at(aside) - 9, 0, 5, 256);
      c.fillRect(at(aside) + 4, 0, 5, 256);
      c.fillStyle = '#08090a';
      c.fillRect(at(aside) - 3, 0, 6, 256);
    }
    c.fillStyle = '#efe9da';
    for (let y = 16; y < 256; y += 64) c.fillRect(126, y, 4, 30);
    c.fillStyle = 'rgba(0,0,0,0.65)';
    c.fillRect(0, 0, 256, 3);
  });
const kerb = () =>
  painted(32, 64, (c) => {
    c.fillStyle = '#f5ecd8';
    c.fillRect(0, 0, 32, 64);
    c.fillStyle = '#f0641c';
    c.fillRect(0, 0, 32, 32);
  });
const checks = () =>
  painted(128, 32, (c) => {
    for (let x = 0; x < 16; x++)
      for (let y = 0; y < 4; y++) {
        c.fillStyle = (x + y) % 2 ? '#15130f' : '#f7f2e4';
        c.fillRect(x * 8, y * 8, 8, 8);
      }
  });
/** L'acqua: scura e lucida, con il bordo chiaro dove finisce. */
const water = () =>
  painted(128, 256, (c) => {
    c.clearRect(0, 0, 128, 256);
    const blots = (grow: number) => {
      c.beginPath();
      for (let i = 0; i < 26; i++) {
        const [x, y] = [20 + scatter(i) * 88, 36 + (i / 26) * 186];
        c.moveTo(x, y);
        c.ellipse(x, y, 15 + scatter(i + 9) * 28 + grow, 17 + scatter(i + 4) * 14 + grow, 0, 0, 7);
      }
      c.fill();
    };
    c.filter = 'blur(1.5px)';
    c.fillStyle = 'rgba(190,232,240,0.75)';
    blots(1.5);
    c.globalCompositeOperation = 'destination-out';
    c.fillStyle = '#000';
    blots(-2);
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = 'rgba(66,112,128,0.5)';
    blots(-1);
    c.filter = 'blur(2px)';
    c.strokeStyle = 'rgba(214,244,250,0.6)';
    c.lineWidth = 2.5;
    for (let i = 0; i < 7; i++) {
      c.beginPath();
      c.ellipse(34 + scatter(i + 60) * 60, 56 + i * 24, 9 + scatter(i + 70) * 12, 4, 0.2, 3.4, 5.6);
      c.stroke();
    }
  });
const puff = () =>
  painted(64, 64, (c) => {
    const soft = c.createRadialGradient(32, 32, 1, 32, 32, 31);
    soft.addColorStop(0, 'rgba(255,236,190,1)');
    soft.addColorStop(0.3, 'rgba(255,160,50,0.7)');
    soft.addColorStop(1, 'rgba(255,110,20,0)');
    c.fillStyle = soft;
    c.fillRect(0, 0, 64, 64);
  });
const beam = () =>
  painted(128, 128, (c) => {
    c.filter = 'blur(7px)';
    const soft = c.createRadialGradient(8, 64, 4, 8, 64, 112);
    soft.addColorStop(0, 'rgba(255,236,180,0.6)');
    soft.addColorStop(1, 'rgba(255,214,130,0)');
    c.fillStyle = soft;
    c.beginPath();
    c.moveTo(10, 50);
    c.lineTo(124, 18);
    c.lineTo(124, 110);
    c.lineTo(10, 78);
    c.fill();
  });
/** Il segno sopra la propria macchina. */
const arrow = () =>
  painted(64, 64, (c) => {
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(10, 14);
    c.lineTo(54, 14);
    c.lineTo(32, 54);
    c.closePath();
    c.strokeStyle = '#14170c';
    c.lineWidth = 10;
    c.stroke();
    c.fillStyle = '#a8f030';
    c.fill();
  });

export function createTrackScene(context: ShellContext, level: Level) {
  const stage = createStage(context, true);
  const { scene, camera, mesh, standard, keep } = stage;
  scene.background = new THREE.Color('#1d1b19');
  scene.environmentIntensity = level.night ? 0.16 : 0.6;
  for (const light of scene.children) {
    if (light instanceof THREE.HemisphereLight) light.intensity = level.night ? 0.28 : 0.7;
    if (!(light instanceof THREE.DirectionalLight)) continue;
    if (!light.castShadow) {
      light.intensity = level.night ? 0.5 : 0.8;
      continue;
    }
    light.position.set(-1.6, 3.2, 1.2);
    light.intensity = level.night ? 0.3 : 2.5;
    light.color.set(level.night ? '#8fb2ff' : '#ffe6c6');
    Object.assign(light.shadow.camera, { left: -1.6, right: 1.6, top: 1.1, bottom: -1.1, near: 1, far: 6 });
  }

  const still = new THREE.Group();
  scene.add(still);
  const ground = mesh(
    new THREE.PlaneGeometry(5.6, 3.5).rotateX(-Math.PI / 2),
    keep(new THREE.MeshStandardMaterial({ map: keep(floor()), roughness: 0.72 })),
    [0, 0, -0.1],
  );
  ground.castShadow = false;

  const middle = trace(level, 0);
  const count = middle.spots.length;
  /** Una striscia lungo la pista: ogni bordo è [quanto di lato, quanto in alto, dove cade nella figura]. */
  function ribbon(
    edges: readonly (readonly [number, number, number])[],
    from: number,
    to: number,
    tile: number,
  ): THREE.BufferGeometry {
    const steps = to - from;
    const wide = edges.length;
    const place = new Float32Array((steps + 1) * wide * 3);
    const uv = new Float32Array((steps + 1) * wide * 2);
    const index: number[] = [];
    for (let i = 0; i <= steps; i++) {
      const at = from + i;
      const { x, z, dx, dz, high } = middle.spots[at % count]!;
      const run = middle.way[at % count]! + (at >= count ? middle.long : 0);
      edges.forEach(([aside, up, across], k) => {
        const n = i * wide + k;
        place.set([(x - dz * aside) * S, (high + up) * S, (z + dx * aside) * S], n * 3);
        uv.set([across, run / tile], n * 2);
        if (i < steps && k < wide - 1) index.push(n, n + 1, n + wide, n + 1, n + wide + 1, n + wide);
      });
    }
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.BufferAttribute(place, 3));
    shape.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    shape.setIndex(index);
    shape.computeVertexNormals();
    return shape;
  }
  const road = keep(plastic());
  road.wrapT = THREE.RepeatWrapping;
  road.anisotropy = 8;
  const tarmac = keep(new THREE.MeshStandardMaterial({ map: road, roughness: 0.55, side: THREE.DoubleSide }));
  mesh(
    ribbon(
      [
        [-HALF, 0, 0],
        [-HALF, THICK, 0],
        [HALF, THICK, 1],
        [HALF, 0, 1],
      ],
      0,
      count,
      middle.long / Math.round(middle.long / PIECE),
    ),
    tarmac,
    [0, 0, 0],
  );

  // I cordoli: solo dove bisogna lasciare il tasto. Dicono a chi gioca che cosa fare prima ancora di leggere.
  const tight = middle.spots.map((_, i) => CALM ** 2 * Math.abs(middle.bend[i]!) > middle.grip[i]!);
  const paint = keep(kerb());
  paint.wrapT = THREE.RepeatWrapping;
  const warn = keep(new THREE.MeshStandardMaterial({ map: paint, roughness: 0.5, side: THREE.DoubleSide }));
  const marks: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    if (!tight[i] || tight[(i + count - 1) % count]) continue;
    let long = 1;
    while (tight[(i + long) % count] && long < count) long++;
    if (long < 6) continue;
    for (const side of [-1, 1]) {
      const [a, b] = [side * HALF, side * (HALF + 0.3)];
      const edges = [
        [a, THICK + 0.01, 0],
        [(a + b) / 2, THICK + 0.05, 0.5],
        [b, 0, 1],
      ] as const;
      marks.push(ribbon(side > 0 ? edges : [...edges].reverse(), i, i + long, 1));
    }
  }
  for (const mark of marks) mesh(mark, warn, [0, 0, 0], still);

  const spot: Spot = { x: 0, z: 0, dx: 1, dz: 0, high: 0 };
  /** Mette un oggetto lungo la pista, girato come la corsa. */
  const along = (node: THREE.Object3D, i: number, aside: number, up: number) => {
    const { x, z, dx, dz, high } = middle.spots[((i % count) + count) % count]!;
    node.position.set((x - dz * aside) * S, (high + up) * S, (z + dx * aside) * S);
    node.rotation.y = Math.atan2(-dz, dx);
  };
  const clear = (x: number, z: number, far: number) =>
    middle.spots.every((other) => Math.hypot(other.x - x, other.z - z) > far);

  const rubber = standard('#1a1a1b', 0.8);
  const cream = standard('#efe6d0', 0.6);
  const orange = standard('#f0701c', 0.42);
  const steel = standard('#b9c0c3', 0.3, 0.85);
  const plank = standard('#b98a55', 0.65);

  // Le pile di gomme all'esterno delle curve più strette.
  const ring = new THREE.TorusGeometry(0.027, 0.0135, 8, 16).rotateX(Math.PI / 2);
  for (let i = 0; i < count; i += 9) {
    if (!tight[i] || CALM ** 2 * Math.abs(middle.bend[i]!) < middle.grip[i]! * 1.35) continue;
    const { x, z, dx, dz, high } = middle.spots[i]!;
    const aside = -Math.sign(middle.bend[i]!) * (HALF + 0.85);
    const [px, pz] = [x - dz * aside, z + dx * aside];
    if (high > 0.05 || !clear(px, pz, HALF + 0.6)) continue;
    for (let k = 0; k < 3; k++)
      mesh(ring.clone(), k === 1 ? cream : rubber, [px * S, 0.0135 + k * 0.025, pz * S], still);
  }

  // Il ponte: pilastri di assi e due sponde arancioni.
  if (level.bridge) {
    for (let i = 0; i < count; i += 7) {
      const { high } = middle.spots[i]!;
      if (high < 0.25) continue;
      for (const side of [-1, 1]) {
        const post = mesh(new THREE.BoxGeometry(0.018, high * S, 0.022), plank, [0, 0, 0], still);
        along(post, i, side * (HALF - 0.12), -high / 2);
        // Niente pilastri in mezzo alla strada che passa sotto.
        const blocked = middle.spots.some(
          (other) =>
            other.high < 0.3 &&
            Math.hypot(other.x - post.position.x / S, other.z - post.position.z / S) < HALF + 0.25,
        );
        if (blocked) post.removeFromParent();
      }
    }
    const [from, , , to] = level.bridge.map((k) => Math.round(k * count)) as [number, number, number, number];
    for (const side of [-1, 1]) {
      const a = side * (HALF - 0.02);
      const wall = [
        [a, THICK, 0],
        [a, THICK + 0.3, 1],
        [a + side * 0.07, THICK + 0.3, 1],
        [a + side * 0.07, THICK, 0],
      ] as const;
      const guard = mesh(
        ribbon(side > 0 ? wall : [...wall].reverse(), from + 8, to - 8, 1),
        orange,
        [0, 0, 0],
        still,
      );
      guard.receiveShadow = true;
    }
  }

  // La partenza: scacchi in terra e un portale con tre luci.
  const line = mesh(
    new THREE.PlaneGeometry(0.05, HALF * 2 * S * 0.97).rotateX(-Math.PI / 2),
    keep(new THREE.MeshStandardMaterial({ map: keep(checks()), roughness: 0.6 })),
    [0, 0, 0],
  );
  (line.geometry.getAttribute('uv') as THREE.BufferAttribute).set([0, 0, 0, 1, 1, 0, 1, 1].map((n) => n));
  along(line, 0, 0, THICK + 0.012);
  line.castShadow = false;
  const gate = new THREE.Group();
  along(gate, 4, 0, 0);
  scene.add(gate);
  for (const side of [-1, 1]) {
    mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.25, 12), steel, [0, 0.125, side * 0.175], gate);
    mesh(new THREE.CylinderGeometry(0.03, 0.034, 0.014, 20), rubber, [0, 0.007, side * 0.175], gate);
  }
  mesh(new RoundedBoxGeometry(0.03, 0.05, 0.37, 3, 0.008), orange, [0, 0.245, 0], gate);
  mergeStill(gate, [], keep);
  const off = standard('#3a1712', 0.4);
  const lit = (color: string, strong: number) =>
    keep(
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: strong, roughness: 0.4 }),
    );
  const red = lit('#ff3a22', 1.7);
  const green = lit('#8fe61c', 1.7);
  // Le luci si vedono da sopra, da dove guarda chi gioca.
  const lamps = [-0.1, 0, 0.1].map((z) =>
    mesh(new THREE.SphereGeometry(0.021, 16, 12), off, [0, 0.272, z], gate),
  );

  // In giro per terra: coni, una cassetta, un rotolo di nastro, dove la pista non passa.
  const cone = new THREE.ConeGeometry(0.032, 0.085, 18, 1).translate(0, 0.045, 0);
  const band = new THREE.CylinderGeometry(0.0165, 0.0225, 0.018, 18).translate(0, 0.048, 0);
  for (const [x, z] of [
    [-12.6, -5.8],
    [12.7, -5.9],
    [-12.8, 5.9],
    [12.6, 5.7],
    [-4, 0.4],
    [4.4, -0.6],
    [0, 7],
  ] as const) {
    if (!clear(x, z, HALF + 0.7)) continue;
    mesh(cone.clone(), orange, [x * S, 0, z * S], still);
    mesh(band.clone(), cream, [x * S, 0, z * S], still);
    mesh(new RoundedBoxGeometry(0.075, 0.008, 0.075, 2, 0.003), orange, [x * S, 0.004, z * S], still);
  }
  const box = standard('#c43420', 0.4);
  const [bx, bz] = [-1, -0.2];
  if (clear(bx, bz, HALF + 1.5)) {
    mesh(new RoundedBoxGeometry(0.24, 0.09, 0.13, 3, 0.01), box, [bx * S, 0.045, bz * S], still).rotation.y =
      0.3;
    mesh(
      new RoundedBoxGeometry(0.245, 0.02, 0.135, 3, 0.008),
      steel,
      [bx * S, 0.092, bz * S],
      still,
    ).rotation.y = 0.3;
    const handle = mesh(
      new THREE.TorusGeometry(0.035, 0.007, 8, 20, Math.PI),
      rubber,
      [bx * S, 0.1, bz * S],
      still,
    );
    handle.rotation.y = 0.3;
  }
  mergeStill(still, [], keep);

  if (level.puddle) {
    const [from, to] = [level.puddle.from, level.puddle.to].map((k) => Math.round(k * count)) as [
      number,
      number,
    ];
    const long = middle.way[to]! - middle.way[from]!;
    const shape = ribbon(
      [
        [-HALF - 0.35, THICK + 0.02, 0],
        [HALF + 0.35, THICK + 0.02, 1],
      ],
      from,
      to,
      long,
    );
    const uv = shape.getAttribute('uv') as THREE.BufferAttribute;
    const first = uv.getY(0);
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) - first);
    const wet = mesh(
      shape,
      keep(
        new THREE.MeshStandardMaterial({
          map: keep(water()),
          transparent: true,
          depthWrite: false,
          roughness: 0.04,
          metalness: 0.25,
          envMapIntensity: 2,
          side: THREE.DoubleSide,
        }),
      ),
      [0, 0, 0],
    );
    wet.castShadow = false;
  }

  // Di notte i bordi hanno una fila di led, e le macchine i fari.
  if (level.night) {
    const dots: THREE.BufferGeometry[] = [];
    const bead = new THREE.SphereGeometry(0.0065, 8, 6);
    const led = lit('#ffb24a', 1.6);
    const row = new THREE.Group();
    scene.add(row);
    for (let i = 0; i < count; i += 6)
      for (const side of [-1, 1]) {
        const dot = mesh(bead.clone(), led, [0, 0, 0], row);
        along(dot, i, side * (HALF + 0.02), THICK + 0.05);
        dot.castShadow = false;
        dots.push(dot.geometry);
      }
    mergeStill(row, [], keep);
  }

  const mine = buildCar(stage, '#f07316', '#fff3da', '7');
  const other = level.rival ? buildCar(stage, '#1d8c86', '#f4e6b0', '3') : null;
  const fire = keep(puff());
  const glow = keep(beam());
  const cars = [mine, other].map((car) => {
    if (!car) return null;
    scene.add(car.group);
    const spark = new THREE.Sprite(
      keep(
        new THREE.SpriteMaterial({
          map: fire,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
          transparent: true,
        }),
      ),
    );
    spark.position.set(-0.09, 0.015, 0);
    car.group.add(spark);
    if (level.night) {
      const light = mesh(
        new THREE.PlaneGeometry(0.42, 0.26).rotateX(-Math.PI / 2),
        keep(
          new THREE.MeshBasicMaterial({
            map: glow,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            fog: false,
            toneMapped: false,
          }),
        ),
        [0.31, 0.008, 0],
        car.group,
      );
      light.castShadow = light.receiveShadow = false;
    }
    return { ...car, spark };
  });
  // Da fermo o in corsa, un triangolo lime dice qual è la propria.
  const pointer = new THREE.Sprite(
    keep(new THREE.SpriteMaterial({ map: keep(arrow()), depthTest: false, toneMapped: false })),
  );
  pointer.scale.setScalar(0.085);
  scene.add(pointer);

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
    const low = (camera.aspect * height) / free > 2.3;
    const pitch = low ? PITCH.low : PITCH.tall;
    const view = Math.max(((low ? 1.02 : 1.24) * height) / free, 2.98 / camera.aspect);
    const far = view / 2 / Math.tan(THREE.MathUtils.degToRad(FOV) / 2);
    const aim = 0.02 - (((above - below) / 2 / height) * view) / Math.sin(pitch);
    camera.fov = FOV;
    camera.position.set(0, far * Math.sin(pitch), aim + far * Math.cos(pitch));
    camera.lookAt(0, 0, aim);
    camera.updateProjectionMatrix();
  };

  function put(car: Car, index: number, time: number): void {
    const model = cars[index];
    if (!model) return;
    const { group, body, spark } = model;
    spotAt(car.lane, car.run, spot);
    const [i] = find(car.lane, car.run);
    const heading = Math.atan2(-spot.dz, spot.dx);
    group.position.set(spot.x * S, (spot.high + THICK) * S, spot.z * S);
    group.rotation.set(0, heading, Math.atan(car.lane.slope[i]!), 'YXZ');
    const fast = car.speed / TOP;
    const jolt = Math.sin(time * 47 + index) * 0.0006 * fast;
    if (!car.out) {
      // Scodinzola: il muso resta nella guida, la coda va verso l'esterno.
      const tail = car.slide * 0.62 + Math.max(0, car.strain - 0.7) * 0.12;
      body.rotation.set(-car.side * Math.min(0.1, car.strain * 0.05), car.side * tail * -1, 0);
      body.position.set(0, jolt, car.side * tail * -0.03);
      spark.visible = car.strain > 0.9 && fast > 0.2;
      spark.scale.setScalar(0.05 + Math.abs(Math.sin(time * 61)) * 0.07);
      return;
    }
    // Fuori: vola dritta, fa una capriola, poi torna al suo posto dall'alto.
    const k = car.out / AWAY;
    spark.visible = k < 0.12;
    if (k < 0.72) {
      const t = k / 0.72;
      body.position.set(
        0.5 * t * (1.6 - t),
        Math.abs(Math.sin(Math.min(1, t * 1.3) * Math.PI)) * 0.13,
        -car.side * 0.3 * t,
      );
      body.rotation.set(car.side * Math.min(1, t * 1.3) * -Math.PI * 2, -car.side * t * 2.4, 0);
    } else {
      const t = (k - 0.72) / 0.28;
      body.position.set(0, 0.22 * (1 - t) ** 2, 0);
      body.rotation.set(0, 0, 0);
    }
  }

  return {
    scene,
    camera,
    fit,
    car: (into: THREE.Vector3) => into.copy(mine.group.position),
    pose(race: Race, time: number): void {
      put(race.me, 0, time);
      if (race.rival) put(race.rival, 1, time);
      pointer.visible = !race.me.out;
      pointer.position.copy(mine.group.position);
      pointer.position.y += 0.17 + Math.sin(time * 5) * 0.008;
      // Tre luci rosse che si accendono, poi tutte verdi.
      const step = race.count > 0 ? Math.min(3, 3 - Math.ceil(race.count / 0.8) + 1) : 4;
      lamps.forEach((lamp, i) => {
        lamp.material = race.count <= 0 ? (race.time < 1.5 ? green : off) : i < step ? red : off;
      });
    },
    dispose: stage.dispose,
  };
}
