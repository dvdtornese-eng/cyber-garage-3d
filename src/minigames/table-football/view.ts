// Il tavolo da vicino: stessi colori del calcio balilla dell'area pausa, costruito in codice sulle misure delle
// regole, così ciò che si vede è ciò che la palla tocca. Si guarda dal lato del giocatore, dall'alto.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { disposeTree } from '../../rendering/dispose';
import type { ShellContext } from '../shell/types';
import { BALL_RADIUS, FIELD, GOALS_TO_WIN, GOAL_HALF, KICK_TIME, RODS, type Match } from './logic';

const COLOR = {
  field: '#2f7a4b',
  line: '#e9e2d2',
  wood: '#9c6b45',
  dark: '#5e4030',
  black: '#15181e',
  chrome: '#c7cdd8',
  /** Il giocatore è petrolio, l'avversario mattone. */
  team: ['#1f9c9c', '#c2412d'],
  skin: '#b97f5c',
  hair: '#2a1c14',
  legs: '#2a2f38',
  ball: '#f2efe6',
} as const;

const ROD_HEIGHT = 0.082;
const WALL = { thick: 0.05, height: 0.1 } as const;

/** Venature disegnate una volta: il legno non deve sembrare plastica. */
function grain(base: string): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const paint = canvas.getContext('2d');
  if (!paint) return null;
  paint.fillStyle = base;
  paint.fillRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < 90; i++) {
    const y = (i * 53) % canvas.height;
    paint.strokeStyle = i % 2 ? 'rgba(60,30,10,0.22)' : 'rgba(255,220,180,0.13)';
    paint.lineWidth = 1 + (i % 3);
    paint.beginPath();
    paint.moveTo(0, y);
    for (let x = 64; x <= canvas.width; x += 64)
      paint.lineTo(x, y + Math.sin((x + i * 37) / 90) * (2 + (i % 4)));
    paint.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const standard = (color: string, roughness: number, metalness = 0, map: THREE.Texture | null = null) =>
  new THREE.MeshStandardMaterial({ color: map ? '#ffffff' : color, roughness, metalness, map });

/** Una parte dell'omino, con il suo colore nei vertici: così l'intera fila è un solo disegno. */
function tinted(geometry: THREE.BufferGeometry, color: string, y: number, z: number): THREE.BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  if (flat !== geometry) geometry.dispose();
  const { r, g, b } = new THREE.Color(color);
  const count = flat.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3);
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return flat.translate(0, y, z);
}

/** Gli omini di una stecca (piede, gambe, maglia con le spalle, testa e capelli) e la manopola. Origine sull'asta. */
function players(shirt: string, men: readonly number[], handle: THREE.BufferGeometry): THREE.BufferGeometry {
  const parts = men.flatMap((z) => [
    tinted(new RoundedBoxGeometry(0.026, 0.018, 0.036, 2, 0.006), COLOR.black, -0.064, z),
    tinted(new RoundedBoxGeometry(0.018, 0.032, 0.028, 2, 0.006), COLOR.legs, -0.042, z),
    tinted(new RoundedBoxGeometry(0.024, 0.038, 0.032, 3, 0.009), shirt, -0.008, z),
    tinted(new RoundedBoxGeometry(0.022, 0.014, 0.05, 2, 0.006), shirt, 0.008, z),
    tinted(new THREE.SphereGeometry(0.0115, 16, 12), COLOR.skin, 0.029, z),
    tinted(new THREE.SphereGeometry(0.0125, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), COLOR.hair, 0.0315, z),
  ]);
  parts.push(handle);
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return merged;
}

export interface Table {
  view: { scene: THREE.Scene; camera: THREE.PerspectiveCamera; contact: number };
  /** Porta il disegno allo stato della partita. */
  sync(match: Match, delta: number): void;
  dispose(): void;
}

export function createTable({ quality, environment, canvas, reducedMotion }: ShellContext): Table {
  const scene = new THREE.Scene();
  const detail = quality.level !== 'low';
  if (detail) {
    scene.environment = environment('studio');
    scene.environmentIntensity = 0.55;
    // La stanza resta attorno, sfocata.
    scene.background = environment('workshop');
    scene.backgroundBlurriness = 0.35;
    scene.backgroundIntensity = 0.4;
  } else scene.background = new THREE.Color('#2b221a');

  const sun = new THREE.DirectionalLight('#ffe2bd', 1.9);
  sun.position.set(-0.7, 1.8, 0.9);
  sun.castShadow = quality.shadowMapSize > 0;
  sun.shadow.mapSize.setScalar(quality.shadowMapSize || 1);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.004;
  Object.assign(sun.shadow.camera, { left: -0.9, right: 0.9, top: 0.7, bottom: -0.7, near: 0.8, far: 3.5 });
  const fill = new THREE.HemisphereLight('#fff1dd', '#40302a', detail ? 0.35 : 2);
  scene.add(sun, fill);

  const woodMap = grain(COLOR.wood);
  const darkMap = grain(COLOR.dark);
  const wood = standard(COLOR.wood, 0.5, 0, woodMap);
  const dark = standard(COLOR.dark, 0.65, 0, darkMap);
  const chrome = standard(COLOR.chrome, 0.22, 1);
  const black = standard(COLOR.black, 0.55);
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 });
  const line = standard(COLOR.line, 0.8);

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

  // Il campo, con le righe.
  const { length, width } = FIELD;
  add(new THREE.BoxGeometry(length, 0.02, width), standard(COLOR.field, 0.92), 0, -0.01, 0);
  const marks = [
    new THREE.BoxGeometry(0.008, 0.001, width),
    new THREE.RingGeometry(0.082, 0.09, 48).rotateX(-Math.PI / 2),
    ...[-1, 1].flatMap((end) => [
      new THREE.BoxGeometry(0.006, 0.001, 0.3).translate(end * (length / 2 - 0.09), 0, 0),
      new THREE.BoxGeometry(0.09, 0.001, 0.006).translate(end * (length / 2 - 0.045), 0, -0.15),
      new THREE.BoxGeometry(0.09, 0.001, 0.006).translate(end * (length / 2 - 0.045), 0, 0.15),
    ]),
  ];
  const plain = marks.map((mark) => (mark.index ? mark.toNonIndexed() : mark));
  add(mergeGeometries(plain), line, 0, 0.001, 0);
  for (const mark of [...marks, ...plain]) mark.dispose();

  // Le parti ferme dello stesso materiale fanno un disegno solo.
  const fused = (material: THREE.Material, pieces: THREE.BufferGeometry[]) => {
    const flat = pieces.map((piece) => (piece.index ? piece.toNonIndexed() : piece));
    add(mergeGeometries(flat), material, 0, 0, 0);
    for (const piece of [...pieces, ...flat]) piece.dispose();
  };
  const timber: THREE.BufferGeometry[] = [];
  const iron: THREE.BufferGeometry[] = [];

  // Sponde, testate con la porta, mobile e gambe.
  const half = { x: length / 2 + WALL.thick / 2, z: width / 2 + WALL.thick / 2 };
  for (const side of [-1, 1])
    timber.push(
      new RoundedBoxGeometry(length + 2 * WALL.thick, WALL.height, WALL.thick, 3, 0.012).translate(
        0,
        WALL.height / 2 - 0.02,
        side * half.z,
      ),
    );
  const post = width / 2 - GOAL_HALF;
  for (const end of [-1, 1]) {
    for (const side of [-1, 1])
      timber.push(
        new RoundedBoxGeometry(WALL.thick, WALL.height, post, 3, 0.012).translate(
          end * half.x,
          WALL.height / 2 - 0.02,
          side * (GOAL_HALF + post / 2),
        ),
      );
    // La bocca della porta e la traversa.
    iron.push(new THREE.BoxGeometry(WALL.thick, 0.05, GOAL_HALF * 2).translate(end * half.x, -0.045, 0));
    timber.push(
      new RoundedBoxGeometry(0.02, 0.018, GOAL_HALF * 2, 2, 0.006).translate(end * half.x, 0.07, 0),
    );
  }
  add(
    new RoundedBoxGeometry(length + 2 * WALL.thick, 0.13, width + 2 * WALL.thick, 3, 0.02),
    dark,
    0,
    -0.095,
    0,
  );
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      iron.push(new THREE.CylinderGeometry(0.032, 0.026, 0.6, 14).translate(x * 0.56, -0.46, z * 0.32));
  fused(wood, timber);
  fused(black, iron);
  add(
    new THREE.CircleGeometry(2.4, 48).rotateX(-Math.PI / 2),
    standard('#6b4a33', 0.9, 0, darkMap),
    0,
    -0.76,
    0,
  );

  // Le stecche: asta con manopola dal lato di chi la usa, e la fila degli omini.
  const rods = RODS.map((rod) => {
    const group = new THREE.Group();
    group.position.set(rod.x, ROD_HEIGHT, 0);
    const end = rod.side === 0 ? 1 : -1;
    const reach = width + 0.34;
    add(new THREE.CylinderGeometry(0.0065, 0.0065, reach, 12).rotateX(Math.PI / 2), chrome, 0, 0, 0, group);
    const handle = tinted(
      new THREE.CylinderGeometry(0.016, 0.018, 0.1, 16).rotateX((Math.PI / 2) * end),
      COLOR.black,
      0,
      end * (reach / 2 + 0.03),
    );
    const row = add(players(COLOR.team[rod.side], rod.men, handle), paint, 0, 0, 0, group);
    row.castShadow = true;
    scene.add(group);
    return group;
  });

  const ball = add(new THREE.SphereGeometry(BALL_RADIUS, 24, 16), standard(COLOR.ball, 0.35), 0, 0, 0);
  ball.castShadow = true;

  // Il segnapunti: una pallina di legno colorato per gol, sopra la testata di chi li ha fatti.
  const beads = ([0, 1] as const).map((team) => {
    const x = (team === 0 ? -1 : 1) * half.x;
    add(new THREE.CylinderGeometry(0.004, 0.004, 0.26, 8).rotateX(Math.PI / 2), chrome, x, 0.11, -0.22);
    const material = standard(COLOR.team[team], 0.4);
    return Array.from({ length: GOALS_TO_WIN }, (_, i) =>
      add(new THREE.SphereGeometry(0.017, 16, 12), material, x, 0.11, -0.33 + i * 0.037),
    );
  });

  // Dall'alto e un po' dal proprio lato: lontano quanto basta perché il tavolo stia nel riquadro.
  const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.05, 20);
  const look = new THREE.Vector3(0, 0, 0.03);
  const from = new THREE.Vector3(0, 1, 0.62).normalize();
  let aspect = 0;
  function frame(): void {
    const ratio = canvas.clientHeight ? canvas.clientWidth / canvas.clientHeight : camera.aspect;
    if (ratio === aspect) return;
    aspect = camera.aspect = ratio;
    const tangent = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const distance = Math.max(0.86 / (tangent * ratio), 0.66 / tangent);
    camera.position.copy(from).multiplyScalar(distance).add(look);
    camera.lookAt(look);
    camera.updateProjectionMatrix();
  }
  frame();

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
      ball.position.set(match.x, BALL_RADIUS, match.z);
      if (!reducedMotion) ball.rotation.z -= (match.vx * delta) / BALL_RADIUS;
      for (let team = 0; team < 2; team++)
        for (let i = 0; i < GOALS_TO_WIN; i++) beads[team]![i]!.visible = i < match.goals[team]!;
    },
    dispose() {
      // Gli ambienti sono del gioco: si staccano, non si liberano.
      scene.environment = null;
      scene.background = null;
      disposeTree(scene);
    },
  };
}
