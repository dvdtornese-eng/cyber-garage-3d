// Il secondo bancone dell'Area pausa, visto da chi serve: le macchine davanti, la mensola con le richieste, e dietro
// le persone del Garage nella stanza vera.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { addBreakRoom } from '../break-room';
import { mergeStill } from '../shell/merge';
import { createStage, painted, scatter } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import { FOOD } from './food';
import { createGuests } from './guests';
import { BURN, KINDS, TIMES, type Level, type Post } from './logic';

const MARGIN = 8;
const FOV = 26;
const PITCH = 0.2;
const TOP = 1;
const LEDGE = { y: 1.29, z: -0.34, deep: 0.25 };
const POST = { step: 0.53, z: 0.17 };
/** I posti davanti al bancone, e quanto stanno indietro le persone. */
const SEATS = [-0.74, 0, 0.74];
const STAND = -0.86;
const STRIP = 0.44;
/** Sulla mensola le cose sono un po' più grandi del vero: si leggono anche dal telefono. */
const SERVED = 1.4;

/** Ciò che una persona ha davanti. */
export interface Tray {
  who: number;
  wants: readonly number[];
  /** Le cose già arrivate sulla mensola. */
  here: boolean[];
  /** Da 1 a 0: quanta pazienza le resta. */
  left: number;
  /** Da 0 a 1: se le porta via. */
  taken: number;
  /** Da 0 a 1: appena arrivata, le richieste compaiono. */
  grown: number;
}
export interface Flight {
  kind: number;
  seat: number;
  slot: number;
  /** Da 1 a 0. */
  fly: number;
}

export function createBarScene(context: ShellContext, level: Level) {
  const stage = createStage(context, true);
  const { scene, camera, mesh, standard, keep } = stage;
  scene.background = new THREE.Color('#1a1512');
  scene.environmentIntensity = 0.55;
  for (const light of scene.children)
    if (light instanceof THREE.DirectionalLight && light.castShadow) {
      light.position.set(-1.3, 3.4, 1.9);
      light.target.position.set(0, 1, 0);
      scene.add(light.target);
      light.intensity = 2;
      Object.assign(light.shadow.camera, { left: -1.6, right: 1.6, top: 0.9, bottom: -0.9, near: 1, far: 5 });
      break;
    }
  const fill = new THREE.DirectionalLight('#ffe9d2', 1.1);
  fill.position.set(0.5, 2, 3);
  scene.add(fill);
  // La stanza vera gira intorno al bancone: alle spalle di chi aspetta c'è il banco grande con le mensole.
  const room = new THREE.Group();
  room.position.set(2.1, 0, 0.5);
  room.rotation.y = Math.PI / 2;
  scene.add(room);
  const leaveRoom = addBreakRoom(room, context.models);

  const still = new THREE.Group();
  scene.add(still);
  const chrome = standard('#cfd5d6', 0.22, 0.9);
  const black = standard('#1b1e20', 0.5, 0.15);
  const cream = standard('#efe5cf', 0.38);
  const orange = standard('#ee6f1e', 0.36);
  const walnut = standard('#5d3820', 0.5);
  const grain = keep(
    painted(512, 128, (c) => {
      c.fillStyle = '#9a6b42';
      c.fillRect(0, 0, 512, 128);
      for (let i = 0; i < 90; i++) {
        c.fillStyle = i % 3 ? 'rgba(60,32,12,0.16)' : 'rgba(255,214,160,0.14)';
        c.fillRect(
          scatter(i) * 512 - 60,
          scatter(i + 60) * 128,
          80 + scatter(i + 9) * 260,
          1 + scatter(i) * 2,
        );
      }
    }),
  );
  const wood = keep(new THREE.MeshStandardMaterial({ map: grain, roughness: 0.42 }));
  const glass = keep(
    new THREE.MeshStandardMaterial({
      color: '#dff3f5',
      roughness: 0.05,
      metalness: 0.1,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    }),
  );
  mesh(new RoundedBoxGeometry(2.5, 0.05, 0.86, 3, 0.016), wood, [0, TOP - 0.025, 0], still);
  mesh(new RoundedBoxGeometry(2.4, 0.9, 0.7, 3, 0.02), walnut, [0, 0.5, -0.02], still);
  mesh(new RoundedBoxGeometry(2.36, 0.022, LEDGE.deep, 3, 0.009), wood, [0, LEDGE.y - 0.011, LEDGE.z], still);
  for (const x of [-1.1, -0.37, 0.37, 1.1])
    mesh(
      new THREE.CylinderGeometry(0.014, 0.014, LEDGE.y - TOP, 12),
      chrome,
      [x, (LEDGE.y + TOP) / 2 - 0.01, LEDGE.z + 0.04],
      still,
    );

  // Ci sono solo le macchine che servono in questo livello, una accanto all'altra.
  const used = KINDS.map((_, kind) => level.kinds.includes(kind));
  const X = (kind: number) =>
    (Math.max(0, level.kinds.indexOf(kind)) - (level.kinds.length - 1) / 2) * POST.step;

  // I biscotti: un barattolo di vetro col coperchio di legno.
  const jar = new THREE.Group();
  jar.position.set(X(0), TOP + 0.02, POST.z);
  scene.add(jar);
  const pot = mesh(
    new THREE.LatheGeometry(
      [
        [0.001, 0],
        [0.105, 0],
        [0.118, 0.014],
        [0.118, 0.15],
        [0.095, 0.176],
        [0.095, 0.19],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
      32,
    ),
    glass,
    [0, 0, 0],
    jar,
  );
  pot.castShadow = false;
  pot.renderOrder = 3;
  const lid = new THREE.Group();
  lid.position.set(-0.1, 0.19, 0);
  jar.add(lid);
  mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.022, 32), walnut, [0.1, 0.011, 0], lid);
  mesh(new THREE.SphereGeometry(0.018, 14, 10), chrome, [0.1, 0.034, 0], lid);

  // La macchina del caffè.
  const machine = new THREE.Group();
  machine.position.set(X(1), TOP + 0.02, POST.z);
  if (used[1]) still.add(machine);
  mesh(new RoundedBoxGeometry(0.34, 0.045, 0.27, 3, 0.012), chrome, [0, 0.022, 0], machine);
  mesh(new THREE.BoxGeometry(0.27, 0.006, 0.15), black, [0, 0.046, 0.045], machine);
  mesh(new RoundedBoxGeometry(0.34, 0.27, 0.1, 3, 0.02), orange, [0, 0.16, -0.085], machine);
  mesh(new RoundedBoxGeometry(0.35, 0.095, 0.25, 4, 0.026), chrome, [0, 0.285, 0], machine);
  mesh(new RoundedBoxGeometry(0.3, 0.05, 0.012, 2, 0.006), black, [0, 0.287, 0.124], machine);
  mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.045, 24), black, [0, 0.222, 0.045], machine);
  mesh(
    new THREE.CylinderGeometry(0.01, 0.014, 0.12, 12).rotateX(Math.PI / 2 - 0.1),
    walnut,
    [0, 0.212, 0.13],
    machine,
  );
  mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.024, 8), chrome, [0, 0.192, 0.045], machine);
  for (const x of [-0.11, 0.11])
    mesh(
      new THREE.CylinderGeometry(0.019, 0.019, 0.016, 20).rotateX(Math.PI / 2),
      x < 0 ? cream : orange,
      [x, 0.287, 0.135],
      machine,
    );

  // Lo spremiagrumi.
  const press = new THREE.Group();
  press.position.set(X(2), TOP + 0.02, POST.z - 0.04);
  if (used[2]) still.add(press);
  const turned = (points: readonly (readonly [number, number])[], sides = 32) =>
    new THREE.LatheGeometry(
      points.map(([x, y]) => new THREE.Vector2(x, y)),
      sides,
    );
  mesh(
    turned([
      [0.001, 0],
      [0.085, 0],
      [0.092, 0.012],
      [0.07, 0.07],
      [0.066, 0.13],
      [0.1, 0.165],
      [0.108, 0.19],
      [0.1, 0.19],
      [0.06, 0.17],
      [0.001, 0.17],
    ]),
    cream,
    [0, 0, 0],
    press,
  );
  mesh(new THREE.CylinderGeometry(0.0935, 0.095, 0.014, 32), orange, [0, 0.018, 0], press);
  mesh(new RoundedBoxGeometry(0.032, 0.02, 0.09, 2, 0.008).rotateX(0.35), chrome, [0, 0.148, 0.1], press);
  mergeStill(still, [], keep);
  const half = new THREE.Group();
  half.position.set(X(2), TOP + 0.02 + 0.2, POST.z - 0.04);
  scene.add(half);
  mesh(
    new THREE.SphereGeometry(0.058, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    standard('#ff8b16', 0.55),
    [0, 0, 0],
    half,
  );
  mesh(new THREE.BoxGeometry(0.012, 0.006, 0.02), standard('#4f7d2f', 0.7), [0, 0.058, 0], half);
  const filling = mesh(
    new THREE.CylinderGeometry(0.032, 0.027, 0.09, 24).translate(0, 0.045, 0),
    standard('#ff9416', 0.3),
    [X(2), TOP + 0.026, POST.z + 0.11],
  );
  const tumbler = mesh(new THREE.CylinderGeometry(0.037, 0.03, 0.114, 24, 1, true), glass, [
    X(2),
    TOP + 0.02 + 0.057,
    POST.z + 0.11,
  ]);
  tumbler.castShadow = false;
  const stream = mesh(
    new THREE.CylinderGeometry(0.0035, 0.0028, 0.12, 8).translate(0, -0.06, 0),
    standard('#3b1f10', 0.3),
    [X(1), TOP + 0.2, POST.z + 0.045],
  );
  const spurt = mesh(
    new THREE.CylinderGeometry(0.0045, 0.003, 0.11, 8).translate(0, -0.055, 0),
    filling.material as THREE.Material,
    [X(2), TOP + 0.155, POST.z + 0.11],
  );

  // Il tostapane, con le fette che saltano su.
  const toaster = new THREE.Group();
  toaster.position.set(X(3), TOP + 0.02, POST.z);
  scene.add(toaster);
  const box = new THREE.Group();
  toaster.add(box);
  mesh(new RoundedBoxGeometry(0.32, 0.17, 0.19, 6, 0.05), cream, [0, 0.1, 0], box);
  mesh(new RoundedBoxGeometry(0.33, 0.03, 0.2, 3, 0.012), chrome, [0, 0.02, 0], box);
  for (const z of [-0.04, 0.04]) mesh(new THREE.BoxGeometry(0.2, 0.004, 0.034), black, [0, 0.1845, z], box);
  mesh(new RoundedBoxGeometry(0.014, 0.022, 0.05, 2, 0.005), black, [0.168, 0.14, 0], box);
  mesh(
    new THREE.CylinderGeometry(0.019, 0.019, 0.014, 20).rotateX(Math.PI / 2),
    orange,
    [0.09, 0.075, 0.1],
    box,
  );
  mergeStill(box, [], keep);
  const crumb = standard('#e0a65c', 0.8);
  const slices = new THREE.Group();
  toaster.add(slices);
  for (const z of [-0.04, 0.04]) {
    mesh(new RoundedBoxGeometry(0.15, 0.13, 0.022, 3, 0.01), crumb, [0, 0, z], slices);
  }
  mergeStill(slices, [], keep);
  const glowPaint = keep(new THREE.MeshBasicMaterial({ color: '#ff6a1a', transparent: true, fog: false }));
  const glow = mesh(
    new THREE.PlaneGeometry(0.2, 0.12).rotateX(-Math.PI / 2),
    glowPaint,
    [0, 0.187, 0],
    toaster,
  );
  glow.castShadow = false;

  // Piattini sotto le macchine, strisce luminose e tutto ciò che si mangia: pochi disegni, molte copie.
  const many = (geometry: THREE.BufferGeometry, material: THREE.Material, count: number) => {
    const made = keep(new THREE.InstancedMesh(keep(geometry), material, count));
    made.frustumCulled = false;
    scene.add(made);
    return made;
  };
  const plates = many(
    new RoundedBoxGeometry(0.47, 0.022, 0.42, 3, 0.01),
    keep(new THREE.MeshStandardMaterial({ roughness: 0.45 })),
    KINDS.length,
  );
  plates.receiveShadow = true;
  const strips = many(
    new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0),
    keep(new THREE.MeshBasicMaterial({ toneMapped: false, fog: false })),
    (KINDS.length + SEATS.length) * 2,
  );
  const shapes = FOOD.map((make) => keep(make()));
  const paint = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }));
  const ghostPaint = keep(
    new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.72, color: '#c9f3ff' }),
  );
  const solids = shapes.map((shape) => many(shape, paint, 20));
  const ghosts = shapes.map((shape) => many(shape, ghostPaint, SEATS.length));
  for (const one of solids) one.castShadow = one.receiveShadow = true;

  const puffs = Array.from({ length: 6 }, (_, i) => {
    const puff = new THREE.Sprite(
      keep(new THREE.SpriteMaterial({ map: i ? null : smoke(), transparent: true, depthWrite: false })),
    );
    scene.add(puff);
    return puff;
  });
  function smoke(): THREE.Texture {
    return keep(
      painted(64, 64, (c) => {
        const soft = c.createRadialGradient(32, 32, 0, 32, 32, 32);
        soft.addColorStop(0, 'rgba(255,255,255,0.8)');
        soft.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = soft;
        c.fillRect(0, 0, 64, 64);
      }),
    );
  }
  for (const puff of puffs) puff.material.map = puffs[0]!.material.map;

  const guests = createGuests(context, scene, SEATS, STAND, level.guests);

  const matrix = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const to = new THREE.Vector3();
  const size = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const tint = new THREE.Color();
  const spot = new THREE.Vector3();
  const counts = KINDS.map(() => 0);
  const floats = KINDS.map(() => 0);
  const add = (kind: number, scale: number, spin = 0) => {
    turn.setFromAxisAngle(up, spin);
    solids[kind]!.setMatrixAt(counts[kind]!++, matrix.compose(at, turn, size.setScalar(scale)));
  };
  const shelf = (seat: number, slot: number, all: number, into: THREE.Vector3) =>
    into.set(SEATS[seat]! + (slot - (all - 1) / 2) * 0.2, LEDGE.y, LEDGE.z);
  const bed = Array.from({ length: 9 }, (_, i) => ({
    x: Math.cos(i * 2.4) * (i % 3 ? 0.052 : 0.01),
    y: 0.006 + Math.floor(i / 3) * 0.036,
    z: Math.sin(i * 2.4) * (i % 3 ? 0.052 : 0.01),
  }));
  let bounce = 0;
  let popped = 0;
  let wasReady = false;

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
    const view = Math.max((1.03 * height) / free, 2.35 / camera.aspect);
    const far = view / 2 / Math.tan(THREE.MathUtils.degToRad(FOV) / 2);
    const lift = 1.375 + ((above - below) / 2 / height) * view;
    camera.fov = FOV;
    camera.position.set(0, lift + far * Math.sin(PITCH), far * Math.cos(PITCH) - 0.1);
    camera.lookAt(0, lift, -0.1);
    camera.updateProjectionMatrix();
  };

  return {
    scene,
    camera,
    fit,
    guests,
    used,
    /** Il posto di lavoro sotto il puntatore, oppure -1. */
    pick(pointer: THREE.Vector2): number {
      let best = 0.3;
      let found = -1;
      KINDS.forEach((_, kind) => {
        if (!used[kind]) return;
        spot.set(X(kind), TOP + 0.12, POST.z).project(camera);
        const far = Math.hypot((spot.x - pointer.x) * camera.aspect * 0.9, (spot.y - pointer.y) * 0.75);
        if (far >= best) return;
        best = far;
        found = kind;
      });
      return found;
    },
    place: (kind: number, into: THREE.Vector3) => into.set(X(kind), TOP + 0.15, POST.z),
    ask: (seat: number, into: THREE.Vector3) => into.set(SEATS[seat]!, LEDGE.y + 0.07, LEDGE.z),
    pose(now: {
      posts: readonly Post[];
      trays: readonly (Tray | null)[];
      flights: readonly Flight[];
      chosen: number;
      /** Da 1 a 0: il coperchio dei biscotti si alza. */
      lid: number;
      delta: number;
      time: number;
    }): void {
      const { posts, time } = now;
      counts.fill(0);
      floats.fill(0);
      let lit = 0;
      const strip = (x: number, y: number, z: number, wide: number, high: number, color: string) => {
        turn.identity();
        strips.setMatrixAt(
          lit,
          matrix.compose(at.set(x, y, z), turn, size.set(Math.max(0.001, wide), high, 1)),
        );
        strips.setColorAt(lit++, tint.set(color));
      };
      KINDS.forEach((_, kind) => {
        const post = posts[kind]!;
        const chosen = kind === now.chosen;
        turn.identity();
        at.set(X(kind), TOP + 0.009, POST.z);
        plates.setMatrixAt(kind, matrix.compose(at, turn, size.setScalar(used[kind] ? 1 : 0.0001)));
        plates.setColorAt(kind, tint.set(chosen ? '#ff7a1a' : '#2a2320'));
        if (!used[kind]) return;
        const pulse = 0.65 + Math.sin(time * 9) * 0.35;
        const [x, y, z] = [X(kind) - STRIP / 2 + 0.01, TOP + 0.009, POST.z + 0.2115];
        strip(x, y, z, STRIP - 0.02, 0.014, '#0d0b0a');
        if (post.state === 'busy')
          strip(x, y, z + 0.001, (STRIP - 0.02) * (post.for / TIMES[kind]!), 0.014, '#ffb020');
        else if (post.state === 'ready' || !TIMES[kind]) {
          const danger = level.burns && kind === 3 && post.for > BURN * 0.5;
          tint.set(danger ? '#ff4a1a' : '#b8ff3a').multiplyScalar(post.state === 'ready' ? pulse : 0.55);
          strip(x, y, z + 0.001, STRIP - 0.02, 0.014, `#${tint.getHexString()}`);
        } else if (post.state === 'burnt') strip(x, y, z + 0.001, STRIP - 0.02, 0.014, '#d42a12');
      });
      jar.visible = used[0]!;
      if (used[0]) {
        for (const [i, one] of bed.entries()) {
          at.set(X(0) + one.x, TOP + 0.03 + one.y, POST.z + one.z);
          turn.setFromAxisAngle(up, i);
          add(0, 1, i);
        }
        lid.rotation.z = Math.sin(now.lid * Math.PI) * 0.9;
      }
      const [brew, squeeze, heat] = [posts[1]!, posts[2]!, posts[3]!];
      stream.visible = brew.state === 'busy' && brew.for > 0.35;
      if (brew.state === 'busy' || brew.state === 'ready')
        add(1, 1, at.set(X(1), TOP + 0.066, POST.z + 0.045) && 0.5);
      half.visible = used[2]!;
      toaster.visible = used[3]!;
      half.rotation.y += squeeze.state === 'busy' ? now.delta * 14 : 0;
      half.position.y = TOP + 0.215 - (squeeze.state === 'busy' ? 0.012 + Math.sin(time * 20) * 0.003 : 0);
      const pour = squeeze.state === 'busy' ? squeeze.for / TIMES[2] : 0;
      tumbler.visible = used[2]! && squeeze.state !== 'ready';
      filling.visible = spurt.visible = pour > 0.05;
      filling.scale.y = Math.max(0.02, pour);
      if (squeeze.state === 'ready') add(2, 1, at.set(X(2), TOP + 0.02, POST.z + 0.11) && 0.3);

      const ready = heat.state === 'ready' || heat.state === 'burnt';
      if (ready && !wasReady) bounce = 1.1;
      wasReady = ready;
      bounce +=
        ((ready ? 1 : 0) - popped) * 90 * Math.min(now.delta, 0.03) - bounce * 9 * Math.min(now.delta, 0.03);
      popped += bounce * Math.min(now.delta, 0.03);
      slices.visible = heat.state !== 'idle';
      slices.position.y = 0.135 + (ready ? Math.max(0, popped) * 0.07 : 0);
      crumb.color.set(heat.state === 'burnt' ? '#2b1c14' : heat.state === 'ready' ? '#c9853c' : '#ecc489');
      glow.visible = heat.state === 'busy';
      glowPaint.opacity = 0.55 + Math.sin(time * 7) * 0.12;
      puffs.forEach((puff, i) => {
        const burnt = i >= 3;
        puff.visible = burnt ? heat.state === 'burnt' : brew.state === 'ready';
        if (!puff.visible) return;
        const life = (time * (burnt ? 0.55 : 0.7) + i / 3) % 1;
        const base = burnt ? TOP + 0.27 : TOP + 0.13;
        puff.position.set(
          X(burnt ? 3 : 1) + Math.sin(time * 2 + i * 2) * 0.014,
          base + life * 0.16,
          POST.z + 0.06,
        );
        puff.scale.setScalar((burnt ? 0.09 : 0.05) + life * (burnt ? 0.14 : 0.06));
        puff.material.color.set(burnt ? '#2c2724' : '#ffffff');
        puff.material.opacity = Math.sin(life * Math.PI) * (burnt ? 0.75 : 0.45);
      });

      now.trays.forEach((tray, seat) => {
        if (!tray) return;
        const all = tray.wants.length;
        const grown = tray.grown * (1 - tray.taken);
        tray.wants.forEach((kind, slot) => {
          shelf(seat, slot, all, at);
          if (tray.here[slot]) {
            at.z -= tray.taken * 0.3;
            at.y += Math.sin(tray.taken * Math.PI) * 0.06;
            add(kind, SERVED * (1 - tray.taken * 0.7), 0.4);
            return;
          }
          at.y += 0.014 + Math.sin(time * 3 + slot) * 0.006;
          turn.setFromAxisAngle(up, 0.4 + Math.sin(time * 1.4 + slot) * 0.25);
          ghosts[kind]!.setMatrixAt(
            floats[kind]!++,
            matrix.compose(at, turn, size.setScalar(Math.max(0.001, grown * SERVED))),
          );
        });
        if (!level.patience || grown < 0.5) return;
        const [x, y, z] = [SEATS[seat]! - 0.24, LEDGE.y - 0.012, LEDGE.z + LEDGE.deep / 2 + 0.002];
        strip(x, y, z, 0.48, 0.016, '#0d0b0a');
        strip(
          x,
          y,
          z + 0.001,
          0.48 * tray.left,
          0.016,
          tray.left > 0.5 ? '#b8ff3a' : tray.left > 0.25 ? '#ffb020' : '#ff3a1a',
        );
      });
      for (const { kind, seat, slot, fly } of now.flights) {
        const all = now.trays[seat]?.wants.length ?? 1;
        const soft = fly * fly * (3 - 2 * fly);
        at.set(X(kind), TOP + (kind === 3 ? 0.24 : 0.1), POST.z).lerp(shelf(seat, slot, all, to), 1 - soft);
        at.y += Math.sin(fly * Math.PI) * 0.22;
        add(kind, 1 + (SERVED - 1) * (1 - soft) + Math.sin(fly * Math.PI) * 0.25, 0.4 + fly * 3);
      }
      solids.forEach((one, kind) => {
        one.count = counts[kind]!;
        one.instanceMatrix.needsUpdate = true;
        ghosts[kind]!.count = floats[kind]!;
        ghosts[kind]!.instanceMatrix.needsUpdate = true;
      });
      strips.count = lit;
      strips.instanceMatrix.needsUpdate = plates.instanceMatrix.needsUpdate = true;
      if (strips.instanceColor) strips.instanceColor.needsUpdate = true;
      if (plates.instanceColor) plates.instanceColor.needsUpdate = true;
      guests.pose(now.delta);
    },
    dispose(): void {
      guests.dispose();
      leaveRoom();
      stage.dispose();
    },
  };
}
