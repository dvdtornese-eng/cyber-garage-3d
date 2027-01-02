// La bilancia a due piatti sul banco dei Droni: le eliche si infilano sul perno, una sopra l'altra.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { droneRoom } from '../drone-room';
import { mergeStill } from '../shell/merge';
import { createStage, painted, scatter } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import type { Doubt, Level } from './logic';

const MARGIN = 10;
const FOV = 24;
const PITCH = 0.36;
/** La bilancia: dove fa perno, mezza trave, quanto pendono i piatti. */
const ARM = { y: 0.93, z: -0.22, half: 0.62, drop: 0.51 };
const STACK = { from: 0.045, step: 0.041 };
/** Il vassoio davanti: inclinato verso chi gioca, un perno e un cartellino per elica. */
const RACK = { z: 0.74, tilt: 0.5, step: 0.36, row: 0.25 };
const HALF = 0.165;

/** Dove sta un'elica: sul vassoio, su un piatto, oppure in mano. */
export type Where = 'rack' | 'left' | 'right';

/** Un'elica a due pale svergolate, con le punte arancioni e il mozzo forato. */
function propeller(tip: string): THREE.BufferGeometry {
  const blade = () => {
    const outline = new THREE.Shape();
    outline.moveTo(0.012, -0.012);
    outline.bezierCurveTo(0.04, -0.03, 0.08, -0.028, HALF, -0.012);
    outline.quadraticCurveTo(HALF + 0.006, 0.002, HALF - 0.008, 0.01);
    outline.bezierCurveTo(0.09, 0.016, 0.04, 0.018, 0.012, 0.012);
    const made = new THREE.ExtrudeGeometry(outline, {
      depth: 0.004,
      bevelEnabled: true,
      bevelSize: 0.0015,
      bevelThickness: 0.0015,
      bevelSegments: 1,
      curveSegments: 7,
    }).rotateX(-Math.PI / 2);
    const at = made.getAttribute('position');
    // La pala è più ripida vicino al mozzo e quasi piatta in punta.
    for (let i = 0; i < at.count; i++) {
      const turn = 0.62 - 2.6 * at.getX(i);
      const [y, z] = [at.getY(i), at.getZ(i)];
      at.setY(i, y * Math.cos(turn) - z * Math.sin(turn));
      at.setZ(i, y * Math.sin(turn) + z * Math.cos(turn));
    }
    made.computeVertexNormals();
    return made;
  };
  const hub = new THREE.LatheGeometry(
    [
      [0.009, -0.011],
      [0.026, -0.011],
      [0.028, -0.006],
      [0.028, 0.008],
      [0.02, 0.014],
      [0.009, 0.014],
      [0.009, -0.011],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
    24,
  ).toNonIndexed();
  const parts = [blade(), blade().rotateY(Math.PI), hub];
  const merged = mergeGeometries(parts.map((part) => part.deleteAttribute('uv')))!;
  for (const part of parts) part.dispose();
  const at = merged.getAttribute('position');
  const colors = new Float32Array(at.count * 3);
  const [body, end] = [new THREE.Color('#3b4247'), new THREE.Color(tip)];
  for (let i = 0; i < at.count; i++)
    (Math.abs(at.getX(i)) > HALF - 0.045 ? end : body).toArray(colors, i * 3);
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return merged;
}

const brushed = () =>
  painted(256, 256, (c) => {
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 700; i++) {
      c.fillStyle = i % 2 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.4)';
      c.fillRect(scatter(i) * 256, scatter(i + 90) * 256, 20 + scatter(i + 7) * 90, 1);
    }
  });

export function createBalanceScene(context: ShellContext, level: Level) {
  const stage = createStage(context);
  const { scene, camera, mesh, standard, keep } = stage;
  const { many } = level;
  scene.background = keep(droneRoom());
  scene.environmentIntensity = 0.75;
  for (const light of scene.children)
    if (light instanceof THREE.DirectionalLight && light.castShadow) {
      light.position.set(-1.7, 3, 2.3);
      light.intensity = 2.3;
      Object.assign(light.shadow.camera, { left: -1.6, right: 1.6, top: 1.5, bottom: -1 });
    }
  const grain = keep(brushed());
  const brass = keep(
    new THREE.MeshStandardMaterial({ map: grain, color: '#d6a445', roughness: 0.3, metalness: 0.85 }),
  );
  const steel = keep(
    new THREE.MeshStandardMaterial({ map: grain, color: '#c3cbce', roughness: 0.34, metalness: 0.8 }),
  );
  const walnut = standard('#6b3f22', 0.5);
  const black = standard('#1d2124', 0.5, 0.2);
  const still = new THREE.Group();
  scene.add(still);

  // Il piedistallo con la colonna.
  mesh(new RoundedBoxGeometry(0.66, 0.09, 0.36, 4, 0.02), walnut, [0, 0.045, ARM.z + 0.02], still);
  mesh(new RoundedBoxGeometry(0.58, 0.03, 0.3, 3, 0.012), brass, [0, 0.1, ARM.z], still);
  mesh(
    new THREE.LatheGeometry(
      [
        [0.085, 0.11],
        [0.08, 0.14],
        [0.045, 0.17],
        [0.026, 0.22],
        [0.022, 0.5],
        [0.03, 0.53],
        [0.022, 0.56],
        [0.019, 0.86],
        [0.034, 0.88],
        [0.034, 0.91],
        [0.001, 0.91],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
      28,
    ),
    brass,
    [0, 0, ARM.z],
    still,
  );
  const dial = mesh(
    new THREE.CircleGeometry(0.1, 30, Math.PI * 1.15, Math.PI * 0.7),
    keep(new THREE.MeshStandardMaterial({ color: '#f2ead6', roughness: 0.6, side: THREE.DoubleSide })),
    [0, 0.86, ARM.z + 0.028],
    still,
  );
  dial.scale.setScalar(2.2);

  // La trave, che gira sul suo perno, e i due piatti che restano sempre in piano.
  const beam = new THREE.Group();
  beam.position.set(0, ARM.y, ARM.z);
  scene.add(beam);
  const arm = new THREE.Shape();
  arm.moveTo(-ARM.half - 0.02, 0.012);
  arm.quadraticCurveTo(-0.3, 0.02, 0, 0.062);
  arm.quadraticCurveTo(0.3, 0.02, ARM.half + 0.02, 0.012);
  arm.lineTo(ARM.half + 0.02, -0.012);
  arm.quadraticCurveTo(0.3, -0.014, 0, -0.03);
  arm.quadraticCurveTo(-0.3, -0.014, -ARM.half - 0.02, -0.012);
  for (const side of [-1, 1]) {
    const hole = new THREE.Path();
    hole.moveTo(side * 0.07, 0.03);
    hole.quadraticCurveTo(side * 0.25, 0.012, side * 0.42, 0.006);
    hole.quadraticCurveTo(side * 0.25, -0.006, side * 0.07, -0.014);
    arm.holes.push(hole);
    mesh(new THREE.TorusGeometry(0.019, 0.006, 8, 20), steel, [side * ARM.half, -0.016, 0], beam);
  }
  mesh(
    new THREE.ExtrudeGeometry(arm, {
      depth: 0.022,
      bevelEnabled: true,
      bevelSize: 0.003,
      bevelThickness: 0.003,
      bevelSegments: 1,
    }),
    brass,
    [0, 0, -0.011],
    beam,
  );
  mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.06, 24).rotateX(Math.PI / 2), steel, [0, 0.005, 0], beam);
  mesh(new THREE.BoxGeometry(0.008, 0.21, 0.006), standard('#c22a16', 0.4), [0, -0.12, 0.036], beam);
  mergeStill(beam, [], keep);
  const pans = [-1, 1].map(() => {
    const pan = new THREE.Group();
    scene.add(pan);
    mesh(
      new THREE.LatheGeometry(
        [
          [0.001, 0],
          [0.15, 0.002],
          [0.2, 0.02],
          [0.212, 0.036],
          [0.205, 0.038],
          [0.19, 0.026],
          [0.15, 0.012],
          [0.001, 0.01],
        ].map(([x, y]) => new THREE.Vector2(x, y)),
        40,
      ),
      steel,
      [0, 0, 0],
      pan,
    );
    mesh(new THREE.CylinderGeometry(0.0065, 0.0075, 0.27, 12), brass, [0, 0.14, 0], pan);
    for (let i = 0; i < 3; i++) {
      const turn = (i / 3) * Math.PI * 2 + Math.PI / 2;
      const from = new THREE.Vector3(Math.cos(turn) * 0.205, 0.035, Math.sin(turn) * 0.205);
      const to = new THREE.Vector3(0, ARM.drop - 0.03, 0);
      const long = from.distanceTo(to);
      const wire = mesh(new THREE.CylinderGeometry(0.0028, 0.0028, long, 6), brass, [0, 0, 0], pan);
      wire.position.copy(from).add(to).multiplyScalar(0.5);
      wire.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.sub(from).normalize());
    }
    mergeStill(pan, [], keep);
    return pan;
  });

  // Il tasto che libera la trave.
  const push = new THREE.Group();
  const pushPaint = standard('#ff6a1a', 0.35);
  pushPaint.emissive.set('#ff6a1a');
  mesh(new RoundedBoxGeometry(0.3, 0.05, 0.13, 4, 0.02), pushPaint, [0, 0, 0], push);
  const word = mesh(
    new THREE.PlaneGeometry(0.25, 0.1).rotateX(-Math.PI / 2),
    keep(
      new THREE.MeshBasicMaterial({
        transparent: true,
        map: keep(
          painted(256, 102, (c) => {
            c.fillStyle = '#1c0f05';
            c.font = "800 84px 'CG Archivo Narrow', sans-serif";
            c.textAlign = 'center';
            c.textBaseline = 'middle';
            c.fillText(context.t('mg-prop.weigh'), 128, 56);
          }),
        ),
      }),
    ),
    [0, 0.027, 0],
    push,
  );
  word.castShadow = word.receiveShadow = false;
  const pushAt = new THREE.Vector3(0, 0.175, ARM.z + 0.34);
  push.position.copy(pushAt);
  push.rotation.x = 0.7;
  scene.add(push);
  mesh(new RoundedBoxGeometry(0.38, 0.16, 0.18, 4, 0.02), black, [0, 0.08, ARM.z + 0.31], still);

  // Il vassoio con i perni e i cartellini.
  const rows = many > 6 ? 2 : 1;
  const columns = Math.ceil(many / rows);
  const [wide, deep] = [columns * RACK.step + 0.08, rows * RACK.row + 0.07];
  const rack = new THREE.Group();
  // Il bordo davanti poggia sul banco: con due file il vassoio viene più avanti, così il tasto resta in vista.
  const rackZ = RACK.z + (rows - 1) * 0.1;
  rack.position.set(0, 0.05 + (deep / 2) * Math.sin(RACK.tilt), rackZ);
  rack.rotation.x = RACK.tilt;
  scene.add(rack);
  mesh(new RoundedBoxGeometry(wide, 0.045, deep, 4, 0.016), walnut, [0, -0.024, 0], rack);
  mesh(
    new RoundedBoxGeometry(wide - 0.05, 0.02, deep - 0.05, 3, 0.008),
    standard('#2c3438', 0.75),
    [0, -0.006, 0],
    rack,
  );
  const slots = Array.from({ length: many }, (_, i) => {
    const row = Math.floor(i / columns);
    const inRow = row === rows - 1 ? many - columns * (rows - 1) : columns;
    return new THREE.Vector3(
      ((i % columns) - (inRow - 1) / 2) * RACK.step,
      0.004,
      (row - (rows - 1) / 2) * RACK.row - 0.03,
    );
  });
  for (const at of slots)
    mesh(new THREE.CylinderGeometry(0.0065, 0.0075, 0.06, 12), brass, [at.x, 0.03, at.z], rack);
  mergeStill(rack, [], keep);
  // Tutti i cartellini stanno in un disegno solo, che si rifà quando si scopre qualcosa.
  const sheet = keep(painted(1024, 384, () => {}));
  const ink = (sheet.image as HTMLCanvasElement).getContext('2d')!;
  const tags: THREE.BufferGeometry[] = slots.map((at, i) => {
    const tag = new THREE.PlaneGeometry(0.15, 0.0656)
      .rotateX(-Math.PI / 2)
      .translate(at.x, 0.008, at.z + 0.085);
    const uv = tag.getAttribute('uv');
    const [u, v] = [(i % 4) / 4, 1 - (Math.floor(i / 4) + 1) / 3.4286];
    for (let k = 0; k < 4; k++) uv.setXY(k, u + uv.getX(k) / 4, v + uv.getY(k) / 3.4286);
    return tag;
  });
  const board = mesh(
    mergeGeometries(tags)!,
    keep(new THREE.MeshBasicMaterial({ map: sheet, toneMapped: false })),
    [0, 0, 0],
    rack,
  );
  board.castShadow = board.receiveShadow = false;
  for (const tag of tags) tag.dispose();

  const paint = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.1 }));
  const shape = keep(propeller('#ff8a1f'));
  const props = keep(new THREE.InstancedMesh(shape, paint, many));
  const capPaint = standard('#b8ff3a', 0.35);
  capPaint.emissive.set('#7fd01a');
  capPaint.emissiveIntensity = 0.5;
  const caps = keep(
    new THREE.InstancedMesh(keep(new THREE.CylinderGeometry(0.018, 0.021, 0.012, 20)), capPaint, many),
  );
  for (const one of [props, caps]) {
    one.castShadow = one.receiveShadow = true;
    one.frustumCulled = false;
    scene.add(one);
  }

  // Il drone che aspetta le sue eliche, dietro a destra, e la cassetta degli attrezzi a sinistra.
  const drone = new THREE.Group();
  drone.position.set(1.34, 0.16, -0.6);
  drone.rotation.y = -0.45;
  scene.add(drone);
  const shellPaint = standard('#ece5d4', 0.4);
  const droneBody = new THREE.Group();
  drone.add(droneBody);
  mesh(new RoundedBoxGeometry(0.34, 0.1, 0.22, 5, 0.045), shellPaint, [0, 0, 0], droneBody);
  mesh(new RoundedBoxGeometry(0.2, 0.03, 0.17, 4, 0.012), standard('#1f6f79', 0.4), [0, 0.055, 0], droneBody);
  mesh(new THREE.SphereGeometry(0.035, 20, 14), black, [0, -0.02, 0.12], droneBody);
  const rotors: THREE.Mesh[] = [];
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      const rod = mesh(
        new THREE.CylinderGeometry(0.014, 0.018, 0.3, 10).rotateZ(Math.PI / 2),
        black,
        [x * 0.2, 0, z * 0.15],
        droneBody,
      );
      rod.rotation.y = -x * z * 0.55;
      mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.07, 18), steel, [x * 0.32, 0.02, z * 0.23], droneBody);
      mesh(new THREE.CylinderGeometry(0.009, 0.006, 0.13, 8), black, [x * 0.16, -0.1, z * 0.1], droneBody);
      const rotor = mesh(shape, paint, [x * 0.32, 0.07, z * 0.23], drone);
      rotor.rotation.y = x * 0.7 + z;
      rotors.push(rotor);
    }
  mergeStill(droneBody, [], keep);
  const crate = new THREE.Group();
  crate.position.set(-1.3, 0, -0.55);
  crate.rotation.y = 0.4;
  still.add(crate);
  mesh(new RoundedBoxGeometry(0.5, 0.2, 0.26, 4, 0.02), standard('#c9481f', 0.45), [0, 0.1, 0], crate);
  mesh(new RoundedBoxGeometry(0.5, 0.05, 0.27, 4, 0.018), standard('#a93812', 0.45), [0, 0.225, 0], crate);
  mesh(new RoundedBoxGeometry(0.2, 0.025, 0.035, 3, 0.01), black, [0, 0.29, 0], crate);
  for (const side of [-1, 1]) {
    mesh(new THREE.BoxGeometry(0.02, 0.05, 0.03), black, [side * 0.09, 0.265, 0], crate);
    mesh(new RoundedBoxGeometry(0.045, 0.06, 0.02, 2, 0.006), steel, [side * 0.15, 0.19, 0.136], crate);
  }
  mergeStill(still, [], keep);

  const from = slots.map(() => new THREE.Vector3());
  const places = slots.map(() => new THREE.Vector3());
  const turns = slots.map(() => new THREE.Quaternion());
  const target = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const spin = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const matrix = new THREE.Matrix4();
  const one = new THREE.Vector3(1, 1, 1);
  const size = new THREE.Vector3();
  const spot = new THREE.Vector3();
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.24);
  const hand = new THREE.Vector3();
  rack.updateWorldMatrix(true, true);
  slots.forEach((at, i) => places[i]!.copy(at).applyMatrix4(rack.matrixWorld));
  let blades = 0;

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
    const view = Math.max(((rows > 1 ? 1.5 : 1.34) * height) / free, 2.35 / camera.aspect);
    const far = view / 2 / Math.tan(THREE.MathUtils.degToRad(FOV) / 2);
    const lift = (rows > 1 ? 0.315 : 0.385) + ((above - below) / 2 / height) * view * 1.05;
    camera.fov = FOV;
    camera.position.set(0, lift + far * Math.sin(PITCH), far * Math.cos(PITCH));
    camera.lookAt(0, lift, 0);
    camera.updateProjectionMatrix();
  };
  const screen = (at: THREE.Vector3, pointer: THREE.Vector2) => {
    spot.copy(at).project(camera);
    return Math.hypot((spot.x - pointer.x) * camera.aspect, spot.y - pointer.y);
  };

  return {
    scene,
    camera,
    /** L'elica più vicina al puntatore, oppure -1; il tasto vale -2. Le distanze sono in mezze altezze di schermo. */
    pick(pointer: THREE.Vector2): number {
      if (screen(pushAt, pointer) < 0.13) return -2;
      let best = 0.17;
      let found = -1;
      places.forEach((at, i) => {
        const far = screen(at, pointer);
        if (far >= best) return;
        best = far;
        found = i;
      });
      return found;
    },
    /** Dove cade un'elica lasciata qui. */
    drop(pointer: THREE.Vector2): Where {
      ray.setFromCamera(pointer, camera);
      if (!ray.ray.intersectPlane(plane, hand)) return 'rack';
      return hand.y < 0.3 ? 'rack' : hand.x < 0 ? 'left' : 'right';
    },
    hold(pointer: THREE.Vector2): void {
      ray.setFromCamera(pointer, camera);
      ray.ray.intersectPlane(plane, hand);
    },
    prop: (i: number, into: THREE.Vector3) => into.copy(places[i]!),
    pan: (side: number, into: THREE.Vector3) =>
      into.copy(pans[side]!.position).setY(pans[side]!.position.y + 0.15),
    button: (into: THREE.Vector3) => into.copy(pushAt).setY(pushAt.y + 0.04),
    /** Da chiamare quando un'elica cambia posto: il volo parte da dove si trova. */
    leave: (i: number) => void from[i]!.copy(places[i]!),
    /** `odd`: quella trovata, oppure -1. */
    tags(doubts: readonly Doubt[], odd: number): void {
      ink.clearRect(0, 0, 1024, 384);
      doubts.forEach((doubt, i) => {
        const [x, y] = [(i % 4) * 256, Math.floor(i / 4) * 112];
        ink.fillStyle = i === odd ? '#ff9a2e' : doubt ? '#efe6d0' : '#b8ff3a';
        ink.fillRect(x, y, 256, 112);
        ink.fillStyle = '#1b1713';
        ink.textAlign = 'center';
        ink.textBaseline = 'middle';
        ink.font = "800 92px 'CG Archivo Narrow', sans-serif";
        const mark =
          i === odd ? '!' : !doubt ? '✓' : level.lighter ? '' : doubt === 2 ? '?' : doubt < 0 ? '▲' : '▼';
        ink.fillText(String(i + 1), x + (mark ? 82 : 128), y + 60);
        if (!mark) return;
        ink.fillStyle =
          i === odd
            ? '#1b1713'
            : !doubt
              ? '#2b4a05'
              : doubt === 2
                ? '#8a7f6a'
                : doubt < 0
                  ? '#0f7c8c'
                  : '#c23a12';
        ink.font = "800 76px 'CG Barlow', sans-serif";
        ink.fillText(mark, x + 180, y + 60);
      });
      sheet.needsUpdate = true;
    },
    pose(now: {
      tilt: number;
      where: readonly Where[];
      left: readonly number[];
      right: readonly number[];
      /** Quanto manca alla fine del volo di ogni elica, da 1 a 0. */
      flying: readonly number[];
      held: number;
      chosen: number;
      doubts: readonly Doubt[];
      odd: number;
      ready: boolean;
      press: number;
      spinning: number;
      delta: number;
      time: number;
    }): void {
      beam.rotation.z = -now.tilt;
      for (const side of [0, 1]) {
        const s = side ? 1 : -1;
        pans[side]!.position.set(
          s * ARM.half * Math.cos(now.tilt),
          ARM.y - 0.03 - s * Math.sin(now.tilt) * ARM.half - ARM.drop,
          ARM.z,
        );
      }
      let capped = 0;
      for (let i = 0; i < many; i++) {
        const where = now.where[i]!;
        let scale = 1;
        if (i === now.held) {
          target.copy(hand);
          turn.setFromAxisAngle(up, now.time * 0.6);
        } else if (where === 'rack') {
          target.copy(slots[i]!);
          target.y += 0.022;
          target.applyMatrix4(rack.matrixWorld);
          turn.copy(rack.quaternion).multiply(spin.setFromAxisAngle(up, 0.22 + scatter(i) * 0.25));
        } else {
          const side = where === 'left' ? 0 : 1;
          const at = (side ? now.right : now.left).indexOf(i);
          target.copy(pans[side]!.position);
          target.y += STACK.from + at * STACK.step;
          turn.setFromAxisAngle(up, at * 0.62 + side);
        }
        const fly = now.flying[i]!;
        const soft = (1 - fly) * (1 - fly) * (1 + 2 * fly);
        if (i === now.held) places[i]!.lerp(target, Math.min(1, now.delta * 22));
        else {
          places[i]!.lerpVectors(from[i]!, target, soft);
          if (fly) places[i]!.y += Math.sin(fly * Math.PI) * 0.24;
        }
        turns[i]!.slerp(turn, Math.min(1, now.delta * 12 + (now.time < 0.1 ? 1 : 0)));
        if (i === now.odd) {
          scale = 1.18 + Math.sin(now.time * 8) * 0.07;
          places[i]!.y += 0.03;
        } else if (i === now.chosen) scale = 1.12;
        props.setMatrixAt(i, matrix.compose(places[i]!, turns[i]!, size.copy(one).multiplyScalar(scale)));
        if (!now.doubts[i]) {
          spot.set(0, 0.018, 0).applyQuaternion(turns[i]!).add(places[i]!);
          caps.setMatrixAt(capped++, matrix.compose(spot, turns[i]!, one));
        }
      }
      caps.count = capped;
      props.instanceMatrix.needsUpdate = caps.instanceMatrix.needsUpdate = true;
      push.position.y = pushAt.y - now.press * 0.025;
      pushPaint.emissiveIntensity = now.ready ? 0.35 + Math.sin(now.time * 5) * 0.25 : 0;
      pushPaint.color.set(now.ready ? '#ff6a1a' : '#7a3b18');
      blades += now.delta * now.spinning * 30;
      rotors.forEach((rotor, i) => (rotor.rotation.y = i * 1.3 + (i % 2 ? -blades : blades)));
      drone.position.y = 0.16 + Math.min(1, now.spinning) * (0.16 + Math.sin(now.time * 3) * 0.02);
    },
    fit,
    dispose: stage.dispose,
  };
}
