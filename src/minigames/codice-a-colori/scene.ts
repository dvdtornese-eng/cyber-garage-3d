// La macchina che srotola i componenti sul banco di Elettronica: due bobine di cartone, il nastro di carta, il cartello
// dei colori, il biglietto di chi li chiede e il vassoio che si riempie.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { benchRoom } from '../bench-room';
import { mergeStill } from '../shell/merge';
import { createStage, painted, scatter } from '../shell/stage';
import { tinted } from '../shell/tinted';
import type { ShellContext } from '../shell/types';
import { COLORS, MANY, bandsOf, spell, worth, type Level, type Part } from './logic';

const MARGIN = 10;
const FOV = 24;
const PITCH = 0.46;
/** La macchina è un leggio: la sua faccia di sopra, con il nastro al centro. */
const TILT = 0.52;
const TOP = { y: 0.5, wide: 2.56, back: -0.7, front: 0.66 };
const BELT = { z: -0.03, half: 0.27, hood: 1.16 };
const TRAY = { x: 0.5, z: 0.47, step: 0.2, deep: 0.3 };
const TICKET = { x: -0.62, z: 0.47, wide: 0.86, deep: 0.29 };
const LONG = 0.36;
/** Dove stanno le fasce lungo il componente, e quanto è grosso lì. L'ultima è quella dorata. */
const BANDS = [
  [-0.132, 0.0735],
  [-0.055, 0.0595],
  [0.012, 0.0595],
  [0.132, 0.0735],
] as const;

export interface Slot {
  x: number;
  part: Part | null;
  /** Da 1 a 0 dopo uno sbaglio. */
  shake: number;
}
export interface Taken {
  part: Part;
  /** Da dove è partito, sul nastro. */
  x: number;
  /** Da 1 a 0: quanto manca al vassoio. */
  fly: number;
}

const cardboard = (label: boolean) =>
  painted(256, 256, (c) => {
    c.fillStyle = '#b98a58';
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 220; i++) {
      c.fillStyle = i % 2 ? 'rgba(80,50,20,0.1)' : 'rgba(255,235,200,0.12)';
      c.fillRect(scatter(i) * 256, scatter(i + 90) * 256, 6 + scatter(i + 7) * 40, 1.5);
    }
    if (!label) return;
    c.translate(128, 128);
    for (let i = 0; i < 5; i++) {
      c.rotate((Math.PI * 2) / 5);
      c.fillStyle = '#2b1c10';
      c.beginPath();
      c.ellipse(0, -74, 21, 13, 0, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = '#ff7a1a';
    c.beginPath();
    c.arc(0, 0, 40, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#1d130b';
    c.beginPath();
    c.arc(0, 0, 13, 0, Math.PI * 2);
    c.fill();
  });

const paper = () =>
  painted(256, 64, (c) => {
    c.fillStyle = '#efe3c4';
    c.fillRect(0, 0, 256, 64);
    for (let i = 0; i < 60; i++) {
      c.fillStyle = 'rgba(120,90,50,0.09)';
      c.fillRect(scatter(i) * 256, scatter(i + 50) * 64, 10 + scatter(i + 5) * 40, 1);
    }
    c.fillStyle = '#3a3026';
    for (const x of [64, 192]) {
      c.beginPath();
      c.arc(x, 32, 13, 0, Math.PI * 2);
      c.fill();
    }
  });

export function createReelScene(context: ShellContext, level: Level) {
  const stage = createStage(context);
  const { scene, camera, mesh, standard, keep } = stage;
  const { t } = context;
  scene.background = keep(benchRoom());
  scene.environmentIntensity = 0.7;
  for (const light of scene.children)
    if (light instanceof THREE.DirectionalLight && light.castShadow) {
      light.position.set(-1.9, 3.2, 2);
      light.intensity = 2.2;
      Object.assign(light.shadow.camera, { left: -2, right: 2, top: 1.6, bottom: -1.2 });
    }
  const steel = standard('#b9c2c6', 0.32, 0.85);
  const dark = standard('#22282b', 0.6, 0.1);
  const enamel = standard('#d9d2c0', 0.42);
  const orange = standard('#f0701c', 0.42);
  const flat = (map: THREE.Texture, transparent = false) =>
    keep(new THREE.MeshStandardMaterial({ map, roughness: 0.7, transparent }));

  const still = new THREE.Group();
  scene.add(still);
  // Il corpo a leggio, smussato: il lato lungo si vede tutto.
  const top = new THREE.Group();
  top.position.y = TOP.y;
  top.rotation.x = TILT;
  scene.add(top);
  const edge = (z: number) => [z * Math.cos(TILT), TOP.y - z * Math.sin(TILT)] as const;
  const [fz, fy] = edge(TOP.front);
  const [bz, by] = edge(TOP.back);
  const profile = new THREE.Shape();
  profile.moveTo(-fz - 0.02, 0.015);
  profile.lineTo(-fz - 0.02, fy - 0.045);
  profile.lineTo(-fz, fy - 0.02);
  profile.lineTo(-bz, by - 0.02);
  profile.lineTo(-bz + 0.04, by - 0.06);
  profile.lineTo(-bz + 0.04, 0.015);
  const body = new THREE.ExtrudeGeometry(profile, {
    depth: TOP.wide - 0.04,
    bevelEnabled: true,
    bevelSize: 0.015,
    bevelThickness: 0.02,
    bevelSegments: 3,
  })
    .translate(0, 0, -(TOP.wide - 0.04) / 2)
    .rotateY(Math.PI / 2);
  mesh(body, enamel, [0, 0, 0], still);
  for (const x of [-1.05, 1.05])
    mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.03, 16), dark, [x, 0.01, fz - 0.06], still);

  // Il piano del nastro, incassato fra due guide d'acciaio.
  mesh(new RoundedBoxGeometry(TOP.wide - 0.06, 0.02, 0.69, 2, 0.008), dark, [0, -0.005, BELT.z], top);
  for (const side of [-1, 1])
    mesh(
      new RoundedBoxGeometry(TOP.wide - 0.06, 0.035, 0.022, 2, 0.008),
      steel,
      [0, 0.008, BELT.z + side * 0.342],
      top,
    );
  const strip = keep(paper());
  strip.wrapS = THREE.RepeatWrapping;
  strip.repeat.set(25, 1);
  const stripPaint = flat(strip);
  for (const side of [-1, 1]) {
    const tape = mesh(
      new THREE.PlaneGeometry(3, 0.062).rotateX(-Math.PI / 2),
      stripPaint,
      [0, 0.016, BELT.z + side * BELT.half],
      top,
    );
    tape.castShadow = false;
  }
  // Le due bocche: sotto questi cofani i componenti entrano ed escono.
  const hood = new THREE.Shape();
  hood.moveTo(-0.36, 0);
  hood.lineTo(-0.36, 0.1);
  hood.quadraticCurveTo(-0.36, 0.19, -0.26, 0.19);
  hood.lineTo(0.26, 0.19);
  hood.quadraticCurveTo(0.36, 0.19, 0.36, 0.1);
  hood.lineTo(0.36, 0);
  for (const side of [-1, 1]) {
    mesh(
      new THREE.ExtrudeGeometry(hood, {
        depth: 0.17,
        bevelEnabled: true,
        bevelSize: 0.01,
        bevelThickness: 0.012,
        bevelSegments: 2,
        curveSegments: 6,
      })
        .translate(0, 0, -0.085)
        .rotateY(Math.PI / 2),
      orange,
      [side * (BELT.hood + 0.02), 0, BELT.z],
      top,
    );
    mesh(new THREE.BoxGeometry(0.02, 0.1, 0.56), dark, [side * (BELT.hood - 0.078), 0.07, BELT.z], top);
    for (const z of [-0.22, 0.22])
      mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 6), steel, [side * 1.18, 0.204, BELT.z + z], top);
  }

  // Il cartello: dieci tasselli smaltati, ognuno con la sua cifra.
  const chart = { z: -0.535, step: 0.228, size: 0.2, deep: 0.2 };
  const shown = COLORS.map((_, i) => !(level.torn && i % 2));
  mesh(
    new RoundedBoxGeometry(chart.step * 10 + 0.07, 0.03, chart.deep + 0.06, 3, 0.012),
    dark,
    [0, 0.008, chart.z],
    top,
  );
  const chips = COLORS.flatMap((color, i): [THREE.BufferGeometry, string][] =>
    shown[i]
      ? [
          [
            new RoundedBoxGeometry(chart.size, 0.045, chart.deep, 3, 0.014).translate(
              (i - 4.5) * chart.step,
              0.03,
              chart.z,
            ),
            color,
          ],
        ]
      : [],
  );
  mesh(
    tinted(chips),
    keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 })),
    [0, 0, 0],
    top,
  );
  const digits = keep(
    painted(1600, 140, (c) => {
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      COLORS.forEach((_, i) => {
        const x = (i + 0.5) * 160;
        c.font = `800 ${shown[i] ? 112 : 70}px 'CG Archivo Narrow', sans-serif`;
        c.fillStyle = !shown[i] ? '#6d6a62' : [3, 4, 8, 9].includes(i) ? '#17130f' : '#ffffff';
        c.fillText(shown[i] ? String(i) : '?', x, 76);
      });
    }),
  );
  const numbers = mesh(
    new THREE.PlaneGeometry(chart.step * 10, 0.2).rotateX(-Math.PI / 2),
    flat(digits, true),
    [0, 0.0545, chart.z],
    top,
  );
  numbers.castShadow = false;

  // Il vassoio, con uno scomparto per ogni componente da trovare.
  const wide = level.goal * TRAY.step + 0.03;
  mesh(
    new RoundedBoxGeometry(wide + 0.03, 0.03, TRAY.deep, 3, 0.012),
    standard('#6b3f22', 0.55),
    [TRAY.x, 0, TRAY.z],
    top,
  );
  mesh(
    new THREE.BoxGeometry(wide, 0.008, TRAY.deep - 0.03),
    standard('#2b2018', 0.9),
    [TRAY.x, 0.014, TRAY.z],
    top,
  );
  for (let i = 0; i <= level.goal; i++)
    mesh(
      new RoundedBoxGeometry(0.014, 0.06, TRAY.deep - 0.01, 2, 0.005),
      steel,
      [TRAY.x + (i - level.goal / 2) * TRAY.step, 0.03, TRAY.z],
      top,
    );

  // Il biglietto, tenuto da una molletta: a ogni richiesta nuova si gira.
  mesh(
    new RoundedBoxGeometry(TICKET.wide + 0.05, 0.03, TICKET.deep + 0.03, 3, 0.012),
    dark,
    [TICKET.x, 0, TICKET.z],
    top,
  );
  const sheet = keep(painted(768, 256, () => {}));
  const ink = (sheet.image as HTMLCanvasElement).getContext('2d')!;
  const ticket = new THREE.Group();
  ticket.position.set(TICKET.x, 0.022, TICKET.z - TICKET.deep / 2 + 0.015);
  top.add(ticket);
  const card = mesh(
    new THREE.PlaneGeometry(TICKET.wide, TICKET.deep).rotateX(-Math.PI / 2).translate(0, 0, TICKET.deep / 2),
    keep(new THREE.MeshStandardMaterial({ map: sheet, roughness: 0.75, side: THREE.DoubleSide })),
    [0, 0, 0],
    ticket,
  );
  card.castShadow = true;
  for (const x of [-0.3, 0.3]) {
    mesh(
      new RoundedBoxGeometry(0.1, 0.03, 0.05, 2, 0.01),
      orange,
      [TICKET.x + x, 0.04, TICKET.z - TICKET.deep / 2 + 0.005],
      top,
    );
  }
  mergeStill(top, [ticket], keep);

  // Le due bobine di cartone, mezze nascoste dietro i fianchi.
  const roll = standard('#d8c69f', 0.85);
  const face = flat(keep(cardboard(true)));
  const rim = flat(keep(cardboard(false)));
  const reels = [-1, 1].map((side) => {
    const reel = new THREE.Group();
    reel.position.set(side * 1.6, -0.19, BELT.z);
    top.add(reel);
    const discs = new THREE.Group();
    reel.add(discs);
    for (const z of [-0.345, 0.345]) {
      const disc = new THREE.CylinderGeometry(0.34, 0.34, 0.014, 44).rotateX(Math.PI / 2);
      disc.clearGroups();
      mesh(disc, face, [0, 0, z], discs);
    }
    mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.66, 36).rotateX(Math.PI / 2), roll, [0, 0, 0], discs);
    mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.78, 16).rotateX(Math.PI / 2), rim, [0, 0, 0], discs);
    mergeStill(discs, [], keep);
    return discs;
  });

  // Sul banco: una matassa di filo e un paio di componenti avanzati.
  for (const [x, z, color] of [
    [-1.62, 0.78, '#d6281b'],
    [1.66, 0.74, '#1f8a6a'],
  ] as const) {
    const wire = standard(color, 0.4);
    for (let i = 0; i < 3; i++)
      mesh(
        new THREE.TorusGeometry(0.15 - i * 0.012, 0.017, 8, 32).rotateX(Math.PI / 2),
        wire,
        [x + i * 0.008, 0.018 + i * 0.028, z],
        still,
      );
  }
  mergeStill(still, [], keep);

  const all = MANY + level.goal;
  const shape = keep(
    new THREE.LatheGeometry(
      [
        [0.001, -LONG / 2],
        [0.04, -LONG / 2 + 0.002],
        [0.066, -LONG / 2 + 0.018],
        [0.072, -LONG / 2 + 0.045],
        [0.071, -0.11],
        [0.06, -0.085],
        [0.058, 0],
        [0.06, 0.085],
        [0.071, 0.11],
        [0.072, LONG / 2 - 0.045],
        [0.066, LONG / 2 - 0.018],
        [0.04, LONG / 2 - 0.002],
        [0.001, LONG / 2],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
      24,
    ).rotateX(Math.PI / 2),
  );
  const many = (geometry: THREE.BufferGeometry, material: THREE.Material, count: number) => {
    const made = keep(new THREE.InstancedMesh(keep(geometry), material, count));
    made.castShadow = made.receiveShadow = true;
    made.frustumCulled = false;
    top.add(made);
    return made;
  };
  const bodies = many(shape, standard('#d9bd90', 0.34), all);
  const leads = many(new THREE.CylinderGeometry(0.0085, 0.0085, 0.62, 8).rotateX(Math.PI / 2), steel, all);
  const rings = many(
    new THREE.CylinderGeometry(1, 1, 1, 24, 1, true).rotateX(Math.PI / 2),
    keep(new THREE.MeshStandardMaterial({ roughness: 0.3 })),
    all * 4,
  );
  rings.castShadow = false;
  // Il segno sotto quello scelto: una cornice arancione appoggiata al nastro.
  const mark = mesh(
    new THREE.RingGeometry(0.115, 0.14, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2).scale(1.05, 1, 1.9),
    keep(new THREE.MeshBasicMaterial({ color: '#ff7a1a', toneMapped: false })),
    [0, 0.1, BELT.z],
    top,
  );
  mark.castShadow = false;

  const paints = COLORS.map((color) => new THREE.Color(color));
  const gold = new THREE.Color('#c9982f');
  const matrix = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const goal = new THREE.Vector3();
  const size = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const axis = new THREE.Vector3(0, 0, 1);
  const spot = new THREE.Vector3();
  let used = 0;
  let painted4 = 0;
  /** Disegna un componente in `at`, con il suo `turn`, grande `scale` e coi fili lunghi `lead`. */
  function draw(part: Part, scale: number, lead: number): void {
    bodies.setMatrixAt(used, matrix.compose(at, turn, size.setScalar(scale)));
    leads.setMatrixAt(used, matrix.compose(at, turn, size.set(scale, scale, lead)));
    used += 1;
    const bands = level.zeros ? 3 : 2;
    const { digits: pair, zeros } = part;
    for (let i = 0; i < 4; i++) {
      if (i === 2 && bands === 2) continue;
      const color = i === 3 ? gold : paints[i === 0 ? Math.floor(pair / 10) : i === 1 ? pair % 10 : zeros]!;
      const [z, thick] = BANDS[i]!;
      spot
        .set(0, 0, z * scale)
        .applyQuaternion(turn)
        .add(at);
      rings.setMatrixAt(
        painted4,
        matrix.compose(spot, turn, size.set(thick * scale, thick * scale, (i === 3 ? 0.026 : 0.04) * scale)),
      );
      rings.setColorAt(painted4++, color);
    }
  }

  top.updateWorldMatrix(true, true);
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0).applyQuaternion(top.quaternion), 0);
  plane.constant = -plane.normal.dot(new THREE.Vector3(0, TOP.y + 0.08, 0));
  const hand = new THREE.Vector3();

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
    const view = Math.max((1.2 * height) / free, 3.1 / camera.aspect);
    const far = view / 2 / Math.tan(THREE.MathUtils.degToRad(FOV) / 2);
    const lift = 0.46 + ((above - below) / 2 / height) * view * 1.1;
    camera.fov = FOV;
    camera.position.set(0, lift + far * Math.sin(PITCH), far * Math.cos(PITCH));
    camera.lookAt(0, lift, 0);
    camera.updateProjectionMatrix();
  };

  return {
    scene,
    camera,
    fit,
    /** Il componente sotto il puntatore, oppure -1. */
    pick(pointer: THREE.Vector2, slots: readonly Slot[]): number {
      ray.setFromCamera(pointer, camera);
      if (!ray.ray.intersectPlane(plane, hand)) return -1;
      top.worldToLocal(hand);
      if (Math.abs(hand.z - BELT.z) > 0.36 || Math.abs(hand.x) > BELT.hood - 0.08) return -1;
      let best = 0.17;
      let found = -1;
      slots.forEach(({ x, part }, i) => {
        const far = Math.abs(x - hand.x);
        if (!part || far >= best) return;
        best = far;
        found = i;
      });
      return found;
    },
    place: (x: number, into: THREE.Vector3) => top.localToWorld(into.set(x, 0.1, BELT.z)),
    request: (into: THREE.Vector3) => top.localToWorld(into.set(TICKET.x, 0.05, TICKET.z)),
    write(wanted: Part): void {
      ink.fillStyle = '#f7efd9';
      ink.fillRect(0, 0, 768, 256);
      ink.fillStyle = '#e9dcbb';
      for (let y = 84; y < 256; y += 42) ink.fillRect(0, y, 768, 2);
      ink.fillStyle = '#c8420f';
      ink.font = "700 46px 'CG Barlow', sans-serif";
      ink.textBaseline = 'middle';
      ink.textAlign = 'left';
      ink.fillText(t('mg-code.ticket'), 34, 50);
      ink.fillStyle = '#1b1510';
      ink.font = "800 168px 'CG Archivo Narrow', sans-serif";
      const text = spell(worth(wanted));
      ink.fillText(text, 32, 170);
      const after = 32 + ink.measureText(text).width;
      ink.font = "600 56px 'CG Barlow', sans-serif";
      ink.fillText('ohm', after + 20, 206);
      if (level.shown) {
        // Le prime volte il biglietto fa vedere anche il componente.
        bandsOf(wanted, level).forEach((digit, i) => {
          const x = 486 + i * 124;
          ink.fillStyle = COLORS[digit]!;
          ink.fillRect(x, 66, 104, 128);
          ink.lineWidth = 5;
          ink.strokeStyle = '#1b1510';
          ink.strokeRect(x, 66, 104, 128);
        });
      }
      sheet.needsUpdate = true;
    },
    pose(now: {
      slots: readonly Slot[];
      taken: readonly Taken[];
      scroll: number;
      chosen: number;
      /** Da 1 a 0: il biglietto nuovo che si gira. */
      flip: number;
      /** Da 0 a 1: la festa di fine livello. */
      party: number;
      time: number;
    }): void {
      used = painted4 = 0;
      mark.visible = false;
      now.slots.forEach(({ x, part, shake }, i) => {
        if (!part || Math.abs(x) > BELT.hood + 0.06) return;
        const picked = i === now.chosen;
        at.set(x + Math.sin(now.time * 46) * shake * 0.022, picked ? 0.115 : 0.088, BELT.z);
        turn.setFromAxisAngle(axis, 0);
        draw(part, picked ? 1.12 : 1, 1);
        if (!picked) return;
        mark.visible = true;
        mark.position.x = x;
      });
      now.taken.forEach(({ part, x, fly }, i) => {
        const soft = fly * fly * (3 - 2 * fly);
        goal.set(TRAY.x + (i + 0.5 - level.goal / 2) * TRAY.step, 0.072, TRAY.z);
        at.set(x, 0.1, BELT.z).lerp(goal, 1 - soft);
        at.y += Math.sin(fly * Math.PI) * 0.34;
        if (now.party) at.y += Math.max(0, Math.sin(now.time * 7 - i * 0.7)) * 0.07 * now.party;
        turn.setFromAxisAngle(axis, fly * Math.PI * 2);
        draw(part, 1 - 0.28 * (1 - soft), 0.44 + 0.56 * soft);
      });
      bodies.count = leads.count = used;
      rings.count = painted4;
      bodies.instanceMatrix.needsUpdate = leads.instanceMatrix.needsUpdate = true;
      rings.instanceMatrix.needsUpdate = true;
      if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
      strip.offset.x = -(now.scroll / 3) * strip.repeat.x;
      for (const reel of reels) reel.rotation.z = -now.scroll / 0.21;
      ticket.rotation.x = -now.flip * 2.4;
    },
    dispose: stage.dispose,
  };
}
