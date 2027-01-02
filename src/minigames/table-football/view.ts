// Il tavolo da vicino: stessi colori del calcio balilla dell'area pausa, costruito in codice sulle misure delle
// regole, così ciò che si vede è ciò che la palla tocca. Si guarda dal lato del giocatore, dall'alto.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { isTouch } from '../../explorer/touch';
import { disposeTree } from '../../rendering/dispose';
import { surfaced, withSurfaces, type SurfaceKind } from '../../rendering/surfaces';
import type { ShellContext } from '../shell/types';
import { fitToHost } from '../strato-su-strato/fit';
import { keepInView, onScreen } from '../strato-su-strato/inview';
import { BALL_RADIUS, FIELD, GOALS_TO_WIN, GOAL_HALF, KICK_TIME, RODS, type Match } from './logic';

// Stessi colori e stesse superfici del tavolo costruito per la stanza (scripts/stanze/pausa.py).
const COLOR = {
  field: '#2f7a4b',
  line: '#e9e2d2',
  wood: '#9c6b45',
  dark: '#5e4030',
  black: '#15181e',
  chrome: '#c7cdd8',
  /** Il giocatore è petrolio, più acceso che nella stanza per staccare dal campo; l'avversario mattone. */
  team: ['#22b4b8', '#c2412d'],
  skin: '#b97f5c',
  hair: '#2a1c14',
  shorts: '#e9e2d2',
  legs: '#2a2f38',
  /** Il legno che affiora dove la vernice è consumata. */
  worn: '#d2b48c',
  ball: '#ffd23a',
  /** Ciò che muove il giocatore ha le manopole arancioni, come tutto ciò che si usa. */
  mine: '#ff9a2e',
  /** Il pavimento dell'area pausa (pausa.py). */
  floor: '#a08266',
  night: '#16110e',
  rug: ['#9a4a3a', '#e9e2d2', '#24606a'],
  diamonds: ['#3a828c', '#c99a2e', '#3a828c', '#e9e2d2'],
} as const;

const ROD_HEIGHT = 0.082;
const WALL = { thick: 0.05, height: 0.1 } as const;
const FLOOR = -0.76;
/** La stanza sotto il tavolo sta in penombra: conta il campo. */
const SHADE = 0.55;

/**
 * Un pezzo colorato nei vertici, con la sua superficie vera, al suo posto: le parti ferme si uniscono in un
 * disegno solo. Le superfici si preparano prima di spostare il pezzo.
 */
function piece(
  geometry: THREE.BufferGeometry,
  kind: SurfaceKind,
  color: string,
  x = 0,
  y = 0,
  z = 0,
  shade = 1,
): THREE.BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  if (flat !== geometry) geometry.dispose();
  surfaced(flat, kind);
  const { r, g, b } = new THREE.Color(color).multiplyScalar(shade);
  const count = flat.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3);
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return flat.translate(x, y, z);
}

/**
 * Il profilo dell'omino, tornito in un pezzo solo, dal piede ai capelli. Per ogni anello: altezza rispetto
 * all'asta, raggio, quanto si stringe verso la porta (x) e quanto si allarga lungo l'asta (z).
 */
const PROFILE = [
  [-0.074, 0, 0.8, 1.2],
  [-0.074, 0.015, 0.8, 1.25],
  [-0.058, 0.0165, 0.8, 1.25],
  [-0.045, 0.01, 0.9, 1.2],
  [-0.022, 0.0125, 0.85, 1.25],
  [-0.008, 0.0165, 0.8, 1.25],
  [0.013, 0.022, 0.75, 1.4],
  [0.021, 0.007, 1, 1],
  [0.031, 0.0115, 1, 1],
  [0.04, 0.0095, 1, 1],
  [0.044, 0, 1, 1],
] as const;
/** Fasce di vernice: da dove comincia ogni colore, salendo. La maglia è quella della squadra. */
const BANDS = [
  [0.039, COLOR.hair],
  [0.019, COLOR.skin],
  [-0.009, 'shirt'],
  [-0.021, COLOR.shorts],
  [-1, COLOR.legs],
] as const;
/** Gli spigoli che la pallina e le dita consumano: la punta del piede e le spalle. */
const EDGES = [-0.074, -0.058, 0.013];

function figurine(shirt: string): THREE.BufferGeometry {
  const lathe = new THREE.LatheGeometry(
    PROFILE.map(([y, radius]) => new THREE.Vector2(radius, y)),
    8,
  );
  // Cucita in un pezzo solo: la luce scorre liscia, come su un omino tornito e verniciato.
  lathe.deleteAttribute('uv');
  lathe.deleteAttribute('normal');
  const turned = mergeVertices(lathe);
  lathe.dispose();
  const ring = (y: number) =>
    PROFILE.reduce((best, row) => (Math.abs(row[0] - y) < Math.abs(best[0] - y) ? row : best));
  const points = turned.getAttribute('position');
  for (let i = 0; i < points.count; i++) {
    const [, , slim, wide] = ring(points.getY(i));
    points.setX(i, points.getX(i) * slim);
    points.setZ(i, points.getZ(i) * wide);
  }
  turned.computeVertexNormals();
  const body = turned.toNonIndexed();
  turned.dispose();
  const position = body.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  const paint = new THREE.Color();
  const worn = new THREE.Color(COLOR.worn);
  for (let i = 0; i < position.count; i += 3) {
    // Un colore per faccia: le fasce di vernice hanno il bordo netto.
    const middle = (position.getY(i) + position.getY(i + 1) + position.getY(i + 2)) / 3;
    const band = BANDS.find(([from]) => middle >= from)![1];
    for (let k = i; k < i + 3; k++) {
      paint.set(band === 'shirt' ? shirt : band);
      if (EDGES.some((edge) => Math.abs(edge - position.getY(k)) < 0.001)) paint.lerp(worn, 0.3);
      colors.set([paint.r, paint.g, paint.b], k * 3);
    }
  }
  body.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return body;
}

export interface Table {
  view: { scene: THREE.Scene; camera: THREE.PerspectiveCamera; contact: number };
  /** Porta il disegno allo stato della partita. */
  sync(match: Match, delta: number): void;
  dispose(): void;
}

/** Lunghezza di una stecca, da una punta all'altra delle aste. */
const ROD_REACH = FIELD.width + 0.34;

/** Fin dove arrivano le manopole con le stecche a fine corsa, e i bordi del tavolo. */
export function extremes(): THREE.Vector3[] {
  const points: THREE.Vector3[] = [];
  for (const { x, side, travel } of RODS) {
    const end = side === 0 ? 1 : -1;
    const tip = ROD_REACH / 2 + 0.03 + 0.05;
    for (const slide of [-travel, travel])
      for (const y of [ROD_HEIGHT - 0.019, ROD_HEIGHT + 0.019])
        points.push(new THREE.Vector3(x, y, end * tip + slide));
  }
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      points.push(
        new THREE.Vector3(
          x * (FIELD.length / 2 + WALL.thick),
          WALL.height,
          z * (FIELD.width / 2 + WALL.thick),
        ),
      );
  return points;
}

/** La palla si disegna più grande di come urta: a misura vera si perde di vista. */
const BALL_SEEN = 1.4;

/** Dall'alto e un po' dal proprio lato: lontano quanto basta perché il tavolo stia nel riquadro. */
export function pose(camera: THREE.PerspectiveCamera, ratio: number, touch: boolean): void {
  const look = new THREE.Vector3(0, 0, touch ? 0.1 : 0.03);
  const from = new THREE.Vector3(0, 1, 0.62).normalize();
  camera.aspect = ratio;
  const tangent = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const distance = Math.max(0.86 / (tangent * ratio), (touch ? 0.58 : 0.66) / tangent);
  camera.position.copy(from).multiplyScalar(distance).add(look);
  camera.lookAt(look);
  camera.updateProjectionMatrix();
}

export function createTable({ quality, environment, canvas, host, reducedMotion }: ShellContext): Table {
  // Col dito la scena sta nel riquadro e attorno si vede di più: si guarda più da vicino.
  const touch = isTouch();
  const scene = new THREE.Scene();
  const detail = quality.level !== 'low';
  scene.environment = environment('studio');
  scene.environmentIntensity = 0.55;
  scene.background = new THREE.Color(COLOR.night);

  const sun = new THREE.DirectionalLight('#ffe2bd', 1.9);
  sun.position.set(-0.7, 1.8, 0.9);
  sun.castShadow = quality.shadowMapSize > 0;
  sun.shadow.mapSize.setScalar(quality.shadowMapSize || 1);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.004;
  Object.assign(sun.shadow.camera, { left: -0.9, right: 0.9, top: 0.7, bottom: -0.7, near: 0.8, far: 3.5 });
  const fill = new THREE.HemisphereLight('#fff1dd', '#40302a', detail ? 0.35 : 1.2);
  scene.add(sun, fill);

  const solid = withSurfaces(new THREE.MeshStandardMaterial({ vertexColors: true }));
  const glossy = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28 });

  const add = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
    parent: THREE.Object3D = scene,
  ) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const fixed: THREE.BufferGeometry[] = [];
  const box = (
    kind: SurfaceKind,
    color: string,
    [w, h, d]: [number, number, number],
    x: number,
    y: number,
    z: number,
    radius = 0,
    shade = 1,
  ) =>
    fixed.push(
      piece(
        radius ? new RoundedBoxGeometry(w, h, d, 2, radius) : new THREE.BoxGeometry(w, h, d),
        kind,
        color,
        x,
        y,
        z,
        shade,
      ),
    );

  // Il campo, con le righe.
  const { length, width } = FIELD;
  box('fabric', COLOR.field, [length, 0.02, width], 0, -0.01, 0);
  box('paint', COLOR.line, [0.008, 0.001, width], 0, 0.001, 0);
  fixed.push(
    piece(new THREE.RingGeometry(0.082, 0.09, 48).rotateX(-Math.PI / 2), 'paint', COLOR.line, 0, 0.0016, 0),
  );
  for (const end of [-1, 1]) {
    box('paint', COLOR.line, [0.006, 0.001, 0.3], end * (length / 2 - 0.09), 0.001, 0);
    for (const z of [-0.15, 0.15])
      box('paint', COLOR.line, [0.09, 0.001, 0.006], end * (length / 2 - 0.045), 0.001, z);
  }

  // Sponde, testate con la porta, mobile e gambe.
  const half = { x: length / 2 + WALL.thick / 2, z: width / 2 + WALL.thick / 2 };
  const rail = WALL.height / 2 - 0.02;
  for (const side of [-1, 1])
    box(
      'wood',
      COLOR.wood,
      [length + 2 * WALL.thick, WALL.height, WALL.thick],
      0,
      rail,
      side * half.z,
      0.012,
    );
  const post = width / 2 - GOAL_HALF;
  for (const end of [-1, 1]) {
    for (const side of [-1, 1])
      box(
        'wood',
        COLOR.wood,
        [WALL.thick, WALL.height, post],
        end * half.x,
        rail,
        side * (GOAL_HALF + post / 2),
        0.012,
      );
    // La bocca della porta e la traversa.
    box('paint', COLOR.black, [WALL.thick, 0.05, GOAL_HALF * 2], end * half.x, -0.045, 0);
    box('wood', COLOR.wood, [0.02, 0.018, GOAL_HALF * 2], end * half.x, 0.07, 0, 0.006);
  }
  box('wood', COLOR.dark, [length + 2 * WALL.thick, 0.13, width + 2 * WALL.thick], 0, -0.095, 0, 0.02);
  // Le gambe di metallo nero, un po' aperte, come al tavolo della stanza.
  const up = new THREE.Vector3(0, 1, 0);
  const lean = new THREE.Quaternion();
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      const top = new THREE.Vector3(x * 0.52, -0.15, z * 0.27);
      const foot = new THREE.Vector3(x * 0.6, FLOOR, z * 0.33);
      const leg = top.clone().sub(foot);
      lean.setFromUnitVectors(up, leg.clone().normalize());
      const bar = new THREE.CylinderGeometry(0.03, 0.028, leg.length(), 10).applyQuaternion(lean);
      const middle = top.add(foot).multiplyScalar(0.5);
      fixed.push(piece(bar, 'metal', COLOR.black, middle.x, middle.y, middle.z));
    }

  // Sotto, il pavimento a doghe e il tappeto del salotto, in penombra.
  const [rows, first, planks] = [36, -3.36, 10];
  for (let row = 0; row < rows; row++) {
    const z = first + row * 0.14;
    const start = -6 + ((row * 0.618) % 1) * 1.2;
    for (let i = 0; i < planks; i++)
      // Doghe accostate, quasi dello stesso tono: il pavimento non deve rubare l'occhio al campo.
      box(
        'wood',
        COLOR.floor,
        [1.2, 0.02, 0.14],
        start + i * 1.2,
        FLOOR - 0.01,
        z,
        0,
        SHADE * (0.97 + ((row * 7 + i * 3) % 5) * 0.015),
      );
  }
  const rug = { x: -0.5, z: -0.95 };
  [
    [2.6, 1.3],
    [2.4, 1.1],
    [2.2, 0.9],
  ].forEach(([w, d], i) =>
    box('fabric', COLOR.rug[i]!, [w!, 0.004, d!], rug.x, FLOOR + 0.002 + i * 0.002, rug.z, 0, SHADE),
  );
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 2; j++)
      fixed.push(
        piece(
          new THREE.BoxGeometry(0.16, 0.002, 0.16).rotateY(Math.PI / 4),
          'fabric',
          COLOR.diamonds[(i + j * 2) % 4]!,
          rug.x - 0.84 + i * 0.42,
          FLOOR + 0.008,
          rug.z - 0.2 + j * 0.4,
          SHADE,
        ),
      );
  add(mergeGeometries(fixed), solid, 0, 0, 0);
  for (const part of fixed) part.dispose();

  // Le stecche: asta di metallo e manopola nera dal lato di chi la usa.
  const rods = RODS.map((rod) => {
    const group = new THREE.Group();
    group.position.set(rod.x, ROD_HEIGHT, 0);
    const end = rod.side === 0 ? 1 : -1;
    const reach = ROD_REACH;
    const parts = [
      piece(
        new THREE.CylinderGeometry(0.0065, 0.0065, reach, 12).rotateX(Math.PI / 2),
        'metal',
        COLOR.chrome,
      ),
      piece(
        new THREE.CylinderGeometry(0.017, 0.019, 0.1, 14).rotateX((Math.PI / 2) * end),
        'paint',
        rod.side === 0 ? COLOR.mine : COLOR.black,
        0,
        0,
        end * (reach / 2 + 0.03),
      ),
      piece(
        new THREE.CylinderGeometry(0.021, 0.021, 0.008, 14).rotateX(Math.PI / 2),
        'metal',
        COLOR.chrome,
        0,
        0,
        end * (reach / 2 - 0.022),
      ),
    ];
    const bar = add(mergeGeometries(parts), solid, 0, 0, 0, group);
    bar.castShadow = true;
    for (const part of parts) part.dispose();
    scene.add(group);
    return group;
  });

  // Gli omini: un disegno per squadra.
  const squads = ([0, 1] as const).map((side) => {
    const count = RODS.reduce((sum, rod) => sum + (rod.side === side ? rod.men.length : 0), 0);
    const mesh = new THREE.InstancedMesh(figurine(COLOR.team[side]), glossy, count);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(mesh);
    return mesh;
  });
  const place = new THREE.Matrix4();
  const offset = new THREE.Matrix4();
  const next = [0, 0];
  /** Porta gli omini dove stanno le loro stecche. */
  function line(): void {
    next[0] = next[1] = 0;
    for (let i = 0; i < RODS.length; i++) {
      const { side, men } = RODS[i]!;
      const group = rods[i]!;
      group.updateMatrix();
      for (const z of men) {
        place.multiplyMatrices(group.matrix, offset.makeTranslation(0, 0, z));
        squads[side]!.setMatrixAt(next[side]!++, place);
      }
    }
    for (const squad of squads) squad.instanceMatrix.needsUpdate = true;
  }

  const ball = add(
    new THREE.SphereGeometry(BALL_RADIUS * BALL_SEEN, 24, 16),
    new THREE.MeshStandardMaterial({ color: COLOR.ball, roughness: 0.35 }),
    0,
    0,
    0,
  );
  ball.castShadow = true;

  // Il segnapunti: una pallina di legno colorato per gol, sopra la testata di chi li ha fatti.
  const chrome = new THREE.MeshStandardMaterial({ color: COLOR.chrome, roughness: 0.22, metalness: 1 });
  const beads = ([0, 1] as const).map((team) => {
    const x = (team === 0 ? -1 : 1) * half.x;
    add(new THREE.CylinderGeometry(0.004, 0.004, 0.26, 8).rotateX(Math.PI / 2), chrome, x, 0.11, -0.22);
    const material = new THREE.MeshStandardMaterial({ color: COLOR.team[team], roughness: 0.4 });
    return Array.from({ length: GOALS_TO_WIN }, (_, i) =>
      add(new THREE.SphereGeometry(0.017, 16, 12), material, x, 0.11, -0.33 + i * 0.037),
    );
  });

  const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.05, 20);
  let aspect = 0;
  function frame(): void {
    const ratio = !touch && canvas.clientHeight ? canvas.clientWidth / canvas.clientHeight : camera.aspect;
    if (ratio === aspect) return;
    pose(camera, (aspect = ratio), touch);
  }
  frame();
  const unfit = fitToHost(scene, camera, canvas, host, frame);
  const points = extremes();
  const unkeep = keepInView(scene, camera, canvas, host, (base) => onScreen(base, points));

  return {
    view: { scene, camera, contact: 0.05 },
    sync(match, delta) {
      frame();
      for (let i = 0; i < RODS.length; i++) {
        const rod = RODS[i]!;
        const team = match.teams[rod.side];
        const group = rods[i]!;
        group.position.z = team.slide * rod.travel;
        // Il calcio: la fila ruota attorno all'asta, verso la porta avversaria.
        const swing = team.kick > 0 ? Math.sin((1 - team.kick / KICK_TIME) * Math.PI) : 0;
        group.rotation.z = (rod.side === 0 ? 1 : -1) * swing * 0.9;
      }
      line();
      ball.position.set(match.x, BALL_RADIUS * BALL_SEEN, match.z);
      if (!reducedMotion) ball.rotation.z -= (match.vx * delta) / BALL_RADIUS;
      for (let team = 0; team < 2; team++)
        for (let i = 0; i < GOALS_TO_WIN; i++) beads[team]![i]!.visible = i < match.goals[team]!;
    },
    dispose() {
      unfit();
      unkeep();
      // Gli ambienti sono del gioco: si staccano, non si liberano.
      scene.environment = null;
      for (const squad of squads) squad.dispose();
      disposeTree(scene);
    },
  };
}
