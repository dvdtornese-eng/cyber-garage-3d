// Il banco prova dei ponti: due sponde, la gommapiuma (o l'acqua) sotto, la strada a pezzi e i bastoncini arancioni.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { printRoom } from '../print-room';
import { mergeStill } from '../shell/merge';
import { createStage, painted, scatter } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import { CART, FLOOR, gridOf, type Level, type Rod, type Spot, type Trial } from './logic';

/** Metri per ogni casella. */
const U = 0.15;
/** La strada sta fra due pareti di bastoncini: quanto distano dal centro, e quanto è larga la strada. */
const SIDE = 0.5;
const ROAD = 0.84;
const SIDES = [-SIDE, SIDE];
const MIDDLE = [0];
/** Quanto sono lunghe le sponde, in caselle. */
const BANK = 2.1;
/** Pixel lasciati vuoti fra la scena e le scritte del guscio. */
const MARGIN = 10;
const FOV = 24;
const PARTS = 44;

const GOOD = new THREE.Color('#9fdc2c');
const TIRED = new THREE.Color('#ffc21f');
const WORST = new THREE.Color('#ff3b22');
const PLASTIC = new THREE.Color('#ef7d22');
/** La strada è scura: per vederla rossa il colore passa di uno. */
const CRACKED = new THREE.Color(6, 0.9, 0.45);
const PLANK = new THREE.Color('#ffffff');

const worldY = (y: number) => (y - FLOOR + 0.12) * U;

/** Gli strati della stampa, visibili da vicino. */
const layers = () =>
  painted(64, 256, (c) => {
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, 64, 256);
    for (let y = 0; y < 256; y += 8) {
      c.fillStyle = `rgba(30,20,10,${0.1 + scatter(y) * 0.12})`;
      c.fillRect(0, y, 64, 2.4);
    }
  });

/** Betulla chiara, con la fibra lunga. */
const birch = (title: string) =>
  painted(512, 512, (c) => {
    c.fillStyle = '#c79f6c';
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 120; i++) {
      c.strokeStyle = `rgba(112,72,36,${0.05 + scatter(i) * 0.14})`;
      c.lineWidth = 0.8 + scatter(i + 9) * 2.4;
      const y = scatter(i + 31) * 512;
      c.beginPath();
      c.moveTo(0, y);
      c.bezierCurveTo(170, y + scatter(i + 60) * 16 - 8, 340, y - scatter(i + 80) * 12, 512, y);
      c.stroke();
    }
    // I fogli incollati del compensato si vedono sul bordo alto.
    for (let i = 0; i < 5; i++) {
      c.fillStyle = i % 2 ? 'rgba(84,50,22,0.55)' : 'rgba(255,226,180,0.35)';
      c.fillRect(0, i * 7, 512, 7);
    }
    if (!title) return;
    c.fillStyle = 'rgba(52,32,16,0.78)';
    c.font = "700 40px 'CG Archivo Narrow', sans-serif";
    c.textAlign = 'center';
    title.split('|').forEach((line, i) => c.fillText(line, 256, 150 + i * 46));
  });

/** Un pezzo di strada, con la riga in mezzo. */
const plank = () =>
  painted(128, 128, (c) => {
    c.fillStyle = '#4b555b';
    c.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 500; i++) {
      c.fillStyle = `rgba(${i % 2 ? 255 : 0},${i % 2 ? 250 : 0},${i % 2 ? 240 : 0},0.07)`;
      c.fillRect(scatter(i) * 128, scatter(i + 700) * 128, 2, 2);
    }
    c.fillStyle = '#f4e6c6';
    c.fillRect(20, 60, 88, 8);
    c.fillStyle = 'rgba(244,230,198,0.55)';
    c.fillRect(0, 7, 128, 4);
    c.fillRect(0, 117, 128, 4);
  });

const checks = () =>
  painted(96, 64, (c) => {
    for (let x = 0; x < 6; x++)
      for (let y = 0; y < 4; y++) {
        c.fillStyle = (x + y) % 2 ? '#171b1d' : '#f5f0e2';
        c.fillRect(x * 16, y * 16, 16, 16);
      }
  });

const label = (text: string) =>
  painted(128, 64, (c) => {
    c.fillStyle = '#14181b';
    c.fillRect(0, 0, 128, 64);
    c.fillStyle = '#f5efe0';
    c.font = "800 42px 'CG Archivo Narrow', sans-serif";
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, 64, 35);
  });

export function createBridgeScene(context: ShellContext, level: Level, title: string) {
  const stage = createStage(context);
  const { scene, camera, mesh, standard, keep } = stage;
  const { wide } = level;
  const worldX = (x: number) => (x - wide / 2) * U;
  const water = level.low === 0;
  scene.background = keep(printRoom());
  scene.environmentIntensity = 0.8;
  for (const light of scene.children)
    if (light instanceof THREE.DirectionalLight && light.castShadow) {
      light.position.set(-1.1, 2.4, 2.2);
      light.intensity = 2.6;
      light.color.set('#ffe6c8');
      Object.assign(light.shadow.camera, { left: -1.1, right: 1.1, top: 0.9, bottom: -0.6 });
    }

  const still = new THREE.Group();
  scene.add(still);
  const alloy = standard('#a9b3b7', 0.34, 0.85);
  const iron = standard('#2b3236', 0.5, 0.7);
  const bark = [title, ''].map((text) =>
    keep(new THREE.MeshStandardMaterial({ map: keep(birch(text)), roughness: 0.62 })),
  );
  const asphalt = keep(plank());
  const deck = 1.5 * U;
  const top = worldY(0);

  // Le due sponde, con la strada che arriva fino al bordo e gli appigli di ferro nel muro.
  for (const side of [-1, 1]) {
    const edge = side * (wide / 2) * U;
    const middle = edge + (side * BANK * U) / 2;
    mesh(
      new RoundedBoxGeometry(BANK * U, top - 0.05 * U, deck, 3, 0.008),
      bark[side < 0 ? 0 : 1]!,
      [middle, (top - 0.05 * U) / 2, 0],
      still,
    );
    for (let i = 0; i < 2; i++)
      mesh(
        new RoundedBoxGeometry(BANK * U * 0.5, 0.1 * U, ROAD * U, 2, 0.003),
        new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.8 }),
        [edge + side * BANK * U * (0.25 + i * 0.5), top - 0.02 * U, 0],
        still,
      );
    mesh(
      new RoundedBoxGeometry(0.09 * U, 0.3 * U, deck + 0.012, 2, 0.004),
      iron,
      [edge + side * 0.03 * U, top - 0.1 * U, 0],
      still,
    );
    if (level.holds[side < 0 ? 0 : 1]) {
      const y = worldY(-1);
      mesh(
        new RoundedBoxGeometry(0.07 * U, 0.5 * U, deck * 0.96, 2, 0.004),
        alloy,
        [edge + side * 0.01 * U, y, 0],
        still,
      );
      for (const z of [-1, 1])
        for (const up of [-1, 1])
          mesh(
            new THREE.CylinderGeometry(0.05 * U, 0.05 * U, 0.03, 6).rotateZ(Math.PI / 2),
            iron,
            [edge, y + up * 0.17 * U, z * 0.25 * U],
            still,
          );
    }
  }

  // Sotto: la vasca con i cubi di gommapiuma, oppure l'acqua con la barca.
  const span = wide * U;
  mesh(
    new RoundedBoxGeometry(span - 0.004, 0.02, deck + 0.02, 2, 0.006),
    standard(water ? '#1f4a55' : '#22282b', 0.7),
    [0, 0.01, 0],
    still,
  );
  for (const z of [-1, 1])
    mesh(
      new RoundedBoxGeometry(span - 0.004, z > 0 ? 0.045 : 0.07, 0.012, 2, 0.004),
      iron,
      [0, 0.025, z * (deck / 2 + 0.004)],
      still,
    );
  const boat = new THREE.Group();
  const spin = new THREE.Object3D();
  if (water) {
    const pool = mesh(
      new THREE.PlaneGeometry(span - 0.006, deck, 24, 6).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: '#2d8f9f', roughness: 0.12, metalness: 0.25 }),
      [0, 0.036, 0],
      still,
    );
    const at = pool.geometry.attributes.position!;
    for (let i = 0; i < at.count; i++) at.setY(i, (scatter(i) - 0.5) * 0.007);
    pool.geometry.computeVertexNormals();
    pool.castShadow = false;
    // Una barchetta stampata, con l'albero alto: per questo sotto la strada non si costruisce.
    const hull = new THREE.Shape();
    hull.moveTo(-0.085, 0);
    hull.quadraticCurveTo(-0.06, 0.036, 0.02, 0.036);
    hull.quadraticCurveTo(0.075, 0.03, 0.1, 0);
    hull.quadraticCurveTo(0.075, -0.03, 0.02, -0.036);
    hull.quadraticCurveTo(-0.06, -0.036, -0.085, 0);
    const print = keep(
      new THREE.MeshStandardMaterial({ map: keep(layers()), color: '#d9452c', roughness: 0.5 }),
    );
    mesh(
      new THREE.ExtrudeGeometry(hull, {
        depth: 0.03,
        bevelSize: 0.004,
        bevelThickness: 0.004,
        bevelSegments: 2,
      })
        .rotateX(-Math.PI / 2)
        .translate(0, 0.03, 0),
      print,
      [0, 0, 0],
      boat,
    );
    mesh(
      new RoundedBoxGeometry(0.055, 0.035, 0.04, 2, 0.005),
      standard('#f2ead6', 0.5),
      [-0.025, 0.08, 0],
      boat,
    );
    mesh(new THREE.CylinderGeometry(0.0035, 0.0045, 0.21, 10), alloy, [0.03, 0.165, 0], boat);
    const sail = new THREE.Shape();
    sail.moveTo(0, 0);
    sail.quadraticCurveTo(0.02, 0.07, 0, 0.15);
    sail.quadraticCurveTo(-0.045, 0.06, -0.07, 0);
    const cloth = mesh(
      new THREE.ShapeGeometry(sail, 10),
      new THREE.MeshStandardMaterial({ color: '#f6efdd', roughness: 0.85, side: THREE.DoubleSide }),
      [0.026, 0.108, 0.004],
      boat,
    );
    cloth.rotation.y = -0.25;
    mergeStill(boat, [], keep);
    scene.add(boat);
  } else {
    const count = Math.round(wide * 13);
    const foam = new THREE.InstancedMesh(
      keep(new RoundedBoxGeometry(0.07, 0.07, 0.07, 1, 0.009)),
      standard('#ffffff', 0.95),
      count,
    );
    const tint = new THREE.Color();
    for (let i = 0; i < count; i++) {
      spin.position.set(
        (scatter(i + 3) - 0.5) * (span - 0.1),
        0.03 + scatter(i + 50) * 0.022,
        (scatter(i + 90) - 0.5) * (deck - 0.12),
      );
      spin.rotation.set((scatter(i) - 0.5) * 0.9, scatter(i + 20) * 3, (scatter(i + 40) - 0.5) * 0.9);
      spin.updateMatrix();
      foam.setMatrixAt(i, spin.matrix);
      foam.setColorAt(i, tint.set(['#c8742c', '#d3a63a', '#2b7480', '#47555c', '#2b7480'][i % 5]!));
    }
    foam.receiveShadow = true;
    keep(foam);
    scene.add(foam);
  }

  // Il traguardo.
  const flag = new THREE.Group();
  const flagX = worldX(wide + 1.72);
  flag.position.set(flagX, top, -0.56 * U);
  mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.19, 10), alloy, [flagX, top + 0.095, -0.56 * U], still);
  const cloth = mesh(
    new THREE.PlaneGeometry(0.1, 0.066, 12, 1).translate(0.05, 0, 0),
    new THREE.MeshStandardMaterial({ map: keep(checks()), roughness: 0.8, side: THREE.DoubleSide }),
    [0.003, 0.15, 0],
    flag,
  );
  const ripple = cloth.geometry.attributes.position as THREE.BufferAttribute;
  scene.add(flag);

  // Il carrello stampato, con il suo peso sopra.
  const cart = new THREE.Group();
  const bodyPaint = keep(
    new THREE.MeshStandardMaterial({ map: keep(layers()), color: '#8fc81f', roughness: 0.45 }),
  );
  mesh(new RoundedBoxGeometry(0.98 * U, 0.16 * U, 0.5 * U, 3, 0.006), bodyPaint, [0, 0.27 * U, 0], cart);
  mesh(
    new RoundedBoxGeometry(0.26 * U, 0.36 * U, 0.46 * U, 3, 0.008),
    bodyPaint,
    [0.33 * U, 0.5 * U, 0],
    cart,
  );
  mesh(
    new RoundedBoxGeometry(0.03 * U, 0.17 * U, 0.38 * U, 2, 0.002),
    standard('#18262c', 0.15, 0.4),
    [0.455 * U, 0.56 * U, 0],
    cart,
  );
  for (const z of [-1, 1])
    mesh(
      new THREE.SphereGeometry(0.035 * U, 12, 8),
      new THREE.MeshBasicMaterial({ color: '#fff0c0', toneMapped: false }),
      [0.49 * U, 0.3 * U, z * 0.16 * U],
      cart,
    );
  const big = 0.17 + level.weight * 0.014;
  mesh(
    new THREE.CylinderGeometry(big * 0.82 * U, big * U, 0.46 * U, 30),
    standard('#454d52', 0.5, 0.65),
    [-0.16 * U, 0.57 * U, 0],
    cart,
  );
  mesh(new THREE.TorusGeometry(0.07 * U, 0.02 * U, 8, 20), alloy, [-0.16 * U, 0.84 * U, 0], cart);
  const tag = mesh(
    new THREE.PlaneGeometry(0.32 * U, 0.16 * U),
    new THREE.MeshStandardMaterial({ map: keep(label(`${level.weight} kg`)), roughness: 0.6 }),
    [-0.16 * U, 0.55 * U, big * 0.98 * U],
    cart,
  );
  tag.castShadow = false;
  const wheels = [-CART.axle, CART.axle].map((x) => {
    const pair = new THREE.Group();
    pair.position.set(x * U, 0.15 * U, 0);
    for (const z of [-1, 1]) {
      mesh(
        new THREE.CylinderGeometry(0.15 * U, 0.15 * U, 0.1 * U, 26).rotateX(Math.PI / 2),
        standard('#15181a', 0.8),
        [0, 0, z * 0.27 * U],
        pair,
      );
      mesh(
        new THREE.CylinderGeometry(0.075 * U, 0.075 * U, 0.12 * U, 6).rotateX(Math.PI / 2),
        alloy,
        [0, 0, z * 0.27 * U],
        pair,
      );
    }
    mergeStill(pair, [], keep);
    cart.add(pair);
    return pair;
  });
  mergeStill(cart, wheels, keep);
  scene.add(cart);
  mergeStill(still, [], keep);

  // Ogni pezzo è fatto di due metà: finché regge sono in fila, quando cede ognuna resta appesa al suo perno.
  const many = (geometry: THREE.BufferGeometry, material: THREE.Material, count: number) => {
    const node = keep(new THREE.InstancedMesh(keep(geometry), keep(material), count));
    node.castShadow = node.receiveShadow = true;
    node.frustumCulled = false;
    node.count = 0;
    scene.add(node);
    return node;
  };
  const sticks = many(
    new THREE.CapsuleGeometry(0.058 * U, 1 * U - 0.058 * U * 2, 4, 12)
      .rotateZ(Math.PI / 2)
      .translate(0.5 * U, 0, 0),
    new THREE.MeshStandardMaterial({ map: keep(layers()), roughness: 0.42 }),
    PARTS * 2,
  );
  const roads = many(
    new RoundedBoxGeometry(0.985 * U, 0.1 * U, ROAD * U, 2, 0.003).translate(0.5 * U, 0, 0),
    new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.8 }),
    16,
  );
  const pins = many(
    new THREE.CylinderGeometry(0.075 * U, 0.075 * U, (SIDE * 2 + 0.2) * U, 16).rotateX(Math.PI / 2),
    alloy,
    24,
  );
  const holes = many(
    new THREE.TorusGeometry(0.1 * U, 0.028 * U, 8, 24),
    new THREE.MeshBasicMaterial({ toneMapped: false, depthTest: false }),
    24,
  );
  // Si vedono anche quelli dentro il muro della sponda.
  holes.renderOrder = 2;
  holes.castShadow = holes.receiveShadow = false;
  const glow = (color: string, opacity: number) => {
    const node = mesh(
      new THREE.CapsuleGeometry(0.07 * U, U - 0.14 * U, 4, 12).rotateZ(Math.PI / 2).translate(0.5 * U, 0, 0),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        toneMapped: false,
      }),
      [0, 0, SIDE * U],
    );
    node.castShadow = node.receiveShadow = node.visible = false;
    return node;
  };
  const drawing = glow('#b8ff3a', 0.85);
  const advice = glow('#ffffff', 0.5);

  const grid = gridOf(level);
  const swing: { angle: number; speed: number }[] = Array.from({ length: PARTS }, () => ({
    angle: 0,
    speed: 0,
  }));
  const color = new THREE.Color();
  const put = (node: THREE.InstancedMesh, x: number, y: number, z: number, angle: number, long: number) => {
    spin.position.set(x, y, z);
    spin.rotation.set(0, 0, angle);
    spin.scale.set(long, 1, 1);
    spin.updateMatrix();
    node.setMatrixAt(node.count, spin.matrix);
    return node.count++;
  };
  const stretch = (node: THREE.Mesh, a: Spot, x: number, y: number) => {
    node.position.set(worldX(a[0]), worldY(a[1]), SIDE * U);
    node.rotation.z = Math.atan2(y - a[1], x - a[0]);
    node.scale.x = Math.max(0.1, Math.hypot(x - a[0], y - a[1]));
  };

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
    const high = worldY(level.high ? 1.45 : 1.15);
    const view = Math.max(((high + 0.05) * height) / free, ((wide + BANK * 1.55) * U) / camera.aspect);
    const far = view / 2 / Math.tan(THREE.MathUtils.degToRad(FOV) / 2);
    const lift = high / 2 + ((above - below) / 2 / height) * view;
    camera.fov = FOV;
    camera.position.set(-far * 0.1, lift + far * 0.13, far);
    camera.lookAt(0, lift, 0);
    camera.updateProjectionMatrix();
  };
  const ray = new THREE.Raycaster();
  const wall = new THREE.Plane(new THREE.Vector3(0, 0, 1), -SIDE * U);
  const hit = new THREE.Vector3();
  let roll = CART.from as number;

  return {
    scene,
    camera,
    grid,
    at(pointer: THREE.Vector2): Spot | null {
      ray.setFromCamera(pointer, camera);
      if (!ray.ray.intersectPlane(wall, hit)) return null;
      return [hit.x / U + wide / 2, hit.y / U + FLOOR - 0.12];
    },
    spot: ([x, y]: Spot, into: THREE.Vector3) => into.set(worldX(x), worldY(y), SIDE * U),
    /** Il bastoncino che si sta tirando, e quello consigliato. */
    draw(from: Spot | null, to: Spot | null, fine: boolean): void {
      drawing.visible = from !== null && to !== null;
      if (!from || !to) return;
      stretch(drawing, from, to[0], to[1]);
      (drawing.material as THREE.MeshBasicMaterial).color.set(fine ? '#b8ff3a' : '#f3ead6');
    },
    advise(rod: Rod | null, time: number): void {
      advice.visible = rod !== null;
      if (!rod) return;
      stretch(advice, rod[0], rod[1][0], rod[1][1]);
      (advice.material as THREE.MeshBasicMaterial).opacity = 0.34 + Math.sin(time * 4) * 0.2;
    },
    /** I fori: `state` dice se sono spenti, normali, a portata o scelti. */
    light(state: (spot: Spot) => 'off' | 'idle' | 'near' | 'on', time: number): void {
      holes.count = 0;
      for (const spot of grid) {
        const how = state(spot);
        if (how === 'off') continue;
        const size = how === 'idle' ? 1 : how === 'near' ? 1.35 + Math.sin(time * 6) * 0.12 : 1.6;
        const i = put(holes, worldX(spot[0]), worldY(spot[1]), (SIDE + 0.13) * U, 0, size);
        spin.scale.setScalar(size);
        spin.updateMatrix();
        holes.setMatrixAt(i, spin.matrix);
        holes.setColorAt(i, color.set(how === 'idle' ? '#d8d2c2' : how === 'near' ? '#b8ff3a' : '#ff9a1f'));
      }
      holes.instanceMatrix.needsUpdate = true;
      if (holes.instanceColor) holes.instanceColor.needsUpdate = true;
    },
    /** Mette in scena il ponte com'è adesso. `bad` = il pezzo che ha ceduto l'ultima volta. */
    pose(
      trial: Trial,
      running: boolean,
      bad: number | null,
      delta: number,
      time: number,
      won: boolean,
    ): void {
      const { nodes, links, cart: load } = trial;
      sticks.count = roads.count = pins.count = 0;
      for (const node of nodes) put(pins, worldX(node.x), worldY(node.y), 0, 0, 1);
      links.forEach((link, i) => {
        const road = link.rod < 0;
        const a = nodes[link.a]!;
        const b = nodes[link.b]!;
        const far = Math.hypot(b.x - a.x, b.y - a.y);
        const way = Math.atan2(b.y - a.y, b.x - a.x);
        if (road) color.copy(PLANK);
        else color.copy(PLASTIC);
        if (won) color.lerp(GOOD, road ? 0 : 1);
        else if (running && !road)
          color
            .copy(link.load < 0.5 ? GOOD : TIRED)
            .lerp(link.load < 0.5 ? TIRED : WORST, (link.load * 2) % 1);
        if (link.broken || i === bad) color.copy(road ? CRACKED : WORST);
        if (i === bad && !running) color.lerp(road ? PLANK : PLASTIC, 0.2 + Math.sin(time * 6) * 0.2);
        for (let end = 0; end < 2; end++) {
          const node = end ? b : a;
          const arm = swing[i * 2 + end]!;
          let angle = end ? way + Math.PI : way;
          if (link.broken) {
            arm.speed += (-Math.cos(arm.angle) * 60 - arm.speed * 2.5) * delta;
            arm.angle += arm.speed * delta;
            angle = arm.angle;
          } else {
            arm.angle = angle;
            arm.speed = 0;
          }
          const half = link.broken ? link.long * 0.47 : far / 2;
          const batch = road ? roads : sticks;
          for (const z of road ? MIDDLE : SIDES)
            batch.setColorAt(put(batch, worldX(node.x), worldY(node.y), z * U, angle, half), color);
        }
      });
      for (const node of [sticks, roads, pins]) {
        node.instanceMatrix.needsUpdate = true;
        if (node.instanceColor) node.instanceColor.needsUpdate = true;
      }
      cart.position.set(worldX(load.x), worldY(load.y) + 0.05 * U, 0);
      cart.rotation.z = load.tilt;
      for (const wheel of wheels) wheel.rotation.z -= (load.x - roll) / 0.15;
      roll = load.x;
      if (won) cart.position.y += Math.abs(Math.sin(time * 7)) * 0.02;
    },
    wave(time: number): void {
      for (let i = 0; i < ripple.count; i++) {
        const x = ripple.getX(i);
        ripple.setZ(i, Math.sin(x * 70 - time * 6) * x * 0.12);
      }
      ripple.needsUpdate = true;
      boat.position.set(Math.sin(time * 0.22) * (span / 2 - 0.16), Math.sin(time * 1.7) * 0.003, 0);
      boat.rotation.set(Math.sin(time * 1.3) * 0.05, Math.cos(time * 0.22) > 0 ? 0 : Math.PI, 0);
    },
    fit,
    dispose: stage.dispose,
  };
}
