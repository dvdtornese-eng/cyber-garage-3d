// Il braccio in 3D sul banco da lavoro: base imbullonata, segmenti verniciati, pinza, cavi, pezzo e ostacoli.
// Le misure sono quelle della simulazione; il braccio lavora nel piano x-y, con il piano del banco a y = 0.

import * as THREE from 'three';
import { contactShadow, createKit, softDisc, type Detail, type Kit } from '../../explorer/kit';
import { createWall, weather } from '../workshop';
import { BASE, FORE, POSES, STAND, UPPER, WALL, tip, type Hit, type Pose } from '../../simulation/robot-arm';

/** Un'unità della simulazione in unità della scena. */
export const SCALE = 0.5;

const ORANGE = 0xe8820c;
const DARK = 0x26221d;
const STEEL = 0xb9bec4;
const BRIGHT = 0xdfe3e8;
const BLACK = 0x14120f;
const LIME = 0x9fe31c;
const YELLOW = 0xf2b41e;
const RED = 0xd3261c;

type Piece = 'tray' | 'held' | 'support';

/** Perno lungo la profondità, con la rondella e il bullone su tutte e due le facce. */
function pin(kit: Kit, x: number, y: number, radius: number, depth: number): void {
  const disc = (r: number, d: number, color: number, z: number) =>
    kit.add(new THREE.CylinderGeometry(r, r, d, 32).rotateX(Math.PI / 2), color, [x, y, z], 'brushed');
  disc(radius, depth, DARK, 0);
  for (const side of [-1, 1]) {
    disc(radius * 0.78, 0.07, STEEL, side * (depth / 2 + 0.02));
    disc(radius * 0.32, 0.1, BRIGHT, side * (depth / 2 + 0.06));
    for (let i = 0; i < 6; i++) {
      const angle = (i * Math.PI) / 3;
      kit.add(
        new THREE.CylinderGeometry(radius * 0.09, radius * 0.09, 0.05, 6).rotateX(Math.PI / 2),
        BLACK,
        [x + Math.cos(angle) * radius * 0.56, y + Math.sin(angle) * radius * 0.56, side * (depth / 2 + 0.07)],
        'metal',
      );
    }
  }
}

/** Motore di un giunto, dietro la fiancata: corpo, alette di raffreddamento e tappo. */
function motor(kit: Kit, radius: number, z: number): void {
  const disc = (r: number, d: number, color: number, at: number, finish: 'matte' | 'brushed') =>
    kit.add(new THREE.CylinderGeometry(r, r, d, 24).rotateX(Math.PI / 2), color, [0, 0, at], finish);
  disc(radius, 0.5, DARK, z - 0.25, 'matte');
  for (let i = 0; i < 4; i++) disc(radius * 1.12, 0.035, STEEL, z - 0.1 - i * 0.1, 'brushed');
  disc(radius * 0.6, 0.12, BLACK, z - 0.55, 'matte');
}

/** Fiancata rastremata con gli angoli tondi, estrusa e smussata. */
function plate(kit: Kit, length: number, wide: number, narrow: number, z: number): void {
  const shape = new THREE.Shape();
  shape.moveTo(0, -wide);
  shape.lineTo(length, -narrow);
  shape.absarc(length, 0, narrow, -Math.PI / 2, Math.PI / 2, false);
  shape.lineTo(0, wide);
  shape.absarc(0, 0, wide, Math.PI / 2, (Math.PI * 3) / 2, false);
  const hole = new THREE.Path();
  hole.moveTo(length * 0.24, -narrow * 0.35);
  hole.lineTo(length * 0.76, -narrow * 0.3);
  hole.absarc(length * 0.76, 0, narrow * 0.3, -Math.PI / 2, Math.PI / 2, false);
  hole.lineTo(length * 0.24, narrow * 0.35);
  hole.absarc(length * 0.24, 0, narrow * 0.35, Math.PI / 2, (Math.PI * 3) / 2, false);
  shape.holes.push(hole);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.09,
    bevelEnabled: true,
    bevelSize: 0.025,
    bevelThickness: 0.025,
    bevelSegments: 2,
    curveSegments: 16,
  });
  kit.add(geometry, ORANGE, [0, 0, z - 0.045], 'gloss');
}

function segment(detail: Detail, length: number, wide: number, narrow: number, piston: boolean): THREE.Group {
  const kit = createKit(SCALE, detail);
  plate(kit, length, wide, narrow, -0.22);
  plate(kit, length, wide, narrow, 0.22);
  for (const at of [0.2, 0.82])
    kit.add(
      new THREE.CylinderGeometry(0.07, 0.07, 0.36, 16).rotateX(Math.PI / 2),
      STEEL,
      [length * at, 0, 0],
      'brushed',
    );
  // Il cavo corre sopra il segmento, fermato da due fascette.
  kit.tube(
    [
      [0.1, wide * 0.7, 0.05],
      [length * 0.24, wide + 0.3, 0.12],
      [length * 0.55, narrow + 0.2, 0.12],
      [length * 0.86, narrow + 0.3, 0.1],
      [length, narrow * 0.6, 0.02],
    ],
    0.045,
    BLACK,
    'rubber',
  );
  for (const at of [0.24, 0.86])
    kit.box([0.12, 0.16, 0.2], DARK, [length * at, (at < 0.5 ? wide : narrow) + 0.2, 0.1], 'matte');
  if (piston) {
    kit.add(
      new THREE.CylinderGeometry(0.11, 0.11, 1.4, 20).rotateZ(Math.PI / 2),
      DARK,
      [1.2, -wide - 0.04, 0],
      'brushed',
    );
    kit.add(
      new THREE.CylinderGeometry(0.055, 0.055, 1.1, 16).rotateZ(Math.PI / 2),
      BRIGHT,
      [2.4, -wide - 0.04, 0],
      'metal',
    );
    kit.box([0.16, 0.3, 0.2], DARK, [2.95, -wide + 0.08, 0], 'matte');
  }
  const built = kit.build('segmento');
  weather(built);
  return built;
}

interface Arm {
  group: THREE.Group;
  place(pose: Pose, closed: boolean): void;
}

function createArmModel(detail: Detail): Arm {
  const group = new THREE.Group();
  const upper = segment(detail, UPPER, 0.34, 0.26, true);
  const fore = segment(detail, FORE, 0.26, 0.2, false);
  upper.position.set(0, BASE * SCALE, 0);
  fore.position.set(UPPER * SCALE, 0, 0);
  upper.add(fore);

  const joint = (radius: number, depth: number) => {
    const kit = createKit(SCALE, detail);
    pin(kit, 0, 0, radius, depth);
    motor(kit, radius * 0.8, -depth / 2);
    return kit.build('perno');
  };
  upper.add(joint(0.42, 0.66));
  fore.add(joint(0.34, 0.6));

  // La mano resta in verticale: ruota all'indietro di quanto ruotano spalla e gomito insieme.
  const hand = new THREE.Group();
  hand.position.set(FORE * SCALE, 0, 0);
  const wrist = createKit(SCALE, detail);
  pin(wrist, 0, 0, 0.2, 0.56);
  wrist.box([0.18, 0.34, 0.22], STEEL, [0, -0.24, 0], 'brushed');
  wrist.box([1.12, 0.24, 0.4], DARK, [0, -0.5, 0], 'matte');
  wrist.box([1.02, 0.05, 0.05], STEEL, [0, -0.5, 0.21], 'metal');
  wrist.box([0.26, 0.12, 0.04], LIME, [0, -0.45, 0.215], 'glow');
  hand.add(wrist.build('polso'));
  const fingers = [-1, 1].map((side) => {
    const kit = createKit(SCALE, detail);
    kit.box([0.14, 0.62, 0.3], STEEL, [0, -0.9, 0], 'brushed');
    kit.box([0.1, 0.3, 0.28], BLACK, [-side * 0.09, -1.06, 0], 'rubber');
    kit.box([0.2, 0.12, 0.34], DARK, [0, -0.62, 0], 'matte');
    const finger = kit.build('dito');
    hand.add(finger);
    return { finger, side };
  });
  fore.add(hand);
  group.add(upper);

  return {
    group,
    place(pose, closed) {
      upper.rotation.z = THREE.MathUtils.degToRad(pose.shoulder);
      fore.rotation.z = THREE.MathUtils.degToRad(pose.elbow);
      hand.rotation.z = -THREE.MathUtils.degToRad(pose.shoulder + pose.elbow);
      for (const { finger, side } of fingers) finger.position.x = side * (closed ? 0.31 : 0.47) * SCALE;
    },
  };
}

/** Ciò che non si muove: base, colonna, vassoio, supporto, divisorio e il nastro dell'area di lavoro. */
function fixtures(detail: Detail): THREE.Group {
  const kit = createKit(SCALE, detail);
  const [px] = tip(POSES.pezzo);

  kit.cylinder(1.15, 0.22, DARK, [0, 0.11, 0], 'brushed', 48);
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3 + 0.3;
    kit.cylinder(0.09, 0.09, BRIGHT, [Math.cos(angle) * 0.93, 0.26, Math.sin(angle) * 0.93], 'metal', 6);
  }
  kit.cylinder(0.72, 0.42, ORANGE, [0, 0.43, 0], 'gloss', 48);
  kit.cylinder(0.76, 0.07, DARK, [0, 0.66, 0], 'brushed', 48);
  for (const z of [-0.34, 0.34])
    kit.box([0.62, BASE - 0.55, 0.16], ORANGE, [0, (BASE + 0.55) / 2, z], 'gloss', 0.07);
  kit.box([0.34, 0.5, 0.5], DARK, [0, 1.05, 0], 'matte');

  // Vassoio d'acciaio con il bordo.
  kit.box([1.5, 0.07, 1.2], STEEL, [px, 0.11, 0], 'brushed');
  for (const x of [-0.75, 0.75]) kit.box([0.08, 0.2, 1.2], STEEL, [px + x, 0.17, 0], 'brushed');
  for (const z of [-0.6, 0.6]) kit.box([1.5, 0.2, 0.08], STEEL, [px, 0.17, z], 'brushed');

  // Supporto di arrivo: colonna e piattello con il segno.
  const sx = (STAND.min[0] + STAND.max[0]) / 2;
  kit.cylinder(0.56, 0.12, DARK, [sx, 0.06, 0], 'brushed', 32);
  kit.cylinder(0.22, STAND.max[1] - 0.2, STEEL, [sx, STAND.max[1] / 2, 0], 'brushed', 24);
  kit.box([0.78, 0.14, 0.78], DARK, [sx, STAND.max[1] - 0.09, 0], 'matte');
  kit.box([0.5, 0.02, 0.5], LIME, [sx, STAND.max[1] - 0.012, 0], 'matte', 0);

  // Divisorio a strisce, con i piedini.
  const [w1, w2, high] = [WALL.min[0], WALL.max[0], WALL.max[1]];
  const wx = (w1 + w2) / 2;
  const bands = 9;
  for (let i = 0; i < bands; i++)
    kit.box(
      [w2 - w1, high / bands, 1.5],
      i % 2 ? BLACK : YELLOW,
      [wx, (high * (i + 0.5)) / bands, 0],
      'gloss',
      0.012,
    );
  kit.box([w2 - w1 + 0.08, 0.08, 1.6], DARK, [wx, high - 0.03, 0], 'brushed');
  for (const z of [-0.68, 0.68]) kit.box([0.9, 0.1, 0.2], DARK, [wx, 0.05, z], 'brushed');

  // Pulsante di arresto a fungo sulla sua scatola, a portata di mano.
  const [bx, bz] = [-1.75, 1.25];
  kit.box([0.95, 0.34, 0.8], YELLOW, [bx, 0.17, bz], 'gloss', 0.08);
  kit.cylinder(0.3, 0.1, DARK, [bx, 0.39, bz], 'matte', 32);
  kit.cylinder(0.11, 0.14, STEEL, [bx, 0.48, bz], 'brushed', 24);
  kit.lathe(
    [
      [0, 0],
      [0.24, 0],
      [0.27, 0.06],
      [0.22, 0.14],
      [0.1, 0.18],
      [0, 0.19],
    ],
    RED,
    [bx, 0.53, bz],
    'gloss',
    32,
  );
  // I cavi: uno dal pulsante alla base, uno dalla base verso il fondo del banco.
  kit.tube(
    [
      [bx + 0.45, 0.1, bz],
      [-0.9, 0.06, 1.35],
      [-0.5, 0.06, 1.25],
      [-0.4, 0.12, 0.95],
    ],
    0.055,
    BLACK,
    'rubber',
  );
  kit.tube(
    [
      [-0.6, 0.2, -0.85],
      [-1.1, 0.06, -1.3],
      [-1.2, 0.06, -2.2],
      [-2.6, 0.06, -2.8],
    ],
    0.08,
    BLACK,
    'rubber',
  );

  // Nastro giallo sul banco: fin dove arriva il braccio.
  for (let x = -1.8; x < 7.8; x += 0.62) {
    kit.box([0.4, 0.012, 0.09], YELLOW, [x, 0.008, 1.5], 'matte', 0);
    kit.box([0.4, 0.012, 0.09], YELLOW, [x, 0.008, -1.5], 'matte', 0);
  }
  const built = kit.build('banco-braccio');
  weather(built);
  return built;
}

function screwdriver(detail: Detail): THREE.Group {
  const kit = createKit(SCALE, detail);
  const along = (
    radius: number,
    length: number,
    color: number,
    x: number,
    finish: 'gloss' | 'metal' | 'rubber',
  ) =>
    kit.add(
      new THREE.CylinderGeometry(radius, radius, length, 24).rotateZ(Math.PI / 2),
      color,
      [x, 0.19, 0.85],
      finish,
    );
  along(0.18, 0.85, ORANGE, 1.75, 'gloss');
  along(0.19, 0.3, BLACK, 1.62, 'rubber');
  along(0.13, 0.1, STEEL, 2.22, 'metal');
  along(0.06, 0.8, BRIGHT, 2.62, 'metal');
  kit.box([0.14, 0.04, 0.14], STEEL, [3.07, 0.19, 0.85], 'metal', 0);
  return kit.build('cacciavite');
}

function workpiece(detail: Detail): THREE.Group {
  const kit = createKit(SCALE, detail);
  kit.box([0.5, 0.5, 0.5], LIME, [0, 0, 0], 'gloss', 0.07);
  kit.box([0.3, 0.04, 0.3], DARK, [0, 0.26, 0], 'matte', 0);
  for (const x of [-0.14, 0.14])
    for (const y of [-0.14, 0.14])
      kit.add(
        new THREE.CylinderGeometry(0.035, 0.035, 0.03, 8).rotateX(Math.PI / 2),
        BRIGHT,
        [x, y, 0.255],
        'metal',
      );
  return kit.build('pezzo');
}

export interface ArmScene {
  group: THREE.Group;
  tool: THREE.Object3D;
  place(pose: Pose, closed: boolean, piece: Piece): void;
  /** Il segno tratteggiato dove deve arrivare la pinza, o nessuno. */
  setTarget(pose: Pose | null): void;
  showHit(hit: Hit | null, closed: boolean): void;
  /** Un segno a terra sotto il cacciavite, quando è la cosa da toccare. */
  hintTool(on: boolean): void;
  /** Fa pulsare quel segno. */
  breathe(delta: number): void;
}

export function createArmScene(detail: Detail): ArmScene {
  const group = new THREE.Group();
  const arm = createArmModel(detail);
  const tool = screwdriver(detail);
  const piece = workpiece(detail);
  const [px] = tip(POSES.pezzo);
  const shadows = (
    [
      [1.9, 1.9, 0],
      [0.8, 0.7, -1.75],
      [1.3, 1, px],
      [0.95, 0.95, STAND.min[0] + 0.35],
      [0.8, 1.2, (WALL.min[0] + WALL.max[0]) / 2],
    ] as const
  ).map(([w, d, x]) => {
    const shadow = contactShadow(w, d, 0.004);
    shadow.position.x = x * SCALE;
    if (x < -1) shadow.position.z = 1.25 * SCALE;
    return shadow;
  });
  const under = contactShadow(0.45, 0.45, 0.006, 0.4);

  // Il segno di arrivo: un anello spezzato che guarda chi gioca.
  const target = new THREE.Group();
  const lime = new THREE.MeshBasicMaterial({ color: LIME, depthTest: false, transparent: true });
  for (let i = 0; i < 8; i++) {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.62 * SCALE, 0.035 * SCALE, 8, 8, Math.PI / 6), lime);
    arc.rotation.z = (i * Math.PI) / 4;
    arc.renderOrder = 5;
    target.add(arc);
  }

  // La sagoma dell'urto: lo stesso braccio, rosso e trasparente.
  const ghost = createArmModel('low');
  const red = new THREE.MeshBasicMaterial({
    color: 0xff3b2a,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  ghost.group.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    (node.material as THREE.Material).dispose();
    node.material = red;
    node.castShadow = false;
  });
  const flash = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: softDisc(0xff4a30),
      depthTest: false,
      transparent: true,
      toneMapped: false,
    }),
  );
  flash.scale.setScalar(2.2 * SCALE);
  flash.renderOrder = 6;
  ghost.group.visible = flash.visible = false;

  const mark = new THREE.Mesh(
    new THREE.RingGeometry(0.92 * SCALE, SCALE, 48).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: LIME, transparent: true, depthWrite: false }),
  );
  mark.scale.set(1.15, 1, 0.55);
  mark.position.set(2.2 * SCALE, 0.02, 0.85 * SCALE);
  mark.visible = false;
  let beat = 0;

  const wall = createWall(detail);
  wall.position.set(2.9 * SCALE, -0.15, -2.9);
  group.add(
    wall,
    fixtures(detail),
    arm.group,
    tool,
    piece,
    under,
    mark,
    ...shadows,
    target,
    ghost.group,
    flash,
  );
  // Il mouse tocca solo il cacciavite.
  group.traverse((node) => (node.raycast = () => {}));
  tool.traverse((node) => {
    if (node instanceof THREE.Mesh) node.raycast = THREE.Mesh.prototype.raycast;
  });

  return {
    group,
    tool,
    place(pose, closed, where) {
      arm.place(pose, closed);
      const [x, y] = where === 'held' ? tip(pose) : tip(POSES[where === 'tray' ? 'pezzo' : 'supporto']);
      piece.position.set(x * SCALE, y * SCALE, 0);
      under.position.x = tip(pose)[0] * SCALE;
    },
    setTarget(pose) {
      target.visible = pose !== null;
      if (!pose) return;
      const [x, y] = tip(pose);
      target.position.set(x * SCALE, y * SCALE, 0);
    },
    showHit(hit, closed) {
      ghost.group.visible = flash.visible = hit !== null;
      if (!hit) return;
      ghost.place(hit.pose, closed);
      flash.position.set(hit.at[0] * SCALE, hit.at[1] * SCALE, 0.3 * SCALE);
    },
    hintTool(on) {
      mark.visible = on;
    },
    breathe(delta) {
      if (!mark.visible) return;
      beat = (beat + delta * 5) % (Math.PI * 2);
      const pulse = 1 + Math.sin(beat) * 0.18;
      mark.scale.set(1.15 * pulse, 1, 0.55 * pulse);
    },
  };
}
