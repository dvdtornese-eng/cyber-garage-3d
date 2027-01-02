// Il quadro generale del Garage: cinque sportelli di vetro in cerchio, dentro ognuno un pezzo di Garage in
// miniatura che funziona, gettoni di metallo, scudi, la leva del turno. La pianta la decide la pagina.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createStage, painted, scatter } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import { HALF, INFECTED, OFF, OK, type Attack, type Move, type Service, type State } from './logic';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Plan {
  width: number;
  height: number;
  /** Quanti pixel vale una misura di progetto. */
  unit: number;
  board: Box;
  doors: Box[];
  /** I posti delle mosse; vuoto a partita finita, come la leva. */
  tray: Box[];
  lever: Box | null;
}

export interface Door {
  state: State;
  shield: number;
  copy: boolean;
  attack: Attack | null;
  planned: readonly Move[];
}

const FOV = 18;
const SIGHT = 4;
/** Dove stanno le cose su uno sportello, in misure di progetto dal suo centro. */
export const SPOT = { attack: [-38, -6], planned: [38, 44] } as const;

/** I disegni incisi sui gettoni, in un riquadro 24×24. */
const ICONS: Record<Attack | Move, string> = {
  password:
    'M2 18l5-5l4 4l-5 5zM8 12.500L16.500 4l2.500 2.500l-8.500 8.500zM16.500 4V1H21v9l-2-3.500zM13 14h3v5h6v3h-9z',
  esca: 'M13 2a3 3 0 0 1 1.200 5.800V15a5.500 5.500 0 0 1-11 0v-4.500l5 4.500H6a2.800 2.800 0 0 0 5.600 0V7.800A3 3 0 0 1 13 2z',
  contagio: 'M12 2C9 8 5 11.500 5 15.500a7 7 0 0 0 14 0C19 11.500 15 8 12 2z',
  folla: 'M2 3h20l-7.500 9v8l-5 2.500V12z',
  scudo: 'M12 2l8.500 3v6.500c0 5-3.500 8.500-8.500 10.500c-5-2-8.500-5.500-8.500-10.500V5z',
  rimetti: 'M10.500 2h3v10h-3zM7 4.500l1.500 2.600a6.500 6.500 0 1 0 7 0L17 4.500a9.500 9.500 0 1 1-10 0z',
  stacca: 'M7 2h2.500v6h5V2H17v6h2v4a6 6 0 0 1-5.500 6v4h-3v-4A6 6 0 0 1 5 12V8h2z',
  copia: 'M8 2h13v14h-3V5H8zM3 7h13v15H3zM6 11v2h7v-2zM6 15v2h7v-2z',
};
const ATTACKS: readonly Attack[] = ['password', 'esca', 'contagio', 'folla'];
const COINS = Object.keys(ICONS) as (Attack | Move)[];

type V = readonly [number, number, number];

/** Un pezzo colorato al suo posto, pronto da fondere con gli altri. */
function part(shape: THREE.BufferGeometry, color: string, at: V, turn: V = [0, 0, 0]) {
  const geometry = shape.index ? shape.toNonIndexed() : shape;
  if (geometry !== shape) shape.dispose();
  geometry
    .rotateX(turn[0])
    .rotateY(turn[1])
    .rotateZ(turn[2])
    .translate(...at);
  const c = new THREE.Color(color);
  const count = geometry.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) c.toArray(colors, i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

const box = (w: number, h: number, d: number, color: string, at: V, turn?: V) =>
  part(new RoundedBoxGeometry(w, h, d, 1, Math.min(w, h, d) * 0.25), color, at, turn);
const rod = (r: number, long: number, color: string, at: V, turn?: V, top = r) =>
  part(new THREE.CylinderGeometry(top, r, long, 14), color, at, turn);
const ball = (r: number, color: string, at: V) => part(new THREE.SphereGeometry(r, 12, 8), color, at);
const torus = (r: number, tube: number, color: string, at: V, arc = Math.PI * 2, turn?: V) =>
  part(new THREE.TorusGeometry(r, tube, 6, 20, arc), color, at, turn);
const FRONT: V = [Math.PI / 2, 0, 0];
const ACROSS: V = [0, 0, Math.PI / 2];

/** Ciò che sta in uno sportello: largo 104, alto 72, fondo a z = -28. */
interface Mini {
  solid: THREE.BufferGeometry[];
  moving: THREE.BufferGeometry[];
  glow: THREE.BufferGeometry[];
  /** Dove sta il perno di ciò che si muove. */
  pivot: V;
  move(node: THREE.Object3D, t: number): void;
}

const MINIS: Record<Service, () => Mini> = {
  luci: () => ({
    solid: [
      rod(15, 5, '#2f5a41', [6, -33, -15]),
      rod(2.5, 36, '#d2a64e', [6, -13, -15]),
      part(new THREE.CylinderGeometry(11, 26, 24, 20, 1, true), '#3d8a74', [6, 13, -15]),
      torus(25.5, 1.8, '#d2a64e', [6, 1, -15], Math.PI * 2, FRONT),
      box(22, 5, 16, '#a5533a', [36, -33, -14]),
      box(20, 5, 15, '#e2dacb', [35, -28, -14], [0, 0.2, 0]),
    ],
    glow: [ball(9, '#ffe08a', [6, 0, -14])],
    moving: [rod(0.8, 18, '#d2a64e', [0, -9, 0]), ball(2.8, '#d2a64e', [0, -19, 0])],
    pivot: [20, 2, -6],
    move: (node, t) => (node.rotation.z = Math.sin(t * 2.2) * 0.25),
  }),
  porta: () => ({
    solid: [
      // Fuori: il cielo della sera e l'asfalto.
      box(66, 58, 2, '#5f9fc4', [0, -6, -27]),
      box(66, 12, 3, '#3d362c', [0, -30, -25]),
      ...[-36, 36].map((x) => box(7, 66, 12, '#9aa2a8', [x, -3, -14])),
      rod(9, 78, '#77828a', [0, 28, -14], ACROSS),
      box(8, 14, 5, '#3d362c', [46, -12, -14]),
      ball(2.4, '#d8322a', [46, -8, -11]),
    ],
    glow: [ball(4.5, '#ffab24', [46, 24, -12])],
    moving: Array.from({ length: 9 }, (_, i) =>
      box(65, 6.4, 5, i % 2 ? '#c9cdd1' : '#aab0b5', [0, -3.4 - i * 6.5, 0]),
    ),
    pivot: [0, 23, -17],
    move: (node, t) => (node.scale.y = 0.72 - 0.28 * Math.cos(t * 0.9)),
  }),
  stampanti: () => ({
    solid: [
      box(86, 12, 24, '#2f353b', [0, -30, -15]),
      ...[-36, 36].map((x) => box(6, 56, 6, '#9aa2a8', [x, 2, -18])),
      box(78, 6, 7, '#3f5a5f', [0, 29, -18]),
      box(50, 4, 20, '#14171a', [-2, -21, -14]),
      // Il pezzo che cresce sul piano.
      rod(9, 5, '#fa9f0b', [-2, -16, -12]),
      rod(7, 5, '#fa9f0b', [-2, -11, -12]),
      rod(5, 5, '#fa9f0b', [-2, -6, -12]),
      torus(8, 3.2, '#38c6e8', [45, 16, -20]),
      box(18, 7, 2, '#0d1410', [-24, -30, -2]),
    ],
    glow: [box(12, 3, 2, '#9cff3a', [-24, -30, -0.5]), ball(1.8, '#9cff3a', [26, -30, -2])],
    moving: [
      box(70, 3, 3, '#cfd3d6', [0, 3, -3]),
      box(16, 14, 12, '#d8322a', [0, 2, 0]),
      part(new THREE.ConeGeometry(3.5, 7, 10), '#d2a64e', [0, -8.5, 0], [Math.PI, 0, 0]),
    ],
    pivot: [0, 9, -12],
    move: (node, t) => (node.position.x = Math.sin(t * 3.1) * 15),
  }),
  rete: () => ({
    solid: [
      box(86, 20, 24, '#25303a', [0, -25, -15]),
      box(86, 2, 25, '#38424c', [0, -14, -15]),
      ...[-34, 0, 34].map((x, i) => rod(1.8, 40, '#14171a', [x, 4, -22], [0, 0, (1 - i) * 0.3])),
      ...[-40, 2, 40].map((x, i) => ball(2.6, '#14171a', [x - (i === 1 ? 2 : 0), 23, -22])),
      ...[-26, -14, -2, 10, 22].map((x) => box(8, 6, 3, '#0d1410', [x, -30, -2.5])),
      torus(13, 1.7, '#38c6e8', [-14, -31, -3], Math.PI, [0, 0, Math.PI]),
      torus(10, 1.7, '#fa9f0b', [10, -31, -2], Math.PI, [0, 0, Math.PI]),
    ],
    glow: [-28, -14, 0].map((x) => ball(2.6, '#9cff3a', [x, -22, -2])),
    moving: [14, 28].map((x) => ball(2.6, '#38c6e8', [x, 0, 0])),
    pivot: [0, -22, -2],
    move: (node, t) => (node.visible = Math.sin(t * 9) + Math.sin(t * 23) > -0.2),
  }),
  archivio: () => ({
    solid: [
      box(62, 66, 22, '#5e6b52', [0, -3, -17]),
      ...[-22, -1].flatMap((y) => [
        box(56, 19, 3, '#76856a', [0, y, -5]),
        box(20, 4, 4, '#cfd3d6', [0, y + 2, -3]),
        box(14, 5, 1, '#efe9da', [0, y - 5, -3.3]),
      ]),
      box(54, 17, 1, '#14171a', [0, 20, -5.5]),
    ],
    glow: [ball(2.4, '#9cff3a', [36, 24, -6])],
    moving: [
      box(56, 16, 5, '#86967a', [0, 0, 0]),
      box(20, 4, 4, '#cfd3d6', [0, 2, 3]),
      ...[-17, -2, 13].map((x, i) =>
        box(15, 13, 2, ['#e2a51c', '#e2dacb', '#a5533a'][i]!, [x, 11 - i, -3], [0, 0, (1 - i) * 0.06]),
      ),
    ],
    pivot: [0, 13, 0],
    move: (node, t) => (node.position.y = 13 - 5 * Math.max(0, Math.sin(t * 1.4))),
  }),
};

/** La parete dell'Officina: cemento, una lampada calda, i tubi dei fili. */
const wall = () =>
  painted(512, 320, (c) => {
    c.fillStyle = '#3a3128';
    c.fillRect(0, 0, 512, 320);
    for (let i = 0; i < 1400; i++) {
      c.fillStyle = scatter(i) > 0.5 ? 'rgba(255,235,200,0.05)' : 'rgba(0,0,0,0.09)';
      c.fillRect(scatter(i + 7) * 512, scatter(i + 19) * 320, 2 + scatter(i) * 5, 2);
    }
    for (const x of [28, 484, 500]) {
      c.fillStyle = '#6d6a63';
      c.fillRect(x, 0, 7, 320);
      c.fillStyle = '#a7a39a';
      c.fillRect(x + 2, 0, 2, 320);
      for (const y of [60, 230]) c.fillRect(x - 2, y, 11, 7);
    }
    const lamp = c.createRadialGradient(256, 20, 10, 256, 80, 330);
    lamp.addColorStop(0, 'rgba(255,196,120,0.35)');
    lamp.addColorStop(1, 'rgba(0,0,0,0.35)');
    c.fillStyle = lamp;
    c.fillRect(0, 0, 512, 320);
  });

/** Lamiera verniciata: grana, qualche graffio fino al metallo. */
const paint = () => {
  const texture = painted(256, 256, (c) => {
    c.fillStyle = '#d8d8d8';
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) {
      c.fillStyle = scatter(i) > 0.5 ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.1)';
      c.fillRect(scatter(i + 3) * 256, scatter(i + 5) * 256, 2, 2);
    }
    for (let i = 0; i < 22; i++) {
      c.fillStyle = 'rgba(255,255,255,0.7)';
      c.fillRect(scatter(i + 13) * 256, scatter(i + 91) * 256, 4 + scatter(i) * 22, 1);
    }
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
};

/** La faccia di un gettone: smalto rosso per gli attacchi, ottone per le mosse. */
const face = (kind: Attack | Move) =>
  painted(128, 128, (c) => {
    const attack = (ATTACKS as readonly string[]).includes(kind);
    c.fillStyle = attack ? '#9c2b24' : '#e8c476';
    c.fillRect(0, 0, 128, 128);
    c.strokeStyle = attack ? '#e0b766' : '#8a6a36';
    c.lineWidth = 6;
    c.beginPath();
    c.arc(64, 64, 55, 0, Math.PI * 2);
    c.stroke();
    const shape = new Path2D(ICONS[kind]);
    c.translate(64 - 38, 64 - 38);
    c.scale(76 / 24, 76 / 24);
    for (const [shift, color] of attack
      ? ([
          [0.9, '#4a0f0b'],
          [0, '#ffeab8'],
        ] as const)
      : ([
          [0.9, '#fff4cf'],
          [0, '#2e1c06'],
        ] as const)) {
      c.save();
      c.translate(shift, shift);
      c.fillStyle = color;
      c.fill(shape, 'evenodd');
      c.restore();
    }
  });

/** Riflessi obliqui sul vetro. */
const shine = () =>
  painted(128, 96, (c) => {
    c.clearRect(0, 0, 128, 96);
    c.fillStyle = 'rgba(200,230,255,0.07)';
    c.fillRect(0, 0, 128, 96);
    for (const [x, w, a] of [
      [20, 16, 0.22],
      [44, 5, 0.16],
      [96, 9, 0.1],
    ] as const) {
      c.fillStyle = `rgba(255,255,255,${a})`;
      c.beginPath();
      c.moveTo(x + 34, 0);
      c.lineTo(x + 34 + w, 0);
      c.lineTo(x + w, 96);
      c.lineTo(x, 96);
      c.fill();
    }
  });

const halo = () =>
  painted(128, 96, (c) => {
    c.fillStyle = '#6a6a6a';
    c.fillRect(0, 0, 128, 96);
    const light = c.createRadialGradient(64, 26, 4, 64, 40, 80);
    light.addColorStop(0, '#ffffff');
    light.addColorStop(1, '#5a5a5a');
    c.fillStyle = light;
    c.fillRect(0, 0, 128, 96);
  });

export function createScene(context: ShellContext, services: readonly Service[], title: string) {
  const stage = createStage(context, true);
  const { scene, camera, keep, mesh } = stage;
  scene.background = keep(wall());
  camera.fov = FOV;
  camera.position.set(0, 0, SIGHT / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
  camera.lookAt(0, 0, 0);
  const count = services.length;

  const reflections = context.environment('studio');
  const material = (options: THREE.MeshStandardMaterialParameters) =>
    keep(new THREE.MeshStandardMaterial(options));
  const solid = material({ vertexColors: true, roughness: 0.5, metalness: 0.15 });
  const metal = material({
    vertexColors: true,
    roughness: 0.3,
    metalness: 0.85,
    envMap: reflections,
    envMapIntensity: 0.8,
  });
  const lit = keep(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  const dim = material({ vertexColors: true, color: '#55504a', roughness: 0.4 });
  const plain = keep(new THREE.MeshBasicMaterial({ toneMapped: false }));

  const fuse = (parts: THREE.BufferGeometry[]) => {
    const merged = keep(mergeGeometries(parts));
    for (const geometry of parts) geometry.dispose();
    return merged;
  };
  const add = (parts: THREE.BufferGeometry[], skin: THREE.Material, parent: THREE.Object3D) => {
    const node = new THREE.Mesh(fuse(parts), skin);
    node.castShadow = node.receiveShadow = skin !== lit;
    parent.add(node);
    return node;
  };
  /** Tanti pezzi uguali, una chiamata sola. */
  const many = (geometry: THREE.BufferGeometry, skin: THREE.Material, total: number, shadow = true) => {
    const node = keep(new THREE.InstancedMesh(keep(geometry), skin, total));
    node.castShadow = node.receiveShadow = shadow;
    node.frustumCulled = false;
    node.count = 0;
    scene.add(node);
    return node;
  };

  // Il quadro: la lamiera verniciata, le viti, la targa con le righe di attenzione.
  const skin = keep(paint());
  const board = mesh(
    new RoundedBoxGeometry(1, 1, 1, 3, 0.012),
    new THREE.MeshStandardMaterial({ color: '#56655f', map: skin, roughness: 0.45, metalness: 0.25 }),
    [0, 0, 0],
  );
  board.castShadow = false;
  const screws = many(
    fuse([rod(6, 5, '#c3c7cc', [0, 0, 0], FRONT), box(9, 2, 2, '#55504a', [0, 0, 3])]),
    metal,
    4,
  );
  const label = mesh(
    new THREE.PlaneGeometry(190, 22),
    new THREE.MeshStandardMaterial({
      roughness: 0.5,
      map: keep(
        painted(760, 88, (c) => {
          c.fillStyle = '#e2a51c';
          c.fillRect(0, 0, 760, 88);
          c.fillStyle = '#1d1a14';
          for (const from of [0, 664])
            for (let x = from - 44; x < from + 96; x += 44) {
              c.beginPath();
              c.moveTo(Math.max(from, x), 88);
              c.lineTo(Math.min(from + 96, x + 22), 88);
              c.lineTo(Math.min(from + 96, x + 66), 0);
              c.lineTo(Math.max(from, Math.min(from + 96, x + 44)), 0);
              c.fill();
            }
          c.font = '700 44px system-ui, sans-serif';
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText(title, 380, 47, 540);
        }),
      ),
    }),
    [0, 0, 0],
  );

  // La cassetta di uno sportello: fondo, pareti, cornice, cerniere, maniglia, targhetta. Uguale per tutti.
  const frameShape = new THREE.Shape()
    .moveTo(-59, -29)
    .lineTo(59, -29)
    .lineTo(59, 55)
    .lineTo(-59, 55)
    .closePath();
  frameShape.holes.push(
    new THREE.Path().moveTo(-53, -23).lineTo(-53, 49).lineTo(53, 49).lineTo(53, -23).closePath(),
  );
  const frames = many(
    fuse([
      part(
        new THREE.ExtrudeGeometry(frameShape, {
          depth: 5,
          bevelThickness: 2,
          bevelSize: 2,
          bevelOffset: -2,
          bevelSegments: 2,
        }),
        '#9aa2a4',
        [0, 0, -1],
      ),
      ...[-55, 55].map((x) => box(4, 76, 30, '#3b4441', [x, 13, -16])),
      ...[-25, 51].map((y) => box(110, 4, 30, '#3b4441', [0, y, -16])),
      box(116, 24, 7, '#231e19', [0, -42, 0]),
    ]),
    solid,
    count,
  );
  const hardware = many(
    fuse([
      ...[-2, 30].map((y) => rod(3.5, 16, '#d5d8da', [-58, y, 7])),
      rod(2.6, 20, '#d5d8da', [57, 13, 11]),
      ...[4, 22].map((y) => rod(1.8, 6, '#d5d8da', [57, y, 7], FRONT)),
      ...[-55, 55].flatMap((x) => [-25, 51].map((y) => ball(2.4, '#e8e4da', [x, y, 7]))),
      ...[-52, 52].map((x) => ball(2.2, '#d2a64e', [x, -42, 4])),
    ]),
    metal,
    count,
  );

  const back = many(
    new THREE.PlaneGeometry(106, 72),
    keep(new THREE.MeshBasicMaterial({ map: keep(halo()) })),
    count,
    false,
  );
  const shade = (opacity: number) =>
    many(
      new THREE.PlaneGeometry(106, 72),
      keep(new THREE.MeshBasicMaterial({ color: '#04050a', transparent: true, opacity, depthWrite: false })),
      count,
      false,
    );
  const dark = shade(0.62);
  const half = shade(0.32);
  const glass = many(
    new THREE.PlaneGeometry(106, 72),
    keep(new THREE.MeshBasicMaterial({ map: keep(shine()), transparent: true, depthWrite: false })),
    count,
    false,
  );
  glass.renderOrder = 2;

  const minis = services.map((service, i) => {
    const model = MINIS[service]();
    const group = new THREE.Group();
    // La miniatura sta un po' più in alto del centro, sopra la targhetta.
    scene.add(group);
    const inside = new THREE.Group();
    inside.position.y = 13;
    group.add(inside);
    const body = add(model.solid, solid, inside);
    body.castShadow = false;
    const moving = add(model.moving, solid, inside);
    moving.position.set(...model.pivot);
    const glow = add(model.glow, lit, inside);
    // Anche fermo, ogni pezzo sta in una posa credibile.
    model.move(moving, i * 1.7);
    return { group, moving, glow, model, phase: i * 1.7 };
  });

  // La spia di ogni targhetta, le gocce sul vetro, lo scudo d'ottone, la cartuccia della copia.
  const lamps = many(new THREE.SphereGeometry(4.2, 14, 10), plain, count, false);
  const drops = many(
    new THREE.SphereGeometry(4, 10, 8).scale(1, 1.35, 0.5),
    material({ color: '#c3262f', roughness: 0.15, emissive: '#5c0a10' }),
    count * 6,
    false,
  );
  const crest = new THREE.Shape()
    .moveTo(0, 17)
    .lineTo(15, 11)
    .quadraticCurveTo(15, -9, 0, -18)
    .quadraticCurveTo(-15, -9, -15, 11)
    .closePath();
  const shields = many(
    fuse([
      part(
        new THREE.ExtrudeGeometry(crest, { depth: 3, bevelThickness: 2, bevelSize: 2, bevelOffset: -2 }),
        '#f0bd5c',
        [0, 0, 0],
      ),
      box(3, 22, 2, '#fff0c4', [0, -1, 5]),
      ...[-9, 9].map((x) => ball(2, '#d5d8da', [x, 8, 5])),
    ]),
    metal,
    count,
  );
  const pips = many(new THREE.SphereGeometry(2.6, 10, 8), plain, count * 2, false);
  const carts = many(
    fuse([
      box(24, 27, 8, '#25303a', [0, 0, 0]),
      box(18, 13, 2, '#e2dacb', [0, -4, 4.4]),
      box(12, 2, 1, '#38424c', [0, -2, 6]),
      box(12, 2, 1, '#38424c', [0, -6, 6]),
      box(13, 7, 2, '#c3c7cc', [2, 8, 4.4]),
    ]),
    solid,
    count,
  );

  // I gettoni: un disco di metallo col bordo, e la faccia col suo disegno.
  const disc = fuse([rod(1, 0.26, '#d9b264', [0, 0, 0], FRONT), torus(0.93, 0.09, '#f3dca4', [0, 0, 0.12])]);
  const coins = many(disc, metal, 24);
  // I gettoni degli attacchi cadono tutti insieme: stanno in un gruppo che scende, senza rifare niente.
  const falling = new THREE.Group();
  scene.add(falling);
  const incoming = many(disc.clone(), metal, count);
  falling.add(incoming);
  const flat = new THREE.CircleGeometry(0.86, 24).translate(0, 0, 0.15);
  const faces = new Map(
    COINS.map((kind) => [
      kind,
      many(
        flat.clone(),
        material({ map: keep(face(kind)), roughness: 0.35, metalness: 0.45, envMap: reflections }),
        8,
        false,
      ),
    ]),
  );
  flat.dispose();
  for (const kind of ATTACKS) falling.add(faces.get(kind)!);
  // La mensoletta del gettone in arrivo.
  const ledges = many(fuse([box(34, 5, 12, '#c9a35c', [0, 0, 0])]), metal, count);

  // Il giro dei cavi da uno sportello a quello alla sua destra, con la freccia.
  const pipes = many(new THREE.CylinderGeometry(3.2, 3.2, 1, 10), plain, count, false);
  const arrows = many(new THREE.ConeGeometry(9, 17, 12), plain, count);

  // La leva: base di bachelite, morsetti di rame, manico rosso.
  const lever = new THREE.Group();
  scene.add(lever);
  add(
    [
      box(58, 122, 10, '#1d1a17', [0, 0, 0]),
      ...[-46, 46].flatMap((y) => [-19, 19].map((x) => ball(3.5, '#d5d8da', [x, y, 6]))),
    ],
    solid,
    lever,
  );
  add(
    [
      ...[-14, 14].flatMap((x) => [-40, 34].map((y) => box(7, 14, 16, '#c8793a', [x, y, 10]))),
      rod(5, 40, '#c3c7cc', [0, -8, 12], ACROSS),
    ],
    metal,
    lever,
  );
  const arm = new THREE.Group();
  arm.position.set(0, -8, 14);
  lever.add(arm);
  add(
    [-14, 14].map((x) => box(5, 54, 5, '#c8793a', [x, 25, 0])),
    metal,
    arm,
  );
  add(
    [rod(7.5, 38, '#c8372d', [0, 54, 0], ACROSS), ...[-20, 20].map((x) => ball(8, '#2a2621', [x, 54, 0]))],
    solid,
    arm,
  );

  // Il vassoio di legno delle mosse e il segno su quella scelta.
  const oak = keep(
    painted(256, 128, (c) => {
      c.fillStyle = '#8a6244';
      c.fillRect(0, 0, 256, 128);
      for (let i = 0; i < 50; i++) {
        c.fillStyle = `rgba(60,35,18,${0.2 + scatter(i) * 0.35})`;
        c.fillRect(0, scatter(i + 3) * 128, 256, 1 + scatter(i + 9) * 1.5);
      }
    }),
  );
  const tray = mesh(
    new RoundedBoxGeometry(1, 1, 1, 2, 0.04),
    new THREE.MeshStandardMaterial({ map: oak, roughness: 0.55 }),
    [0, 0, 0],
  );
  const chosen = mesh(
    new THREE.TorusGeometry(27, 3, 8, 36),
    new THREE.MeshBasicMaterial({ color: '#b8ff3a', toneMapped: false }),
    [0, 0, 0],
  );

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  let plan: Plan | null = null;
  let doors: readonly Door[] = [];
  let moves: readonly Move[] = [];
  let picked: Move = 'scudo';
  let held: { move: Move; x: number; y: number } | null = null;
  let time = 0;
  let pulled = 0;
  let dropped = 1;

  const px = () => SIGHT / plan!.height;
  /** Un punto della pagina (pixel della tela) nella scena. */
  const where = (x: number, y: number, z = 0): [number, number, number] => [
    (x - plan!.width / 2) * px(),
    (plan!.height / 2 - y) * px(),
    z * plan!.unit * px(),
  ];
  /** Un punto di uno sportello, in misure di progetto dal suo centro. */
  const onDoor = (i: number, x: number, y: number, z: number) => {
    const door = plan!.doors[i]!;
    return where(door.x + x * plan!.unit, door.y - y * plan!.unit, z);
  };

  function put(
    node: THREE.InstancedMesh,
    at: readonly [number, number, number],
    scale = 1,
    turn = 0,
    long = 1,
  ): number {
    const u = plan!.unit * px();
    const index = node.count++;
    dummy.position.set(...at);
    dummy.rotation.set(0, 0, turn);
    dummy.scale.set(u * scale, u * scale * long, u * scale);
    dummy.updateMatrix();
    node.setMatrixAt(index, dummy.matrix);
    node.instanceMatrix.needsUpdate = true;
    return index;
  }
  const tint = (node: THREE.InstancedMesh, index: number, hex: string) => {
    node.setColorAt(index, color.set(hex));
    node.instanceColor!.needsUpdate = true;
  };
  function coin(
    kind: Attack | Move,
    at: readonly [number, number, number],
    radius: number,
    body = coins,
  ): void {
    tint(body, put(body, at, radius), body === incoming ? '#b9bcc2' : '#ffffff');
    put(faces.get(kind)!, at, radius);
  }

  /** I gettoni si rimettono tutti: cambiano con le mosse e con il turno. */
  function mint(): void {
    coins.count = incoming.count = 0;
    for (const node of faces.values()) node.count = 0;
    if (!plan) return;
    doors.forEach((door, i) => {
      if (door.attack) coin(door.attack, onDoor(i, SPOT.attack[0], SPOT.attack[1], 16), 16, incoming);
      door.planned.forEach((move, k) =>
        coin(move, onDoor(i, SPOT.planned[0] - k * 27, SPOT.planned[1], 20), 13),
      );
    });
    plan.tray.forEach((at, i) => {
      const move = moves[i]!;
      coin(move, where(at.x, at.y - 9 * plan!.unit, move === picked ? 22 : 12), 22);
    });
    if (held) coin(held.move, where(held.x, held.y, 60), 22);
  }

  /** Tutto ciò che dipende dallo stato degli sportelli. */
  function dress(): void {
    if (!plan) return;
    for (const node of [
      frames,
      hardware,
      back,
      dark,
      half,
      glass,
      lamps,
      drops,
      shields,
      pips,
      carts,
      ledges,
    ])
      node.count = 0;
    pipes.count = arrows.count = 0;
    doors.forEach((door, i) => {
      const { state } = door;
      put(frames, onDoor(i, 0, 0, 0));
      put(hardware, onDoor(i, 0, 0, 0));
      put(glass, onDoor(i, 0, 13, 1));
      tint(back, put(back, onDoor(i, 0, 13, -29)), ['#c79a62', '#8c2f3c', '#23262e', '#8a6a2c'][state]!);
      if (state === OFF) put(dark, onDoor(i, 0, 13, 0));
      if (state === HALF) put(half, onDoor(i, 0, 13, 0));
      tint(lamps, put(lamps, onDoor(i, -45, -42, 5)), ['#8fdc14', '#ff3b2f', '#3a342c', '#ffab24'][state]!);
      if (state === INFECTED)
        for (let k = 0; k < 6; k++) {
          const seed = i * 11 + k;
          put(
            drops,
            onDoor(i, -46 + k * 18 + scatter(seed) * 8, 42 - scatter(seed + 5) * 24, 4),
            0.6 + scatter(seed + 9) * 0.6,
          );
        }
      if (door.shield > 0) {
        put(shields, onDoor(i, -46, 42, 12), door.shield > 1 ? 1 : 0.85);
        for (let k = 0; k < door.shield; k++)
          tint(pips, put(pips, onDoor(i, -50 + k * 8, 21, 14)), '#b8ff3a');
      }
      if (door.copy) put(carts, onDoor(i, 38, -6, 9));
      if (door.attack) put(ledges, onDoor(i, SPOT.attack[0], SPOT.attack[1] - 17, 12));
      const group = minis[i]!.group;
      group.position.set(...onDoor(i, 0, 0, 0));
      group.scale.setScalar(plan!.unit * px());
      minis[i]!.glow.visible = state !== OFF;
      minis[i]!.glow.material = state === HALF ? dim : lit;

      // Il cavo verso destra: si accende di rosso quando il male sta per passare.
      const a = onDoor(i, 0, 13, -34);
      const b = onDoor((i + 1) % count, 0, 13, -34);
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const turn = Math.atan2(dy, dx) - Math.PI / 2;
      const mid = [a[0] + dx / 2, a[1] + dy / 2, a[2]] as const;
      const hue = state === INFECTED ? '#ff4438' : '#c8793a';
      tint(pipes, put(pipes, mid, 1, turn, Math.hypot(dx, dy) / (plan!.unit * px())), hue);
      tint(arrows, put(arrows, [mid[0], mid[1], a[2] + 0.01], 1, turn), hue);
    });
    mint();
  }

  /** I gettoni in arrivo, più in alto di dove poseranno. */
  function fall(): void {
    falling.position.y = plan ? (1 - dropped) * (1 - dropped) * 40 * plan.unit * px() : 0;
  }

  function swing(): void {
    // Da in alto a in basso e ritorno.
    arm.rotation.x = 0.45 + Math.sin(pulled * Math.PI) * 1.9;
  }
  swing();

  return {
    view: { scene, camera, contact: 0.04 },
    /** Segue la pagina. */
    place(next: Plan): void {
      plan = next;
      const u = next.unit * px();
      const { board: area } = next;
      board.position.set(...where(area.x, area.y, -50));
      board.scale.set(area.w * px(), area.h * px(), 20 * u);
      skin.repeat.set(area.w / 220, area.h / 220);
      // La targa sta nell'angolo in alto a sinistra, dove non arriva nessuno sportello.
      label.position.set(
        ...where(area.x - area.w / 2 + 100 * next.unit, area.y - area.h / 2 + 15 * next.unit, -36),
      );
      label.scale.setScalar(u * 0.7);
      screws.count = 0;
      for (const x of [-1, 1])
        for (const y of [-1, 1])
          put(
            screws,
            where(
              area.x + x * (area.w / 2 - 14 * next.unit),
              area.y + y * (area.h / 2 - 14 * next.unit),
              -38,
            ),
          );
      lever.visible = !!next.lever;
      if (next.lever) {
        lever.position.set(...where(next.lever.x, next.lever.y, -20));
        lever.scale.setScalar((next.lever.h / 150) * px());
      }
      const first = next.tray[0];
      tray.visible = chosen.visible = !!first;
      if (first) {
        const left = Math.min(...next.tray.map((b) => b.x - b.w / 2));
        const right = Math.max(...next.tray.map((b) => b.x + b.w / 2));
        const top = Math.min(...next.tray.map((b) => b.y - b.h / 2));
        const bottom = Math.max(...next.tray.map((b) => b.y + b.h / 2));
        tray.position.set(...where((left + right) / 2, (top + bottom) / 2, -24));
        tray.scale.set((right - left + 10) * px(), (bottom - top + 10) * px(), 16 * u);
        chosen.scale.setScalar(u);
      }
      this.aim();
      dress();
    },
    /** Lo stato degli sportelli. `fresh`: i gettoni degli attacchi cadono al loro posto. */
    show(next: readonly Door[], available: readonly Move[], fresh = false): void {
      doors = next;
      moves = available;
      if (fresh && !context.reducedMotion) dropped = 0;
      dress();
      fall();
    },
    aim(move: Move = picked): void {
      picked = move;
      const at = plan?.tray[moves.indexOf(move)];
      if (at) chosen.position.set(...where(at.x, at.y - 9 * plan!.unit, 16));
      mint();
    },
    /** Il gettone che segue il dito, o null. */
    carry(next: { move: Move; x: number; y: number } | null): void {
      held = next;
      mint();
    },
    pull(): void {
      pulled = 1;
    },
    animate(delta: number): void {
      time += delta;
      if (pulled > 0) {
        pulled = Math.max(0, pulled - delta * 1.6);
        if (!context.reducedMotion) swing();
      }
      if (dropped < 1) {
        dropped = Math.min(1, dropped + delta * 3);
        fall();
      }
      if (context.reducedMotion) return;
      doors.forEach((door, i) => {
        const { model, moving, phase } = minis[i]!;
        // Spento sta fermo; infetto va a scatti.
        if (door.state === OK) model.move(moving, time + phase);
        else if (door.state === INFECTED)
          model.move(moving, Math.floor((time + phase) * 7) / 5 + Math.sin(time * 31) * 0.05);
      });
    },
    dispose(): void {
      scene.traverse((node) => {
        if (node instanceof THREE.Mesh) node.geometry.dispose();
      });
      stage.dispose();
    },
  };
}
