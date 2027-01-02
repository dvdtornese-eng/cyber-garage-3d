// Il pavimento lucidato della stanza di robotica: casse, tappeti, sponde, la ricarica e il robottino che scivola.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeStill } from '../shell/merge';
import { createStage, painted, scatter } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import type { Floor } from './logic';

/** Pixel lasciati vuoti fra la scena e le scritte del guscio. */
const MARGIN = 10;
const FOV = 24;
/** Quanto si guarda dall'alto, in radianti. */
const TILT = 0.9;
/** Il robottino è il protagonista: più grande delle cose intorno, che restano basse e non lo coprono. */
const HERO = 1.34;
const LOW = 0.74;
const BUBBLES = 40;
const DOTS = 64;

/** Resina lucida: una lastra per casella, i graffi delle ruote e le lampade che ci si specchiano. */
const resin = ({ wide, tall }: Floor) =>
  painted(1024, Math.round((1024 * tall) / wide), (c) => {
    const size = 1024 / wide;
    const high = size * tall;
    c.fillStyle = '#3c6a74';
    c.fillRect(0, 0, 1024, high);
    for (let y = 0; y < tall; y++)
      for (let x = 0; x < wide; x++) {
        c.fillStyle = (x + y) % 2 ? 'rgba(255,255,255,0.055)' : 'rgba(0,10,16,0.1)';
        c.fillRect(x * size, y * size, size, size);
      }
    c.strokeStyle = 'rgba(8,24,30,0.5)';
    c.lineWidth = 3;
    for (let x = 1; x < wide; x++) c.strokeRect(x * size, -4, 0.01, high + 8);
    for (let y = 1; y < tall; y++) c.strokeRect(-4, y * size, 1032, 0.01);
    for (let i = 0; i < 60; i++) {
      c.strokeStyle = `rgba(${i % 3 ? '220,240,244' : '10,24,28'},${0.03 + scatter(i) * 0.07})`;
      c.lineWidth = 0.8 + scatter(i + 9) * 2;
      c.beginPath();
      c.arc(
        scatter(i + 4) * 1024,
        scatter(i + 60) * high,
        20 + scatter(i + 90) * 130,
        i,
        i + 0.5 + scatter(i) * 0.9,
      );
      c.stroke();
    }
    for (let i = 0; i < 3; i++) {
      const x = (i + 0.5) * 340;
      const glow = c.createRadialGradient(x, high * 0.2, 0, x, high * 0.2, 260);
      glow.addColorStop(0, 'rgba(255,236,204,0.34)');
      glow.addColorStop(1, 'rgba(255,236,204,0)');
      c.fillStyle = glow;
      c.fillRect(x - 260, 0, 520, high);
    }
  });

const concrete = () =>
  painted(512, 512, (c) => {
    c.fillStyle = '#4b4843';
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = i % 2 ? 'rgba(255,240,220,0.05)' : 'rgba(0,0,0,0.09)';
      const r = 1 + scatter(i) * 3;
      c.fillRect(scatter(i + 11) * 512, scatter(i + 777) * 512, r, r);
    }
    c.strokeStyle = 'rgba(20,16,12,0.45)';
    c.lineWidth = 2;
    c.strokeRect(0, 0, 512, 512);
  });

const planks = () =>
  painted(256, 256, (c) => {
    c.fillStyle = '#b98a55';
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4; i++) {
      c.fillStyle = ['#c29560', '#b38450', '#bd8e59', '#ab7c49'][i]!;
      c.fillRect(0, i * 64, 256, 62);
      c.fillStyle = '#4a2f18';
      c.fillRect(0, i * 64 + 61, 256, 3);
      for (let k = 0; k < 9; k++) {
        c.fillStyle = `rgba(80,48,20,${0.08 + scatter(k + i * 9) * 0.14})`;
        c.fillRect(0, i * 64 + scatter(k * 3 + i) * 58, 256, 1.5);
      }
    }
    // Il telaio, con i chiodi.
    c.fillStyle = '#8f6538';
    c.fillRect(0, 0, 30, 256);
    c.fillRect(226, 0, 30, 256);
    c.fillRect(0, 0, 256, 30);
    c.fillRect(0, 226, 256, 30);
    c.fillStyle = '#2e2013';
    for (const x of [14, 242]) for (const y of [14, 84, 172, 242]) c.fillRect(x - 3, y - 3, 6, 6);
  });

/** Gomma a bolli. */
const rubber = () =>
  painted(128, 128, (c) => {
    c.fillStyle = '#23292c';
    c.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) {
        c.fillStyle = '#3c464b';
        c.beginPath();
        c.arc(x * 16 + 8, y * 16 + 8, 5, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#566369';
        c.fillRect(x * 16 + 5, y * 16 + 4, 4, 2);
      }
    c.strokeStyle = '#e07a2a';
    c.lineWidth = 7;
    c.strokeRect(4, 4, 120, 120);
  });

/** La piazzola: un fulmine nel cerchio. */
const bolt = () =>
  painted(256, 256, (c) => {
    c.fillStyle = '#12171a';
    c.beginPath();
    c.arc(128, 128, 126, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = c.fillStyle = '#ffffff';
    c.lineWidth = 13;
    c.beginPath();
    c.arc(128, 128, 108, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    [150, 38, 82, 142, 122, 142, 106, 218, 176, 110, 134, 110].forEach((_, i, all) => {
      if (i % 2) return;
      c[i ? 'lineTo' : 'moveTo'](all[i]!, all[i + 1]!);
    });
    c.fill();
  });

const stripes = () =>
  painted(128, 32, (c) => {
    c.fillStyle = '#f0a02c';
    c.fillRect(0, 0, 128, 32);
    c.fillStyle = '#1b1f21';
    for (let x = -32; x < 128; x += 32) {
      c.beginPath();
      c.moveTo(x, 32);
      c.lineTo(x + 32, 0);
      c.lineTo(x + 48, 0);
      c.lineTo(x + 16, 32);
      c.fill();
    }
  });

export function createSlideScene(context: ShellContext, floor: Floor) {
  const stage = createStage(context, true);
  const { scene, camera, mesh, standard, keep } = stage;
  const { wide, tall, tiles } = floor;
  const shiny = context.quality.shadowMapSize > 0;
  const toX = (x: number) => x - (wide - 1) / 2;
  const toZ = (y: number) => y - (tall - 1) / 2;
  scene.background = new THREE.Color('#16201f');
  scene.environmentIntensity = 0.75;
  for (const light of scene.children)
    if (light instanceof THREE.DirectionalLight && light.castShadow) {
      light.position.set(-5, 11, 4);
      light.intensity = 2.5;
      light.color.set('#ffe9cf');
      Object.assign(light.shadow.camera, { left: -7, right: 7, top: 5.5, bottom: -5.5, near: 1, far: 24 });
      light.shadow.bias = -0.0008;
    }

  const still = new THREE.Group();
  /** Ciò che si specchia nel pavimento. */
  const props = new THREE.Group();
  scene.add(still, props);
  const iron = standard('#2b3236', 0.5, 0.6);
  const alloy = standard('#aeb7ba', 0.35, 0.8);
  const wood = keep(new THREE.MeshStandardMaterial({ map: keep(planks()), roughness: 0.7 }));
  const tyre = standard('#1b1e20', 0.85);

  // Il pavimento lucido lascia intravedere ciò che ci si specchia; intorno, il cemento.
  const top = mesh(
    new THREE.PlaneGeometry(wide, tall).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({
      map: keep(resin(floor)),
      roughness: 0.24,
      metalness: 0.1,
      transparent: shiny,
      opacity: shiny ? 0.8 : 1,
    }),
    [0, 0, 0],
  );
  top.castShadow = false;
  const around = new THREE.Shape([
    new THREE.Vector2(-16, -11),
    new THREE.Vector2(16, -11),
    new THREE.Vector2(16, 11),
    new THREE.Vector2(-16, 11),
  ]);
  around.holes.push(
    new THREE.Path([
      new THREE.Vector2(-wide / 2, -tall / 2),
      new THREE.Vector2(-wide / 2, tall / 2),
      new THREE.Vector2(wide / 2, tall / 2),
      new THREE.Vector2(wide / 2, -tall / 2),
    ]),
  );
  const ground = keep(concrete());
  ground.wrapS = ground.wrapT = THREE.RepeatWrapping;
  ground.repeat.set(0.25, 0.25);
  mesh(
    new THREE.ShapeGeometry(around).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: ground, roughness: 0.9 }),
    [0, -0.001, 0],
  ).castShadow = false;

  // Il bordo imbottito, con i paletti negli angoli.
  const foam = standard('#d9651f', 0.62);
  const edge = (long: number, x: number, z: number, turn: number) => {
    const bar = mesh(new RoundedBoxGeometry(long, 0.26, 0.2, 4, 0.08), foam, [x, 0.17, z], props);
    bar.rotation.y = turn;
    const foot = mesh(new RoundedBoxGeometry(long, 0.06, 0.26, 2, 0.02), iron, [x, 0.03, z], props);
    foot.rotation.y = turn;
  };
  for (const side of [-1, 1]) {
    edge(wide + 0.1, 0, side * (tall / 2 + 0.13), 0);
    edge(tall + 0.1, side * (wide / 2 + 0.13), 0, Math.PI / 2);
    for (const end of [-1, 1]) {
      const at = [side * (wide / 2 + 0.13), 0.2, end * (tall / 2 + 0.13)] as const;
      mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.4, 24), iron, at, props);
      mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.05, 24), alloy, [at[0], 0.42, at[2]], props);
    }
  }

  // Gli ostacoli, mai due uguali vicini.
  const box = keep(new RoundedBoxGeometry(0.84, 0.72, 0.84, 2, 0.02));
  const obstacle = (x: number, z: number, n: number, parent: THREE.Group) => {
    const into = new THREE.Group();
    into.position.set(x, 0, z);
    into.scale.y = LOW;
    parent.add(into);
    const kind = n % 4;
    const spin = (scatter(n + 3) - 0.5) * 0.16;
    const put = (
      geometry: THREE.BufferGeometry,
      material: THREE.Material,
      at: readonly [number, number, number],
    ) => {
      const node = mesh(geometry, material, at, into);
      node.rotation.y = spin;
      return node;
    };
    if (kind === 0) put(box, wood, [0, 0.36, 0]);
    else if (kind === 1) {
      // Una valigetta per attrezzi sopra un'altra.
      for (const [y, tint] of [
        [0.2, '#56666d'],
        [0.57, '#c9a13a'],
      ] as const) {
        put(new RoundedBoxGeometry(0.84, 0.34, 0.66, 3, 0.05), standard(tint, 0.5), [0, y, 0]);
        put(new RoundedBoxGeometry(0.86, 0.035, 0.68, 2, 0.012), iron, [0, y + 0.05, 0]);
        for (const side of [-0.22, 0.22])
          put(new RoundedBoxGeometry(0.1, 0.13, 0.03, 2, 0.008), alloy, [side, y + 0.03, 0.335]);
      }
      put(new THREE.TorusGeometry(0.12, 0.022, 8, 18, Math.PI), iron, [0, 0.74, 0]);
    } else if (kind === 2) {
      // Gomme impilate.
      for (let i = 0; i < 3; i++) {
        const ring = put(new THREE.TorusGeometry(0.29, 0.125, 12, 30).rotateX(Math.PI / 2), tyre, [
          (scatter(n + i) - 0.5) * 0.06,
          0.125 + i * 0.235,
          (scatter(n + i + 8) - 0.5) * 0.06,
        ]);
        ring.scale.y = 0.98;
      }
      put(new THREE.CylinderGeometry(0.17, 0.17, 0.5, 20), alloy, [0, 0.3, 0]);
    } else {
      // Una bobina di cavo.
      for (const y of [0.04, 0.6]) put(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 32), wood, [0, y, 0]);
      for (let i = 0; i < 4; i++)
        put(
          new THREE.TorusGeometry(0.27, 0.065, 8, 28).rotateX(Math.PI / 2),
          standard(n % 8 < 4 ? '#2f8793' : '#8fae2c', 0.45),
          [0, 0.14 + i * 0.12, 0],
        );
      put(new THREE.CylinderGeometry(0.07, 0.07, 0.66, 14), iron, [0, 0.33, 0]);
    }
  };
  const mat = keep(new THREE.MeshStandardMaterial({ map: keep(rubber()), roughness: 0.95 }));
  const tape = keep(new THREE.MeshStandardMaterial({ map: keep(stripes()), roughness: 0.45 }));
  let count = Math.floor(scatter(floor.start) * 4);
  tiles.forEach((tile, i) => {
    const [x, z] = [toX(i % wide), toZ(Math.floor(i / wide))];
    if (tile === '#') obstacle(x, z, count++, props);
    if (tile === 'o') mesh(new RoundedBoxGeometry(0.9, 0.035, 0.9, 2, 0.012), mat, [x, 0.018, z], still);
    if (tile === '/' || tile === '\\') {
      // La sponda inclinata: il robottino ci striscia contro e cambia strada.
      const turn = tile === '/' ? Math.PI / 4 : -Math.PI / 4;
      const bar = mesh(new RoundedBoxGeometry(1.2, 0.2, 0.09, 3, 0.03), tape, [x, 0.27, z], props);
      bar.rotation.y = turn;
      for (const end of [-1, 1]) {
        const [px, pz] = [x + end * Math.cos(turn) * 0.56, z - end * Math.sin(turn) * 0.56];
        mesh(new THREE.CylinderGeometry(0.065, 0.085, 0.42, 16), iron, [px, 0.21, pz], props);
        mesh(new THREE.SphereGeometry(0.07, 16, 10), alloy, [px, 0.43, pz], props);
      }
    }
  });
  // La riga di sicurezza sul cemento.
  for (const side of [-1, 1]) {
    mesh(
      new THREE.PlaneGeometry(wide + 2, 0.12).rotateX(-Math.PI / 2),
      tape,
      [0, 0.004, side * (tall / 2 + 0.94)],
      still,
    );
    const post = mesh(
      new THREE.PlaneGeometry(tall + 1.76, 0.12).rotateX(-Math.PI / 2),
      tape,
      [side * (wide / 2 + 0.94), 0.004, 0],
      still,
    );
    post.rotation.y = Math.PI / 2;
  }
  // Fuori dal bordo resta un po' di stanza.
  [
    [-wide / 2 - 1.75, -tall / 2 + 0.9],
    [-wide / 2 - 1.8, tall / 2 - 1],
    [wide / 2 + 1.75, -tall / 2 + 1.5],
    [wide / 2 + 1.85, tall / 2 - 0.6],
    [wide / 2 + 2.9, -tall / 2 + 0.7],
    [-wide / 2 - 2.95, -tall / 2 + 1.5],
  ].forEach(([x, z], i) => obstacle(x!, z!, i + count, still));
  mergeStill(still, [], keep);
  mergeStill(props, [], keep);

  // La piazzola e la batteria.
  const dockPaint = keep(
    new THREE.MeshBasicMaterial({ map: keep(bolt()), transparent: true, toneMapped: false }),
  );
  const [goalX, goalZ] = [toX(floor.goal % wide), toZ(Math.floor(floor.goal / wide))];
  const dock = mesh(new THREE.CircleGeometry(0.43, 48).rotateX(-Math.PI / 2), dockPaint, [
    goalX,
    0.012,
    goalZ,
  ]);
  const beam = mesh(
    new THREE.CylinderGeometry(0.43, 0.43, 0.5, 40, 1, true),
    new THREE.MeshBasicMaterial({
      color: '#b8ff3a',
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
    [goalX, 0.25, goalZ],
  );
  dock.castShadow = dock.receiveShadow = beam.castShadow = beam.receiveShadow = false;

  const cellOf = () => {
    const cell = new THREE.Group();
    mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.34, 24), standard('#1d2326', 0.4, 0.3), [0, 0, 0], cell);
    mesh(new THREE.CylinderGeometry(0.133, 0.133, 0.13, 24), standard('#b8ff3a', 0.35), [0, 0.1, 0], cell);
    mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.06, 16), alloy, [0, 0.2, 0], cell);
    mergeStill(cell, [], keep);
    return cell;
  };
  const battery = cellOf();
  const batteryAt = new THREE.Vector3();
  if (floor.battery >= 0)
    batteryAt.set(toX(floor.battery % wide), 0.34, toZ(Math.floor(floor.battery / wide)));
  battery.scale.setScalar(1.45);
  scene.add(battery);

  // Il robottino: guarda verso la x positiva.
  const robot = new THREE.Group();
  const body = new THREE.Group();
  robot.add(body);
  robot.scale.setScalar(HERO);
  scene.add(robot);
  const enamel = standard('#ee7a2c', 0.32, 0.1);
  const cream = standard('#efe6d2', 0.4);
  const glass = standard('#10181b', 0.12, 0.3);
  const eye = keep(new THREE.MeshBasicMaterial({ color: '#c8ff5a', toneMapped: false }));
  mesh(new RoundedBoxGeometry(0.56, 0.13, 0.4, 4, 0.05), iron, [0, 0.14, 0], body);
  mesh(new RoundedBoxGeometry(0.52, 0.15, 0.42, 5, 0.06), enamel, [0, 0.245, 0], body);
  mesh(new RoundedBoxGeometry(0.05, 0.09, 0.42, 3, 0.022), tyre, [0.285, 0.17, 0], body);
  mesh(new RoundedBoxGeometry(0.34, 0.25, 0.36, 6, 0.085), cream, [0.05, 0.42, 0], body);
  mesh(new RoundedBoxGeometry(0.06, 0.15, 0.29, 4, 0.028), glass, [0.205, 0.43, 0], body);
  for (const z of [-1, 1])
    mesh(
      new THREE.CylinderGeometry(0.035, 0.035, 0.06, 18).rotateX(Math.PI / 2),
      iron,
      [0.05, 0.42, z * 0.195],
      body,
    );
  mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.16, 8), alloy, [-0.04, 0.6, 0.11], body);
  mesh(new THREE.SphereGeometry(0.03, 14, 10), enamel, [-0.04, 0.69, 0.11], body);
  const tray = mesh(new RoundedBoxGeometry(0.15, 0.05, 0.3, 2, 0.015), iron, [-0.2, 0.34, 0], body);
  tray.castShadow = false;
  const eyes = new THREE.Group();
  eyes.position.set(0.238, 0.435, 0);
  for (const z of [-1, 1])
    mesh(new THREE.SphereGeometry(0.044, 16, 12), eye, [0, 0, z * 0.075], eyes).scale.x = 0.35;
  mergeStill(eyes, [], keep);
  body.add(eyes);
  const wheels = [-0.165, 0.165].map((x) => {
    const axle = new THREE.Group();
    axle.position.set(x, 0.115, 0);
    for (const z of [-1, 1]) {
      mesh(
        new THREE.CylinderGeometry(0.115, 0.115, 0.085, 22).rotateX(Math.PI / 2),
        tyre,
        [0, 0, z * 0.235],
        axle,
      );
      mesh(
        new THREE.CylinderGeometry(0.06, 0.06, 0.095, 6).rotateX(Math.PI / 2),
        alloy,
        [0, 0, z * 0.235],
        axle,
      );
    }
    mergeStill(axle, [], keep);
    robot.add(axle);
    return axle;
  });
  mergeStill(body, [eyes], keep);

  // Lo specchio: le stesse forme a testa in giù, sotto il pavimento.
  let twin: THREE.Object3D | null = null;
  if (shiny) {
    const under = new THREE.Group();
    under.scale.y = -1;
    under.add(props.clone());
    twin = robot.clone();
    under.add(twin);
    under.traverse((node) => {
      node.castShadow = node.receiveShadow = false;
    });
    scene.add(under);
  }

  const many = (geometry: THREE.BufferGeometry, material: THREE.Material, size: number) => {
    const node = keep(new THREE.InstancedMesh(keep(geometry), keep(material), size));
    node.frustumCulled = false;
    node.count = 0;
    scene.add(node);
    return node;
  };
  const dots = many(
    new THREE.CircleGeometry(0.085, 20).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: '#b8ff3a',
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      toneMapped: false,
    }),
    DOTS,
  );
  const ring = mesh(
    new THREE.RingGeometry(0.33, 0.42, 44).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: '#b8ff3a',
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
    [0, 0.03, 0],
  );
  ring.castShadow = ring.receiveShadow = false;
  const foamy = many(
    new THREE.SphereGeometry(0.06, 12, 9),
    new THREE.MeshStandardMaterial({ color: '#f4fbff', roughness: 0.1, transparent: true, opacity: 0.8 }),
    BUBBLES,
  );
  const bubbles = Array.from({ length: BUBBLES }, () => ({
    x: 0,
    y: -1,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    life: 0,
  }));
  let nextBubble = 0;
  const spot = new THREE.Object3D();

  const ray = new THREE.Raycaster();
  const level = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();
  const corners = [-1, 1].flatMap((x) =>
    [-1, 1].flatMap((z) =>
      [0, 0.5].map((y) => new THREE.Vector3((x * (wide + 0.7)) / 2, y, (z * (tall + 0.7)) / 2)),
    ),
  );
  const look = new THREE.Vector3();
  let fitted = '';
  /** Il campo intero dentro lo spazio libero dello schermo: si avvicina e si sposta finché ci sta giusto. */
  const fit = () => {
    const height = context.canvas.clientHeight || 562;
    const open = context.free();
    const above = open.top + MARGIN;
    const below = Math.max(0, height - open.bottom) + MARGIN;
    const name = `${height} ${above} ${below} ${camera.aspect}`;
    if (name === fitted) return;
    fitted = name;
    const [up, down] = [1 - (above / height) * 2, -1 + (below / height) * 2];
    let far = 20;
    look.set(0, 0, 0);
    camera.fov = FOV;
    camera.near = 1;
    camera.far = 80;
    for (let i = 0; i < 14; i++) {
      camera.position.set(look.x, look.y + Math.sin(TILT) * far, look.z + Math.cos(TILT) * far);
      camera.lookAt(look);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      let [left, right, low, most] = [9, -9, 9, -9];
      for (const corner of corners) {
        hit.copy(corner).project(camera);
        left = Math.min(left, hit.x);
        right = Math.max(right, hit.x);
        low = Math.min(low, hit.y);
        most = Math.max(most, hit.y);
      }
      far *= Math.max((right - left) / 1.94, (most - low) / (up - down));
      const shift = ((most + low) / 2 - (up + down) / 2) * far * Math.tan(THREE.MathUtils.degToRad(FOV) / 2);
      look.z -= shift / Math.sin(TILT);
    }
  };

  let blink = 2;
  let charge = 0;
  const lit = new THREE.Color('#b8ff3a');
  const dim = new THREE.Color('#c9702a');

  return {
    scene,
    camera,
    /** La casella sotto il puntatore, anche a metà. */
    at(pointer: THREE.Vector2, into: { x: number; y: number }): boolean {
      ray.setFromCamera(pointer, camera);
      if (!ray.ray.intersectPlane(level, hit)) return false;
      into.x = hit.x + (wide - 1) / 2;
      into.y = hit.z + (tall - 1) / 2;
      return true;
    },
    spot: (x: number, y: number, into: THREE.Vector3) => into.set(toX(x), 0.1, toZ(y)),
    /** I puntini fino a dove si fermerebbe; `strong` = è un consiglio. */
    preview(track: readonly (readonly [number, number])[] | null, strong: boolean, time: number): void {
      dots.count = 0;
      ring.visible = track !== null && track.length > 1;
      if (!track || track.length < 2) return;
      const gap = 0.34;
      let left = gap * (1 + ((time * 1.6) % 1));
      for (let i = 1; i < track.length; i++) {
        const [a, b] = [track[i - 1]!, track[i]!];
        const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (; left < long && dots.count < DOTS; left += gap) {
          spot.position.set(
            toX(a[0] + ((b[0] - a[0]) * left) / long),
            0.028,
            toZ(a[1] + ((b[1] - a[1]) * left) / long),
          );
          spot.scale.setScalar(1);
          spot.updateMatrix();
          dots.setMatrixAt(dots.count++, spot.matrix);
        }
        left -= long;
      }
      dots.instanceMatrix.needsUpdate = true;
      const end = track.at(-1)!;
      ring.position.set(toX(end[0]), 0.03, toZ(end[1]));
      ring.scale.setScalar(1 + Math.sin(time * 5) * 0.05);
      const tint = strong ? '#ffffff' : '#b8ff3a';
      (dots.material as THREE.MeshBasicMaterial).color.set(tint);
      (ring.material as THREE.MeshBasicMaterial).color.set(tint);
    },
    /** `lean` lo schiaccia in avanti quando urta; `speed` fa girare le ruote e uscire la schiuma. */
    pose(x: number, y: number, yaw: number, speed: number, lean: number, delta: number, time: number): void {
      robot.position.set(toX(x), 0, toZ(y));
      const turn = Math.atan2(Math.sin(yaw - robot.rotation.y), Math.cos(yaw - robot.rotation.y));
      robot.rotation.y += turn * Math.min(1, delta * 22);
      body.rotation.z = -lean * 0.3;
      body.scale.set(1 - Math.abs(lean) * 0.16, 1 + Math.abs(lean) * 0.1, 1);
      body.position.y = speed ? Math.sin(time * 40) * 0.004 : Math.sin(time * 2.4) * 0.006;
      // Slitta: le ruote girano poco rispetto a quanto corre.
      for (const wheel of wheels) wheel.rotation.z -= speed * delta * 2;
      blink -= delta;
      if (blink < -0.12) blink = 1.6 + scatter(Math.floor(time * 10)) * 2.5;
      eyes.scale.y = blink < 0 || lean > 0.4 ? 0.15 : 1;
      if (twin) {
        twin.position.copy(robot.position);
        twin.rotation.copy(robot.rotation);
      }
      if (speed > 1 && context.reducedMotion === false) {
        const one = bubbles[nextBubble]!;
        nextBubble = (nextBubble + 1) % BUBBLES;
        const n = Math.floor(time * 997);
        Object.assign(one, {
          x: robot.position.x + (scatter(n) - 0.5) * 0.4,
          y: 0.06,
          z: robot.position.z + (scatter(n + 5) - 0.5) * 0.4,
          vx: (scatter(n + 1) - 0.5) * 1.1,
          vy: 0.5 + scatter(n + 2) * 0.9,
          vz: (scatter(n + 3) - 0.5) * 1.1,
          life: 1,
        });
      }
      foamy.count = 0;
      for (const one of bubbles) {
        if (one.life <= 0) continue;
        one.life -= delta * 1.5;
        one.x += one.vx * delta;
        one.y = Math.max(0.05, one.y + one.vy * delta);
        one.z += one.vz * delta;
        one.vy -= delta * 1.6;
        spot.position.set(one.x, one.y, one.z);
        spot.scale.setScalar(Math.max(0.01, one.life) * (0.5 + Math.abs(one.vx)));
        spot.updateMatrix();
        foamy.setMatrixAt(foamy.count++, spot.matrix);
      }
      foamy.instanceMatrix.needsUpdate = true;
    },
    /** La batteria aspetta o sta già sul dorso; la piazzola si accende quando serve. */
    power(taken: boolean, ready: boolean, home: boolean, delta: number, time: number): void {
      battery.visible = floor.battery >= 0;
      if (taken) {
        hit
          .set(-0.2 * HERO, 0.52 * HERO, 0)
          .applyAxisAngle(robot.up, robot.rotation.y)
          .add(robot.position);
        battery.position.lerp(hit, Math.min(1, delta * 16));
        battery.rotation.set(0, robot.rotation.y, 0);
      } else {
        battery.position.copy(batteryAt);
        battery.position.y += Math.sin(time * 2.6) * 0.05;
        battery.rotation.set(0.28, time * 1.4, 0);
      }
      charge += ((home ? 1 : 0) - charge) * Math.min(1, delta * 4);
      dockPaint.color.copy(ready ? lit : dim);
      const light = beam.material as THREE.MeshBasicMaterial;
      light.color.copy(ready ? lit : dim);
      light.opacity = (ready ? 0.15 + Math.sin(time * 3) * 0.05 : 0.06) + charge * 0.1;
      beam.scale.y = 1 + charge * 1.2;
      beam.position.y = 0.25 * beam.scale.y;
    },
    fit,
    dispose: stage.dispose,
  };
}
