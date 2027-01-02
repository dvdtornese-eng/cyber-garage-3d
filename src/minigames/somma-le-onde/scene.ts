// Un oscilloscopio sul banco di Elettronica e, davanti, la console con un cursore per ogni generatore.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { benchRoom } from '../bench-room';
import { mergeStill } from '../shell/merge';
import { createStage, painted, scatter } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import { MOST, heightAt, type Puzzle } from './logic';

/** Pixel lasciati vuoti fra la scena e le scritte del guscio. */
const MARGIN = 10;
const FOV = 24;
/** Lo schermo: dove sta il suo centro, mezza larghezza e mezza altezza utili. */
const SCREEN = { x: -0.17, y: 0.75, half: 0.7, high: 0.3 };
/** Di quanto l'oscilloscopio è rialzato, perché la console non gli copra lo schermo. */
const RISE = 0.13;
/** Quanto è alta una tacca sullo schermo grande e su quelli piccoli. */
const UNIT = 0.049;
/** La console: quanto è inclinata, il passo fra due cursori e la corsa di una tacca. */
const DESK = { tilt: 1, step: 0.33, notch: 0.072, slot: -0.07, mini: 0.25 };
const STEPS = 180;
const FACE = -0.02;

const TINT = ['#ffb02e', '#4fd6e0', '#ff6f4a', '#c9a2ff'];

const plastic = () =>
  painted(256, 256, (c) => {
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2400; i++) {
      c.fillStyle = i % 2 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.3)';
      c.fillRect(scatter(i) * 256, scatter(i + 900) * 256, 1.6, 1.6);
    }
  });

/** Il reticolo del tubo: dieci caselle per sei, e la riga dello zero più chiara. */
const grid = () =>
  painted(640, 352, (c) => {
    const back = c.createRadialGradient(320, 176, 20, 320, 176, 380);
    back.addColorStop(0, '#0d3027');
    back.addColorStop(1, '#03100d');
    c.fillStyle = back;
    c.fillRect(0, 0, 640, 352);
    c.strokeStyle = 'rgba(130,240,190,0.17)';
    c.lineWidth = 1.5;
    for (let i = 1; i < 12; i++) c.strokeRect((i * 640) / 12, -4, 0.01, 360);
    for (let i = 1; i < 8; i++) c.strokeRect(-4, (i * 352) / 8, 650, 0.01);
    c.strokeStyle = 'rgba(150,250,205,0.42)';
    c.strokeRect(-4, 176, 650, 0.01);
    for (let x = 0; x < 640; x += 640 / 60) c.strokeRect(x, 171, 0.01, 10);
  });

/** Il pannello della console, con le tacche e i segni più e meno. */
const face = (count: number, wide: number, tall: number) =>
  painted(1024, Math.round((1024 * tall) / wide), (c) => {
    const px = 1024 / wide;
    const high = tall * px;
    c.fillStyle = '#2a3034';
    c.fillRect(0, 0, 1024, high);
    for (let i = 0; i < 1600; i++) {
      c.fillStyle = i % 2 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.12)';
      c.fillRect(scatter(i) * 1024, scatter(i + 333) * high, 2, 2);
    }
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let i = 0; i < count; i++) {
      const x = (wide / 2 + (i - (count - 1) / 2) * DESK.step) * px;
      const zero = (tall / 2 - DESK.slot) * px;
      c.fillStyle = 'rgba(255,255,255,0.05)';
      c.fillRect(x - 0.15 * px, 12, 0.3 * px, high - 24);
      for (let n = -MOST; n <= MOST; n++) {
        const y = zero - n * DESK.notch * px;
        c.fillStyle = n ? 'rgba(240,230,208,0.55)' : '#f5ecd8';
        const long = n ? 0.03 : 0.055;
        for (const side of [-1, 1])
          c.fillRect(x + side * 0.085 * px - (long * px) / 2, y - 2, long * px, n ? 3 : 5);
      }
      c.fillStyle = TINT[i]!;
      c.font = "800 44px 'CG Archivo Narrow', sans-serif";
      c.fillText('+', x - 0.125 * px, zero - MOST * DESK.notch * px + 2);
      c.fillText('−', x - 0.125 * px, zero + MOST * DESK.notch * px - 2);
    }
  });

/** Una striscia di luce lungo una curva: si cambia la forma senza rifarla. */
function createTrace(wide: number, high: number, unit: number, thick: number, material: THREE.Material) {
  const geometry = new THREE.BufferGeometry();
  const at = new THREE.BufferAttribute(new Float32Array((STEPS + 1) * 2 * 3), 3);
  at.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', at);
  const index: number[] = [];
  for (let i = 0; i < STEPS; i++) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  geometry.setIndex(index);
  const node = new THREE.Mesh(geometry, material);
  node.frustumCulled = false;
  const clamp = (y: number) => Math.max(-high, Math.min(high, y));
  return {
    node,
    draw(waves: readonly number[], sizes: readonly number[], shake = 0, time = 0): void {
      const width = (wide * 2) / STEPS;
      let before = clamp(heightAt(waves, sizes, -1 / STEPS) * unit);
      let now = clamp(heightAt(waves, sizes, 0) * unit);
      for (let i = 0; i <= STEPS; i++) {
        const next = clamp(heightAt(waves, sizes, (i + 1) / STEPS) * unit);
        const slope = (next - before) / (width * 2);
        const long = Math.hypot(1, slope);
        const [nx, ny] = [(-slope / long) * thick, (1 / long) * thick];
        const x = -wide + i * width;
        const y = now + (shake ? Math.sin(i * 0.9 + time * 40) * shake : 0);
        at.setXYZ(i * 2, x + nx, y + ny, 0);
        at.setXYZ(i * 2 + 1, x - nx, y - ny, 0);
        before = now;
        now = next;
      }
      at.needsUpdate = true;
    },
  };
}

export function createScopeScene(context: ShellContext, puzzle: Puzzle) {
  const stage = createStage(context);
  const { scene, camera, mesh, standard, keep } = stage;
  const count = puzzle.waves.length;
  scene.background = keep(benchRoom());
  scene.environmentIntensity = 0.7;
  for (const light of scene.children)
    if (light instanceof THREE.DirectionalLight && light.castShadow) {
      light.position.set(-1.6, 2.8, 2.6);
      light.intensity = 2.3;
      light.color.set('#ffe2bd');
      Object.assign(light.shadow.camera, { left: -1.3, right: 1.3, top: 1.2, bottom: -0.9 });
    }
  const still = new THREE.Group();
  scene.add(still);
  const grain = keep(plastic());
  const shell = keep(new THREE.MeshStandardMaterial({ map: grain, color: '#d9d2bf', roughness: 0.55 }));
  const dark = keep(new THREE.MeshStandardMaterial({ map: grain, color: '#333b40', roughness: 0.6 }));
  const iron = standard('#1b2023', 0.55, 0.4);
  const alloy = standard('#b5bdc0', 0.3, 0.85);

  // L'oscilloscopio: cassa chiara, cornice dello schermo, manopole a destra, maniglia e piedini.
  const back = -0.28;
  mesh(new RoundedBoxGeometry(1.94, 0.86, 0.5, 5, 0.05), shell, [0, 0.52 + RISE, back - 0.25], still);
  mesh(new RoundedBoxGeometry(1.88, 0.8, 0.03, 4, 0.014), dark, [0, 0.52 + RISE, back + 0.005], still);
  for (const side of [-1, 1]) {
    mesh(
      new THREE.CylinderGeometry(0.05, 0.06, 0.1, 20),
      iron,
      [side * 0.78, 0.05 + RISE, back - 0.08],
      still,
    );
    mesh(
      new RoundedBoxGeometry(0.05, 0.06, 0.1, 3, 0.015),
      iron,
      [side * 0.52, 0.955 + RISE, back - 0.3],
      still,
    );
  }
  mesh(new RoundedBoxGeometry(1.1, 0.045, 0.07, 4, 0.02), iron, [0, 0.985 + RISE, back - 0.3], still);
  // Il ripiano di legno che lo solleva.
  const wood = standard('#9a6233', 0.6);
  mesh(new RoundedBoxGeometry(2.06, 0.05, 0.62, 3, 0.014), wood, [0, RISE - 0.012, back - 0.22], still);
  for (const side of [-1, 1])
    mesh(
      new RoundedBoxGeometry(0.05, RISE, 0.56, 3, 0.012),
      wood,
      [side * 0.96, RISE / 2 - 0.02, back - 0.23],
      still,
    );
  const [wide, high] = [SCREEN.half * 2 + 0.08, SCREEN.high * 2 + 0.06];
  const hood = (w: number, h: number, x: number, y: number) =>
    mesh(
      new RoundedBoxGeometry(w, h, 0.08, 3, 0.016),
      iron,
      [SCREEN.x + x, SCREEN.y + y, back + 0.045],
      still,
    );
  hood(wide + 0.08, 0.045, 0, high / 2 + 0.018);
  hood(wide + 0.08, 0.045, 0, -high / 2 - 0.018);
  hood(0.045, high + 0.06, -wide / 2 - 0.018, 0);
  hood(0.045, high + 0.06, wide / 2 + 0.018, 0);
  const tube = new THREE.MeshBasicMaterial({ map: keep(grid()), toneMapped: false });
  const glass = mesh(new THREE.PlaneGeometry(wide, high), tube, [SCREEN.x, SCREEN.y, back + 0.024], still);
  glass.castShadow = glass.receiveShadow = false;
  const knob = (x: number, y: number, r: number, turn: number) => {
    mesh(
      new THREE.CylinderGeometry(r, r * 1.08, 0.05, 30).rotateX(Math.PI / 2),
      iron,
      [x, y, back + 0.045],
      still,
    );
    mesh(
      new THREE.CylinderGeometry(r * 0.74, r * 0.8, 0.02, 30).rotateX(Math.PI / 2),
      alloy,
      [x, y, back + 0.078],
      still,
    );
    const mark = mesh(
      new THREE.BoxGeometry(r * 0.14, r * 0.62, 0.006),
      standard('#ff8a2a', 0.5),
      [x + Math.sin(turn) * r * 0.4, y + Math.cos(turn) * r * 0.4, back + 0.09],
      still,
    );
    mark.rotation.z = -turn;
  };
  knob(0.77, 0.79 + RISE, 0.07, 0.7);
  knob(0.77, 0.59 + RISE, 0.07, -0.6);
  for (const [x, y] of [
    [0.7, 0.43 + RISE],
    [0.84, 0.43 + RISE],
    [0.7, 0.32 + RISE],
    [0.84, 0.32 + RISE],
  ] as const)
    knob(x, y, 0.036, x * 9 + y * 5);
  for (let i = 0; i < 4; i++) {
    const x = -0.56 + i * 0.26;
    mesh(
      new THREE.CylinderGeometry(0.03, 0.034, 0.05, 20).rotateX(Math.PI / 2),
      alloy,
      [x, 0.195 + RISE, back + 0.04],
      still,
    );
  }

  // La console inclinata verso chi gioca.
  const deskWide = Math.max(1.02, count * DESK.step + 0.14);
  const deskTall = 0.84;
  const desk = new THREE.Group();
  desk.position.set(0, 0.27, 0.52);
  desk.rotation.x = -DESK.tilt;
  scene.add(desk);
  const parts = new THREE.Group();
  desk.add(parts);
  mesh(
    new RoundedBoxGeometry(deskWide + 0.06, deskTall + 0.05, 0.11, 4, 0.03),
    standard('#d9651f', 0.5),
    [0, 0, -0.06],
    parts,
  );
  const panel = mesh(
    new THREE.PlaneGeometry(deskWide, deskTall),
    new THREE.MeshStandardMaterial({ map: keep(face(count, deskWide, deskTall)), roughness: 0.6 }),
    [0, 0, FACE + 0.018],
    parts,
  );
  panel.castShadow = false;
  const laneX = (i: number) => (i - (count - 1) / 2) * DESK.step;
  const trace = (color: string, opacity = 1, add = false) =>
    keep(
      new THREE.MeshBasicMaterial({
        color,
        transparent: opacity < 1 || add,
        opacity,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
        ...(add ? { blending: THREE.AdditiveBlending } : {}),
      }),
    );
  const caps: THREE.Group[] = [];
  const lamps: THREE.MeshStandardMaterial[] = [];
  const minis = puzzle.waves.map((_, i) => {
    const x = laneX(i);
    mesh(new RoundedBoxGeometry(0.29, 0.19, 0.035, 3, 0.012), iron, [x, DESK.mini, FACE + 0.02], parts);
    const hole = mesh(
      new THREE.PlaneGeometry(0.25, 0.15),
      new THREE.MeshBasicMaterial({ color: '#06201a', toneMapped: false }),
      [x, DESK.mini, FACE + 0.039],
      parts,
    );
    hole.castShadow = hole.receiveShadow = false;
    mesh(
      new RoundedBoxGeometry(0.028, MOST * 2 * DESK.notch + 0.05, 0.012, 2, 0.005),
      standard('#0b0d0e', 0.9),
      [x, DESK.slot, FACE + 0.02],
      parts,
    );
    const lamp = standard('#3a3f2c', 0.35);
    lamp.emissive.set('#b8ff3a');
    lamp.emissiveIntensity = 0;
    lamps.push(lamp);
    mesh(
      new THREE.SphereGeometry(0.018, 16, 10),
      lamp,
      [x + 0.125, DESK.slot - MOST * DESK.notch - 0.03, FACE + 0.022],
      desk,
    );
    const cap = new THREE.Group();
    mesh(new RoundedBoxGeometry(0.135, 0.07, 0.06, 4, 0.016), standard('#e9e3d3', 0.4), [0, 0, 0.045], cap);
    mesh(new THREE.BoxGeometry(0.137, 0.012, 0.062), standard(TINT[i]!, 0.4), [0, 0, 0.046], cap);
    mergeStill(cap, [], keep);
    cap.position.set(x, DESK.slot, FACE + 0.02);
    desk.add(cap);
    caps.push(cap);
    const mini = createTrace(0.115, 0.066, 0.019, 0.0048, trace(TINT[i]!));
    keep(mini.node.geometry);
    mini.node.position.set(x, DESK.mini, FACE + 0.043);
    desk.add(mini.node);
    return { mini, own: puzzle.waves.map(() => 0) };
  });
  // Il contorno della colonna scelta con i tasti.
  const pick = new THREE.Group();
  for (const side of [-1, 1]) {
    const bar = mesh(
      new THREE.PlaneGeometry(0.008, deskTall - 0.05),
      trace('#ffffff', 0.9),
      [side * 0.158, 0, FACE + 0.024],
      pick,
    );
    const end = mesh(
      new THREE.PlaneGeometry(0.324, 0.008),
      trace('#ffffff', 0.9),
      [0, (side * (deskTall - 0.05)) / 2, FACE + 0.024],
      pick,
    );
    for (const node of [bar, end]) node.castShadow = node.receiveShadow = false;
  }
  desk.add(pick);

  // I fili dai generatori allo schermo.
  for (let i = 0; i < count; i++) {
    const from = new THREE.Vector3(laneX(i), 0.47, 0.17);
    const to = new THREE.Vector3(-0.56 + i * 0.26, 0.195 + RISE, back + 0.07);
    const curve = new THREE.CatmullRomCurve3([
      from,
      new THREE.Vector3(from.x * 0.95, 0.42, 0.06),
      new THREE.Vector3((from.x + to.x) / 2, 0.1, 0),
      new THREE.Vector3(to.x, 0.17 + RISE, back + 0.17),
      to,
    ]);
    mesh(new THREE.TubeGeometry(curve, 26, 0.011, 8), standard(TINT[i]!, 0.5), [0, 0, 0], still);
  }
  mergeStill(parts, [panel], keep);
  mergeStill(still, [], keep);

  // Le tracce sullo schermo: la guida larga, il rumore, e la somma.
  const place = (node: THREE.Mesh, z: number) => {
    keep(node.geometry as THREE.BufferGeometry);
    node.position.set(SCREEN.x, SCREEN.y, back + 0.026 + z);
    // Chi sta davanti si disegna dopo: sono tutte luci, e non si coprono da sole.
    node.renderOrder = z * 1000;
    scene.add(node);
  };
  const guidePaint = trace('#ff9a2e', 0.78);
  const guide = createTrace(SCREEN.half, SCREEN.high, UNIT, 0.021, guidePaint);
  place(guide.node, 0.002);
  guide.draw(puzzle.waves, puzzle.target);
  const noise = createTrace(SCREEN.half, SCREEN.high, UNIT, 0.024, trace('#e8402c', 0.9));
  place(noise.node, 0.004);
  noise.draw(puzzle.waves, puzzle.noise);
  noise.node.visible = puzzle.kind === 'hush';
  const halo = createTrace(SCREEN.half, SCREEN.high, UNIT, 0.0145, trace('#7dff3a', 0.28, true));
  place(halo.node, 0.005);
  const beamPaint = trace('#c9ff6a', 0.999);
  const beam = createTrace(SCREEN.half, SCREEN.high, UNIT, 0.0066, beamPaint);
  place(beam.node, 0.007);

  const shown = puzzle.waves.map(() => 0);
  const sum = puzzle.waves.map(() => 0);
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane();
  const hit = new THREE.Vector3();
  const normal = new THREE.Vector3(0, 0, 1);
  desk.updateWorldMatrix(true, true);
  normal.transformDirection(desk.matrixWorld);
  plane.setFromNormalAndCoplanarPoint(normal, hit.set(0, 0, FACE + 0.05).applyMatrix4(desk.matrixWorld));
  const good = new THREE.Color('#b8ff3a');
  const amber = new THREE.Color('#ff9a2e');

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
    const view = Math.max((1.43 * height) / free, 2.16 / camera.aspect);
    const far = view / 2 / Math.tan(THREE.MathUtils.degToRad(FOV) / 2);
    const lift = 0.525 + ((above - below) / 2 / height) * view;
    camera.fov = FOV;
    camera.position.set(0, lift + far * 0.3, 0.1 + far * 0.95);
    camera.lookAt(0, lift, 0.1);
    camera.updateProjectionMatrix();
  };

  return {
    scene,
    camera,
    /** La colonna sotto il puntatore e a che altezza, in tacche. `null` = fuori dalla console. */
    at(pointer: THREE.Vector2, into: { lane: number; value: number }): boolean {
      ray.setFromCamera(pointer, camera);
      if (!ray.ray.intersectPlane(plane, hit)) return false;
      desk.worldToLocal(hit);
      into.lane = Math.round(hit.x / DESK.step + (count - 1) / 2);
      into.value = (hit.y - DESK.slot) / DESK.notch;
      return into.lane >= 0 && into.lane < count && Math.abs(hit.y) < deskTall / 2 + 0.08;
    },
    spot: (lane: number, value: number, into: THREE.Vector3) =>
      desk.localToWorld(into.set(laneX(lane), DESK.slot + value * DESK.notch, FACE + 0.07)),
    watch: (into: THREE.Vector3) => into.set(SCREEN.x, SCREEN.y, back + 0.05),
    pose(
      sliders: readonly number[],
      lane: number,
      hinted: number,
      done: boolean,
      delta: number,
      time: number,
    ): void {
      const quick = Math.min(1, delta * 14);
      let moving = 0;
      for (let i = 0; i < count; i++) {
        const step = (sliders[i]! - shown[i]!) * quick;
        shown[i]! += step;
        moving += Math.abs(step);
        sum[i] = shown[i]! + puzzle.noise[i]!;
        caps[i]!.position.y = DESK.slot + shown[i]! * DESK.notch;
        const { mini, own } = minis[i]!;
        own[i] = shown[i]!;
        mini.draw(puzzle.waves, own);
        lamps[i]!.emissiveIntensity = i === hinted ? 1.2 + Math.sin(time * 7) * 1.2 : done ? 1.6 : 0;
      }
      const shake = Math.min(0.006, moving * 0.02);
      beam.draw(puzzle.waves, sum, shake, time);
      halo.draw(puzzle.waves, sum, shake, time);
      pick.visible = lane >= 0;
      if (lane >= 0) pick.position.x = laneX(lane);
      guidePaint.color.lerp(done ? good : amber, quick);
      guidePaint.opacity = done ? 0.55 + Math.sin(time * 9) * 0.25 : 0.78;
      beamPaint.color.set(done ? '#f4ffd8' : '#c9ff6a');
    },
    fit,
    dispose: stage.dispose,
  };
}
