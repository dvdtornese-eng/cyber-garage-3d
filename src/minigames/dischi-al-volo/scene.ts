// Il fronte di un armadio vero: ripiani di dischi con la leva e la spia, il carrello dei ricambi a destra. Tutti i dischi
// si disegnano insieme, parte per parte: ogni posto ha la sua posa.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { serverRoom } from '../server-room';
import { mergeStill } from '../shell/merge';
import { createStage, painted, scatter } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import { COPY, SIZE, type Rack } from './logic';

/** Un disco, e il passo fra i posti. */
const DISK = { w: 0.43, h: 0.185, d: 0.5 };
const PITCH = { x: 0.455, y: 0.285 };
const FLYERS = 4;
const LIGHTS = 8;
/** Pixel lasciati vuoti fra la scena e le scritte del guscio. */
const MARGIN = 10;
const FOV = 24;

const LIME = new THREE.Color('#b8ff3a');
const AMBER = new THREE.Color('#ff9a1f');
const DARK = new THREE.Color('#1a2414');

/** Il fronte del disco: lamiera scura forata, l'etichetta con il codice, le viti. */
const front = () =>
  painted(512, 224, (c) => {
    const metal = c.createLinearGradient(0, 0, 0, 224);
    metal.addColorStop(0, '#5b666d');
    metal.addColorStop(0.5, '#3c464c');
    metal.addColorStop(1, '#2b3338');
    c.fillStyle = metal;
    c.fillRect(0, 0, 512, 224);
    for (let i = 0; i < 260; i++) {
      c.fillStyle = `rgba(255,255,255,${0.02 + scatter(i) * 0.04})`;
      c.fillRect(0, scatter(i + 9) * 224, 512, 1);
    }
    c.fillStyle = '#0d1215';
    for (let row = 0; row < 7; row++)
      for (let i = 0; i < 20; i++) {
        c.beginPath();
        c.arc(142 + i * 13 + (row % 2) * 6.5, 24 + row * 14, 4.6, 0, Math.PI * 2);
        c.fill();
      }
    c.fillStyle = '#e8e2d2';
    c.fillRect(24, 22, 92, 82);
    c.fillStyle = '#20272b';
    for (let i = 0; i < 26; i++) c.fillRect(31 + i * 3, 30, scatter(i) > 0.5 ? 2 : 1, 34);
    c.fillRect(31, 74, 58, 6);
    c.fillRect(31, 88, 40, 5);
    for (const [x, y] of [
      [14, 12],
      [498, 12],
      [14, 212],
      [498, 212],
    ] as const) {
      c.fillStyle = '#8a959b';
      c.beginPath();
      c.arc(x, y, 6, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#20272b';
      c.fillRect(x - 4, y - 1, 8, 2);
    }
  });

/** La targa di un ripiano: il numero del gruppo, inciso. */
const plate = (n: number) =>
  painted(128, 128, (c) => {
    c.fillStyle = '#20272b';
    c.fillRect(0, 0, 128, 128);
    c.strokeStyle = '#7f8b91';
    c.lineWidth = 5;
    c.strokeRect(8, 8, 112, 112);
    c.fillStyle = '#e9efe2';
    c.font = '700 84px "Chakra Petch", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(String(n), 64, 70);
  });

/** I montanti, con i fori quadrati dove si avvitano le guide. */
const post = () =>
  painted(64, 512, (c) => {
    c.fillStyle = '#454f55';
    c.fillRect(0, 0, 64, 512);
    for (let i = 0; i < 24; i++) {
      c.fillStyle = '#0b0f12';
      c.fillRect(22, 6 + i * 21.3, 20, 12);
      c.fillStyle = 'rgba(255,255,255,0.18)';
      c.fillRect(22, 18 + i * 21.3, 20, 2);
    }
  });

const halo = () =>
  painted(64, 64, (c) => {
    const soft = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    soft.addColorStop(0, 'rgba(255,255,255,1)');
    soft.addColorStop(0.3, 'rgba(255,255,255,0.35)');
    soft.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = soft;
    c.fillRect(0, 0, 64, 64);
  });

interface Pose {
  /** Quanto il disco sporge, in metri, e quanto è aperta la leva (0..1). */
  out: number;
  lever: number;
  /** Da quanto sta arrivando dal carrello; negativo = fermo. */
  flight: number;
  shake: number;
}

export const FLIGHT = 0.42;

export function createDiskScene(context: ShellContext, groups: number) {
  const stage = createStage(context, true);
  const { scene, camera, mesh, standard, keep } = stage;
  scene.background = keep(serverRoom());
  scene.environmentIntensity = 0.9;
  for (const light of scene.children) {
    if (light instanceof THREE.HemisphereLight) {
      light.color.set('#bfe6f2');
      light.groundColor.set('#2c5866');
      light.intensity = 1.5;
    } else if (light instanceof THREE.DirectionalLight && light.castShadow) {
      light.color.set('#ffe9cf');
      light.intensity = 2.6;
      light.position.set(-1.6, 2.6, 3.4);
    }
  }
  const count = groups * SIZE;
  const tall = groups * PITCH.y;
  const wide = SIZE * PITCH.x;
  const slotX = (i: number) => ((i % SIZE) - (SIZE - 1) / 2) * PITCH.x;
  const slotY = (i: number) => ((groups - 1) / 2 - Math.floor(i / SIZE)) * PITCH.y;

  // L'armadio.
  const frame = new THREE.Group();
  scene.add(frame);
  const steel = standard('#39434a', 0.42, 0.75);
  const pale = standard('#9aa6ab', 0.3, 0.9);
  const black = standard('#0a0e11', 0.85, 0.2);
  const gold = standard('#c99a3d', 0.35, 0.9);
  const holes = keep(new THREE.MeshStandardMaterial({ map: keep(post()), roughness: 0.45, metalness: 0.6 }));
  const side = wide / 2 + 0.17;
  for (const x of [-side, side]) {
    mesh(new RoundedBoxGeometry(0.09, tall + 0.34, 0.09, 2, 0.008), holes, [x, 0, -0.01], frame);
    mesh(
      new RoundedBoxGeometry(0.06, tall + 0.44, 0.62, 2, 0.012),
      steel,
      [x + Math.sign(x) * 0.08, 0, -0.33],
      frame,
    );
  }
  for (const y of [-1, 1])
    mesh(
      new RoundedBoxGeometry(wide + 0.58, 0.085, 0.66, 3, 0.016),
      steel,
      [0, y * (tall / 2 + 0.17), -0.3],
      frame,
    );
  mesh(new THREE.BoxGeometry(wide + 0.3, tall + 0.3, 0.02), black, [0, 0, -0.56], frame);
  for (let group = 0; group < groups; group++) {
    const y = slotY(group * SIZE);
    // Il ripiano sotto, e le guide fra un posto e l'altro.
    mesh(
      new RoundedBoxGeometry(wide + 0.26, 0.03, 0.56, 2, 0.006),
      pale,
      [0, y - DISK.h / 2 - 0.035, -0.28],
      frame,
    );
    for (let i = 0; i <= SIZE; i++)
      mesh(
        new THREE.BoxGeometry(0.012, DISK.h + 0.03, 0.5),
        steel,
        [(i - SIZE / 2) * PITCH.x, y, -0.29],
        frame,
      );
    for (let i = 0; i < SIZE; i++) {
      // In fondo al posto il connettore: si vede quando il disco non c'è.
      mesh(new RoundedBoxGeometry(0.16, 0.03, 0.03, 2, 0.006), black, [slotX(i), y - 0.02, -0.53], frame);
      mesh(new THREE.BoxGeometry(0.13, 0.008, 0.034), gold, [slotX(i), y - 0.02, -0.525], frame);
    }
    mesh(
      new THREE.BoxGeometry(0.1, 0.1, 0.012),
      new THREE.MeshStandardMaterial({ map: keep(plate(group + 1)), roughness: 0.5, metalness: 0.3 }),
      [-side + 0.005, y, 0.045],
      frame,
    );
  }
  // I cavi a destra, in fascio, e una ventola in alto.
  for (let i = 0; i < 5; i++) {
    const x = side + 0.17 + (i % 3) * 0.022;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, tall / 2 + 0.2, -0.22 + i * 0.02),
      new THREE.Vector3(x + 0.03, tall * 0.2, -0.16 + i * 0.015),
      new THREE.Vector3(x - 0.01, -tall * 0.25, -0.18),
      new THREE.Vector3(x + 0.02, -tall / 2 - 0.25, -0.2 + i * 0.02),
    ]);
    mesh(
      new THREE.TubeGeometry(curve, 20, 0.0105, 6),
      standard(['#d9722b', '#2f8c9c', '#d9722b', '#c8ced0', '#2f8c9c'][i]!, 0.55),
      [0, 0, 0],
      frame,
    );
  }

  // Il carrello dei ricambi: una pila di dischi nuovi, con la fascia lime.
  const cart = new THREE.Group();
  const cartAt = new THREE.Vector3(side + 0.62, -tall / 2 - 0.02, 0.2);
  cart.position.copy(cartAt);
  cart.rotation.y = -0.38;
  frame.add(cart);
  const fresh = standard('#4c575d', 0.45, 0.6);
  const band = standard('#a9ee2f', 0.5);
  band.emissive.set('#4f7a08');
  mesh(new RoundedBoxGeometry(0.6, 0.035, 0.5, 2, 0.01), pale, [0, -0.02, 0], cart);
  for (const [x, z] of [
    [-0.25, 0.2],
    [0.25, 0.2],
    [-0.25, -0.2],
    [0.25, -0.2],
  ] as const)
    mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.4, 8), steel, [x, -0.22, z], cart);
  const pile = groups > 1 ? 3 : 2;
  for (let i = 0; i < pile; i++) {
    const tilt = (scatter(i + 3) - 0.5) * 0.14;
    const one = new THREE.Group();
    one.position.set((scatter(i) - 0.5) * 0.03, 0.02 + i * 0.118, 0);
    one.rotation.y = tilt;
    cart.add(one);
    mesh(new RoundedBoxGeometry(DISK.w, 0.108, 0.36, 3, 0.012), fresh, [0, 0.05, 0], one);
    mesh(new THREE.BoxGeometry(DISK.w + 0.004, 0.022, 0.364), band, [0, 0.05, 0], one);
  }
  mergeStill(frame, [], keep);

  // I dischi, parte per parte. Gli ultimi posti sono quelli che stanno volando via.
  const total = count + FLYERS;
  const many = (geometry: THREE.BufferGeometry, material: THREE.Material, n: number, shadow = true) => {
    const node = new THREE.InstancedMesh(keep(geometry), keep(material), n);
    node.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    node.castShadow = node.receiveShadow = shadow;
    node.frustumCulled = false;
    keep(node);
    scene.add(node);
    return node;
  };
  const plain = (color: string) => new THREE.MeshBasicMaterial({ color, toneMapped: false });
  const bodies = many(
    new RoundedBoxGeometry(DISK.w, DISK.h, DISK.d, 3, 0.012).translate(0, 0, -DISK.d / 2),
    new THREE.MeshStandardMaterial({ color: '#414c52', roughness: 0.42, metalness: 0.7 }),
    total,
  );
  const fronts = many(
    new THREE.PlaneGeometry(DISK.w - 0.022, DISK.h - 0.02).translate(0, 0, 0.0015),
    new THREE.MeshStandardMaterial({ map: keep(front()), roughness: 0.5, metalness: 0.45 }),
    total,
  );
  // La leva: una barra incernierata a sinistra, con la presa arancione in punta.
  const bar = mergeGeometries(
    [
      new RoundedBoxGeometry(0.33, 0.032, 0.014, 2, 0.006).translate(0.165, 0, 0.02),
      new THREE.CylinderGeometry(0.011, 0.011, 0.046, 10).translate(0, 0, 0.014).toNonIndexed(),
    ].map((part) => (part.index ? part.toNonIndexed() : part)),
  );
  const levers = many(
    bar,
    new THREE.MeshStandardMaterial({ color: '#c3ccd0', roughness: 0.28, metalness: 0.9 }),
    total,
  );
  const grips = many(
    new RoundedBoxGeometry(0.07, 0.044, 0.026, 3, 0.01).translate(0.31, 0, 0.024),
    new THREE.MeshStandardMaterial({ color: '#e8762a', roughness: 0.45 }),
    total,
  );
  const lamps = many(new RoundedBoxGeometry(0.062, 0.028, 0.008, 3, 0.004), plain('#ffffff'), total, false);
  const halos = many(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: keep(halo()),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    }),
    total,
    false,
  );
  // Le lucine della copia, sotto ogni posto.
  const dots = many(new THREE.PlaneGeometry(0.034, 0.011), plain('#ffffff'), count * LIGHTS, false);
  // La striscia di ogni ripiano: lime se il gruppo è coperto, ambra se è scoperto.
  const strips = many(
    new RoundedBoxGeometry(0.014, DISK.h + 0.04, 0.014, 2, 0.006),
    plain('#ffffff'),
    groups * 2,
    false,
  );
  // Il contorno del posto vuoto da riempire, e quello del posto scelto con i tasti.
  const edge = (grow: number, thick: number) => {
    const [w, h] = [DISK.w + grow, DISK.h + grow];
    return mergeGeometries([
      new THREE.BoxGeometry(w, thick, thick).translate(0, h / 2, 0),
      new THREE.BoxGeometry(w, thick, thick).translate(0, -h / 2, 0),
      new THREE.BoxGeometry(thick, h, thick).translate(w / 2, 0, 0),
      new THREE.BoxGeometry(thick, h, thick).translate(-w / 2, 0, 0),
    ]);
  };
  const gaps = many(edge(-0.03, 0.008), plain('#b8ff3a'), count, false);
  const cursor = mesh(edge(0.014, 0.01), plain('#ffffff'), [0, 0, 0.03]);
  cursor.castShadow = cursor.receiveShadow = false;
  cursor.visible = false;

  const pose = new THREE.Object3D();
  const joint = new THREE.Object3D();
  pose.add(joint);
  const none = new THREE.Matrix4().makeScale(0, 0, 0);
  const color = new THREE.Color();
  const poses: Pose[] = Array.from({ length: count }, () => ({ out: 0, lever: 0, flight: -1, shake: 0 }));
  const flyers = Array.from({ length: FLYERS }, () => ({ from: -1, time: 0 }));
  let flyer = 0;

  /** Mette un disco dove dice `pose`: corpo, fronte, leva e spia. */
  function place(i: number, lever: number, light: THREE.Color, glow: number): void {
    pose.updateMatrix();
    bodies.setMatrixAt(i, pose.matrix);
    fronts.setMatrixAt(i, pose.matrix);
    joint.position.set(-DISK.w / 2 + 0.03, -0.058, 0);
    joint.rotation.set(0, -lever * 0.85, 0);
    joint.scale.setScalar(1);
    joint.updateMatrix();
    joint.matrix.premultiply(pose.matrix);
    levers.setMatrixAt(i, joint.matrix);
    grips.setMatrixAt(i, joint.matrix);
    joint.position.set(DISK.w / 2 - 0.062, 0.048, 0.003);
    joint.rotation.set(0, 0, 0);
    joint.updateMatrix();
    joint.matrix.premultiply(pose.matrix);
    lamps.setMatrixAt(i, joint.matrix);
    lamps.setColorAt(i, light);
    joint.position.z = 0.012;
    joint.scale.setScalar(Math.max(0.0001, glow));
    joint.updateMatrix();
    joint.matrix.premultiply(pose.matrix);
    halos.setMatrixAt(i, joint.matrix);
    halos.setColorAt(i, light);
  }
  const hide = (i: number) => {
    for (const part of [bodies, fronts, levers, grips, lamps, halos]) part.setMatrixAt(i, none);
  };

  let fitted = '';
  const fit = () => {
    const height = context.canvas.clientHeight || 562;
    const open = context.free();
    const above = open.top + MARGIN;
    const below = Math.max(0, height - open.bottom) + MARGIN;
    const key = `${height} ${above} ${below} ${camera.aspect}`;
    if (key === fitted) return;
    fitted = key;
    const free = Math.max(120, height - above - below);
    const need = Math.max(tall + 0.2, 0.8);
    // Ai lati ci stanno l'armadio e il carrello.
    const view = Math.max((need * height) / free, (wide + 1.85) / camera.aspect);
    const far = view / 2 / Math.tan(THREE.MathUtils.degToRad(FOV) / 2);
    const lift = ((above - below) / 2 / height) * view;
    camera.fov = FOV;
    camera.position.set(0.16 + far * 0.1, lift + far * 0.1, far);
    camera.lookAt(0.16, lift, 0);
    camera.updateProjectionMatrix();
  };
  const ray = new THREE.Raycaster();
  const wall = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const hit = new THREE.Vector3();

  return {
    scene,
    camera,
    /** Il posto sotto il puntatore, da -1 a 1 sui due assi; -1 se non c'è. */
    under(pointer: THREE.Vector2): number {
      ray.setFromCamera(pointer, camera);
      if (!ray.ray.intersectPlane(wall, hit)) return -1;
      const column = Math.floor((hit.x + wide / 2) / PITCH.x);
      const row = Math.floor((tall / 2 - hit.y) / PITCH.y);
      return column >= 0 && column < SIZE && row >= 0 && row < groups ? row * SIZE + column : -1;
    },
    spot: (i: number, into: THREE.Vector3) => into.set(slotX(i), slotY(i), 0),
    /** Il disco tolto cade via. */
    pull(i: number): void {
      flyers[flyer]!.from = i;
      flyers[flyer]!.time = 0;
      flyer = (flyer + 1) % FLYERS;
      poses[i]!.out = poses[i]!.lever = 0;
    },
    /** Il disco nuovo parte dal carrello. */
    bring(i: number): void {
      poses[i]!.flight = 0;
      poses[i]!.lever = 1;
    },
    /** Il disco sano resiste. */
    shake(i: number): void {
      poses[i]!.shake = 1;
    },
    choose(i: number): void {
      cursor.visible = i >= 0;
      if (i >= 0) cursor.position.set(slotX(i), slotY(i), 0.03);
    },
    draw(rack: Rack, time: number, delta: number, still: boolean, lost: number): void {
      fit();
      for (let i = 0; i < count; i++) {
        const disk = rack.disks[i]!;
        const at = poses[i]!;
        const beat = still ? 1 : 0.5 + 0.5 * Math.sin(time * 7);
        if (disk.state === 'empty') hide(i);
        else {
          const broken = disk.state === 'broken' || (lost >= 0 && Math.floor(i / SIZE) === lost);
          const open = broken ? 1 : 0;
          if (at.flight < 0) at.lever += (open - at.lever) * (still ? 1 : Math.min(1, delta * 14));
          at.out += ((broken ? 0.035 : 0) - at.out) * (still ? 1 : Math.min(1, delta * 14));
          at.shake = Math.max(0, at.shake - delta * 2.4);
          pose.rotation.set(0, 0, 0);
          pose.scale.setScalar(1);
          pose.position.set(slotX(i), slotY(i), at.out + Math.sin(at.shake * 22) * at.shake * 0.05);
          if (at.flight >= 0) {
            at.flight += delta;
            const part = Math.min(1, at.flight / FLIGHT);
            // Prima davanti al posto, poi dentro fino allo scatto.
            const over = Math.min(1, part / 0.6);
            const ease = over * over * (3 - 2 * over);
            const into = Math.max(0, (part - 0.6) / 0.4);
            pose.position.set(
              THREE.MathUtils.lerp(cartAt.x, slotX(i), ease),
              THREE.MathUtils.lerp(cartAt.y + 0.35, slotY(i), ease) + Math.sin(ease * Math.PI) * 0.12,
              0.62 - 0.1 * ease - 0.52 * into * into,
            );
            pose.rotation.y = -0.38 * (1 - ease);
            if (part === 1) {
              at.flight = -1;
              at.out = 0;
            }
          }
          const tired = disk.state === 'tired';
          const waiting = broken || tired;
          color.copy(waiting ? AMBER : LIME);
          if (tired) color.lerp(DARK, 1 - beat);
          place(i, at.lever, color, broken ? 0.38 : tired ? 0.05 + beat * 0.4 : 0.1);
        }
        // Lucine: si accendono una a una mentre il disco si riempie.
        const full = disk.state === 'copy' ? (disk.time / COPY) * LIGHTS : 0;
        for (let k = 0; k < LIGHTS; k++) {
          pose.rotation.set(0, 0, 0);
          pose.scale.setScalar(disk.state === 'copy' ? 1 : 0);
          pose.position.set(slotX(i) + (k - (LIGHTS - 1) / 2) * 0.046, slotY(i) - DISK.h / 2 - 0.034, 0.004);
          pose.updateMatrix();
          dots.setMatrixAt(i * LIGHTS + k, pose.matrix);
          dots.setColorAt(i * LIGHTS + k, k < full ? LIME : DARK);
        }
        pose.scale.setScalar(disk.state === 'empty' ? 1 + (still ? 0 : Math.sin(time * 6) * 0.025) : 0);
        pose.position.set(slotX(i), slotY(i), 0.01);
        pose.updateMatrix();
        gaps.setMatrixAt(i, pose.matrix);
      }
      flyers.forEach((old, k) => {
        const i = count + k;
        if (old.from < 0) return hide(i);
        old.time += delta;
        const t = old.time;
        if (t > 0.9) old.from = -1;
        const slide = Math.min(1, t / 0.18);
        const fall = Math.max(0, t - 0.16);
        pose.scale.setScalar(1);
        pose.position.set(
          slotX(old.from) - fall * 0.5,
          slotY(old.from) - fall * fall * 5,
          slide * 0.55 + fall * 0.4,
        );
        pose.rotation.set(fall * 2.2, fall * 0.6, -fall * 1.4);
        place(i, 1, AMBER, 0.05);
      });
      for (let group = 0; group < groups; group++) {
        const bare = rack.bare[group]!;
        const hurt = bare > 0 || lost === group;
        // Più il gruppo resta scoperto, più in fretta batte.
        const beat = still || !hurt ? 1 : 0.55 + 0.45 * Math.sin(time * (4 + Math.min(9, bare)));
        for (const at of [0, 1]) {
          pose.rotation.set(0, 0, 0);
          pose.scale.setScalar(1);
          pose.position.set((at ? 1 : -1) * (wide / 2 + 0.075), slotY(group * SIZE), 0.012);
          pose.updateMatrix();
          strips.setMatrixAt(group * 2 + at, pose.matrix);
          strips.setColorAt(group * 2 + at, color.copy(DARK).lerp(hurt ? AMBER : LIME, hurt ? beat : 0.75));
        }
      }
      for (const part of [bodies, fronts, levers, grips, lamps, halos, dots, strips, gaps]) {
        part.instanceMatrix.needsUpdate = true;
        if (part.instanceColor) part.instanceColor.needsUpdate = true;
      }
    },
    dispose: () => stage.dispose(),
  };
}
