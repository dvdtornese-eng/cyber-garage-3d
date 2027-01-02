// La posta pneumatica nell'armadio di rete: tubi di vetro con anelli d'ottone, capsule che corrono, scambi a
// leva, e a destra gli arrivi, ognuno con la sua forma e il suo colore.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createStage, painted, scatter } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import { COLUMNS, outputs, type Capsule, type Game, type Outcome } from './logic';

/** Il colore di ogni arrivo e la sua forma, in un quadrato da -1 a 1. */
const COLORS = ['#fa9f0b', '#8fdc14', '#ffd83d', '#f7f8f2'] as const;
const circle = Array.from({ length: 24 }, (_, i) => {
  const a = (i / 24) * Math.PI * 2;
  return [Math.cos(a), Math.sin(a)] as const;
});
const SHAPES: readonly (readonly (readonly [number, number])[])[] = [
  circle,
  [
    [-0.85, -0.85],
    [0.85, -0.85],
    [0.85, 0.85],
    [-0.85, 0.85],
  ],
  [
    [0, 1.05],
    [-1.1, -0.85],
    [1.1, -0.85],
  ],
  [
    [-0.34, -1.05],
    [0.34, -1.05],
    [0.34, -0.34],
    [1.05, -0.34],
    [1.05, 0.34],
    [0.34, 0.34],
    [0.34, 1.05],
    [-0.34, 1.05],
    [-0.34, 0.34],
    [-1.05, 0.34],
    [-1.05, -0.34],
    [-0.34, -0.34],
  ],
];

/** Dove stanno l'ingresso, le tre colonne di scambi e gli arrivi. */
const ENTRY = -2.34;
const AT = [-1.25, 0.02, 1.29] as const;
const END = 2.42;
const HALF = 2.66;
const GAPS = [0, 0, 0.78, 0.6, 0.49] as const;
const SAMPLES = 60;
const POOL = 14;

type Geo = THREE.BufferGeometry;
const join = (parts: Geo[]): Geo => {
  const merged = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)))!;
  parts.forEach((p) => p.dispose());
  return merged;
};
const block = (w: number, h: number, d: number, x: number, y: number, z: number): Geo =>
  new RoundedBoxGeometry(w, h, d, 1, Math.min(w, h, d) * 0.22).translate(x, y, z);
/** Un cilindro lungo x. */
const rod = (r: number, long: number, x: number, y: number, z: number): Geo =>
  new THREE.CylinderGeometry(r, r, long, 14).rotateZ(Math.PI / 2).translate(x, y, z);
/** Un disco o un perno che guarda verso chi gioca. */
const pin = (r: number, long: number, x: number, y: number, z: number): Geo =>
  new THREE.CylinderGeometry(r * 0.86, r, long, 16).rotateX(Math.PI / 2).translate(x, y, z);
/** Un anello intorno a un tubo. */
const hoop = (x: number, y: number, z: number, r = 0.083): Geo =>
  new THREE.TorusGeometry(r, 0.017, 5, 14).rotateY(Math.PI / 2).translate(x, y, z);

function paint(geometry: Geo, color: string): Geo {
  const tint = new THREE.Color(color);
  const count = geometry.getAttribute('position').count;
  const values = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) tint.toArray(values, i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(values, 3));
  return geometry;
}

const walnut = () =>
  painted(512, 128, (c) => {
    c.fillStyle = '#6a452d';
    c.fillRect(0, 0, 512, 128);
    for (let i = 0; i < 80; i++) {
      c.strokeStyle = i % 4 ? 'rgba(35,18,8,0.4)' : 'rgba(210,160,110,0.22)';
      c.lineWidth = 0.8 + scatter(i) * 2.4;
      const y = scatter(i + 3) * 128;
      c.beginPath();
      c.moveTo(0, y);
      c.bezierCurveTo(170, y + scatter(i + 5) * 12 - 6, 340, y - scatter(i + 7) * 12 + 6, 512, y);
      c.stroke();
    }
  });

/** La vernice del quadro: verde bosco, un poco mossa, con qualche graffio. */
const enamel = () =>
  painted(512, 256, (c) => {
    c.fillStyle = '#2b5341';
    c.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 900; i++) {
      c.fillStyle = scatter(i) > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.07)';
      c.fillRect(scatter(i + 31) * 512, scatter(i + 67) * 256, 2 + scatter(i + 5) * 4, 2);
    }
    for (let i = 0; i < 26; i++) {
      c.fillStyle = 'rgba(220,235,215,0.16)';
      c.fillRect(scatter(i + 13) * 512, scatter(i + 91) * 256, 6 + scatter(i) * 30, 1);
    }
    const glow = c.createRadialGradient(140, 20, 10, 190, 90, 380);
    glow.addColorStop(0, 'rgba(255,214,150,0.22)');
    glow.addColorStop(1, 'rgba(0,0,0,0.25)');
    c.fillStyle = glow;
    c.fillRect(0, 0, 512, 256);
  });

/** Il fondo dell'armadio: lamiera forata, in penombra. */
const sheet = () =>
  painted(1024, 576, (c) => {
    c.fillStyle = '#2c302f';
    c.fillRect(0, 0, 1024, 576);
    for (let y = 10; y < 576; y += 22)
      for (let x = 10 + ((y / 22) % 2 > 0.5 ? 11 : 0); x < 1024; x += 22) {
        c.fillStyle = '#5b625e';
        c.fillRect(x - 5, y - 2, 10, 7);
        c.fillStyle = '#0c0e0e';
        c.fillRect(x - 5, y - 4, 10, 6);
      }
    const shade = c.createRadialGradient(420, 220, 80, 512, 288, 620);
    shade.addColorStop(0, 'rgba(0,0,0,0.05)');
    shade.addColorStop(1, 'rgba(0,0,0,0.7)');
    c.fillStyle = shade;
    c.fillRect(0, 0, 1024, 576);
  });

const warning = () => {
  const texture = painted(128, 64, (c) => {
    c.fillStyle = '#ffd21f';
    c.fillRect(0, 0, 128, 64);
    c.fillStyle = '#17140c';
    for (let x = -64; x < 128; x += 32) {
      c.beginPath();
      c.moveTo(x, 64);
      c.lineTo(x + 16, 64);
      c.lineTo(x + 80, 0);
      c.lineTo(x + 64, 0);
      c.fill();
    }
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
};

/** La targhetta sulla capsula: la forma dell'arrivo; la striscia bianca dice che corre. */
const tag = (goal: number, urgent: boolean) =>
  painted(128, 128, (c) => {
    c.fillStyle = '#14181a';
    c.beginPath();
    c.arc(64, 64, 60, 0, Math.PI * 2);
    c.fill();
    c.lineWidth = 7;
    c.strokeStyle = urgent ? '#ffffff' : '#d9b56a';
    c.stroke();
    const size = urgent ? 30 : 37;
    const middle = urgent ? 52 : 64;
    c.fillStyle = COLORS[goal]!;
    c.beginPath();
    SHAPES[goal]!.forEach(([x, y], i) => {
      const px = 64 + x * size;
      const py = middle - y * size;
      if (i) c.lineTo(px, py);
      else c.moveTo(px, py);
    });
    c.fill();
    if (urgent) {
      c.fillStyle = '#ffffff';
      c.fillRect(16, 91, 96, 16);
    }
  });

/** Il corpo della capsula: ottone in mezzo, ghiere del colore dell'arrivo, gommini. */
function shell(goal: number, urgent: boolean): Geo {
  const parts: Geo[] = [paint(rod(0.056, 0.28, 0, 0, 0), '#c8a158')];
  for (const side of [-1, 1]) {
    parts.push(
      paint(rod(0.07, 0.07, side * 0.165, 0, 0), COLORS[goal]!),
      paint(new THREE.SphereGeometry(0.06, 10, 6).scale(0.55, 1, 1).translate(side * 0.2, 0, 0), '#23201c'),
    );
  }
  if (urgent) {
    const stripe = (long: number, thick: number, x: number, py: number, z: number) =>
      paint(new THREE.BoxGeometry(long, thick, thick).translate(x, py, z), '#ffffff');
    parts.push(
      stripe(0.44, 0.03, 0, 0.066, 0.02),
      stripe(0.44, 0.03, 0, -0.066, 0.02),
      stripe(0.14, 0.014, -0.29, 0.036, 0),
      stripe(0.1, 0.014, -0.27, -0.03, 0),
    );
  }
  return join(parts);
}

/** Quanto prima dello scambio si ferma chi aspetta: la leva non la deve coprire. */
const STOP = 0.24;

interface Track {
  /** Il percorso intero, a passi uguali: è quello che fa la capsula. */
  points: THREE.Vector3[];
  /** La frazione del percorso a cui si ferma chi aspetta. */
  stop: number;
  /** Il vetro da disegnare (senza l'imbocco dello scambio dopo, che è un tubo a sé). */
  glass: THREE.Curve<THREE.Vector3>;
}

export interface Region {
  left: number;
  top: number;
  width: number;
  height: number;
}

export function createTubes(
  context: Pick<ShellContext, 'environment' | 'quality' | 'canvas' | 'reducedMotion'>,
  game: Game,
) {
  const { rows } = game.rules;
  const gap = GAPS[rows]!;
  const half = ((rows - 1) * gap) / 2 + 0.3;
  const y = (row: number) => ((rows - 1) / 2 - row) * gap;
  const still = context.reducedMotion;

  const stage = createStage(context, true);
  const { scene, camera, keep, mesh, standard } = stage;
  camera.fov = 22;
  const back = keep(sheet());
  scene.background = new THREE.Color('#0d0f0f');
  scene.environmentIntensity = 0.45;
  const reflections = context.environment('studio');
  const metal = (color: string, roughness: number, extra: THREE.MeshStandardMaterialParameters = {}) =>
    keep(
      new THREE.MeshStandardMaterial({
        color,
        metalness: 0.9,
        roughness,
        envMap: reflections,
        envMapIntensity: 0.75,
        ...extra,
      }),
    );
  const brass = metal('#d9a94f', 0.3);
  const steel = metal('#b9bec3', 0.32);
  const iron = metal('#4a4e54', 0.5);
  const dark = standard('#131110', 0.7, 0.2);
  const wood = standard('#ffffff', 0.5);
  wood.map = keep(walnut());
  const green = standard('#ffffff', 0.42, 0.15);
  green.map = keep(enamel());
  const add = (parts: Geo[], material: THREE.Material) => mesh(join(parts), material, [0, 0, 0]);

  // L'armadio: lamiera forata, due montanti coi fori, le viti.
  const wall = standard('#ffffff', 0.6, 0.3);
  wall.map = back;
  mesh(new THREE.PlaneGeometry(9.6, 5.4), wall, [0, 0, -0.5]).castShadow = false;
  const posts: Geo[] = [];
  const holes: Geo[] = [];
  const screws: Geo[] = [];
  const rail = HALF + 0.2;
  for (const side of [-1, 1]) {
    posts.push(block(0.2, 5.4, 0.12, side * rail, 0, -0.38));
    for (let i = -13; i <= 13; i++)
      holes.push(new THREE.BoxGeometry(0.07, 0.07, 0.02).translate(side * rail, i * 0.19, -0.315));
  }

  // Il quadro: lamiera verde in una cornice di noce, viti d'ottone agli angoli.
  mesh(new RoundedBoxGeometry(HALF * 2, half * 2, 0.08, 2, 0.02), green, [0, 0, -0.24]);
  add(
    [
      block(HALF * 2 + 0.18, 0.09, 0.17, 0, half + 0.045, -0.2),
      block(HALF * 2 + 0.18, 0.09, 0.17, 0, -half - 0.045, -0.2),
      block(0.09, half * 2, 0.17, -HALF - 0.045, 0, -0.2),
      block(0.09, half * 2, 0.17, HALF + 0.045, 0, -0.2),
    ],
    wood,
  );
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      screws.push(
        pin(0.032, 0.04, sx * (HALF + 0.045), sy * (half + 0.045), -0.11),
        pin(0.026, 0.03, sx * (HALF - 0.09), sy * (half - 0.08), -0.19),
      );

  // I cavi dell'armadio, sopra e sotto il quadro: da una parte ordinati, dall'altra ancora da finire.
  const cables: Geo[] = [];
  const hues = ['#1c1e22', '#2f6a8a', '#7a8a24', '#a2342c', '#1c1e22', '#c9882a'];
  for (let i = 0; i < 12; i++) {
    const side = i < 6 ? 1 : -1;
    const k = i % 6;
    const base = side * (half + 0.18 + k * 0.035);
    const sag = side < 0 ? scatter(i) * 0.24 : 0.015;
    const curve = new THREE.CatmullRomCurve3(
      [-3.1, -1.6, -0.2, 1.2, 3.1].map(
        (x, n) => new THREE.Vector3(x, base + (n % 2 ? side * sag : 0), -0.36 - (k % 3) * 0.03),
      ),
    );
    cables.push(paint(new THREE.TubeGeometry(curve, 24, 0.019, 5), hues[(k + (i > 5 ? 2 : 0)) % 6]!));
  }
  const rubber = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }));
  mesh(join(cables), rubber, [0, 0, 0]);
  const ties: Geo[] = [];
  const lamps: Geo[] = [];
  const greens: Geo[] = [];
  for (const side of [-1, 1])
    for (const x of [-1.85, -0.6, 0.62, 1.86]) {
      ties.push(block(0.07, 0.28, 0.06, x, side * (half + 0.27), -0.37));
      lamps.push(pin(0.018, 0.02, x + 0.16, side * (half + 0.45), -0.48));
      greens.push(pin(0.018, 0.02, x + 0.24, side * (half + 0.45), -0.48));
    }
  add(ties, steel);
  add(lamps, keep(new THREE.MeshBasicMaterial({ color: '#ffab24', toneMapped: false })));
  add(greens, keep(new THREE.MeshBasicMaterial({ color: '#8fdc14', toneMapped: false })));

  // I tubi. tracks[colonna][da * righe + a]
  const vector = (x: number, py: number, z = 0) => new THREE.Vector3(x, py, z);
  const line = (a: THREE.Vector3, b: THREE.Vector3) => new THREE.LineCurve3(a, b);
  const tracks: Track[][] = Array.from({ length: COLUMNS + 1 }, () => []);
  const sample = (curves: THREE.Curve<THREE.Vector3>[]) => {
    const path = new THREE.CurvePath<THREE.Vector3>();
    path.curves = curves;
    return path;
  };
  for (let r = 0; r < rows; r++) {
    const curve = line(vector(ENTRY, y(r)), vector(AT[0] - 0.34, y(r)));
    const points = line(vector(ENTRY, y(r)), vector(AT[0], y(r))).getSpacedPoints(SAMPLES);
    tracks[0]![r * rows + r] = { points, glass: curve, stop: 1 - STOP / (AT[0] - ENTRY) };
  }
  for (let c = 1; c <= COLUMNS; c++)
    for (let from = 0; from < rows; from++)
      for (const to of outputs(rows, c - 1, from)) {
        const x0 = AT[c - 1]!;
        const x1 = c === COLUMNS ? END - 0.16 : AT[c]!;
        const a = x0 + 0.17;
        const b = x1 - (c === COLUMNS ? 0.12 : 0.34);
        // Chi scende passa davanti, chi sale passa dietro.
        const z = to > from ? 0.1 : to < from ? -0.09 : 0;
        const first = line(vector(x0, y(from)), vector(a, y(from)));
        const bend = new THREE.CubicBezierCurve3(
          vector(a, y(from)),
          vector(a + (b - a) * 0.55, y(from), z),
          vector(b - (b - a) * 0.55, y(to), z),
          vector(b, y(to)),
        );
        const last = line(vector(b, y(to)), vector(x1, y(to)));
        const whole = sample([first, bend, last]);
        tracks[c]![from * rows + to] = {
          points: whole.getSpacedPoints(SAMPLES),
          stop: 1 - STOP / whole.getLength(),
          glass: sample(c === COLUMNS ? [first, bend, last] : [first, bend]),
        };
      }

  const curves: THREE.Curve<THREE.Vector3>[] = tracks.flatMap((column) =>
    column.filter(Boolean).map((track) => track.glass),
  );
  const collars: Geo[] = [];
  const clips: Geo[] = [];
  const mouths: Geo[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < COLUMNS; c++) {
      const x = AT[c]!;
      // L'imbocco dello scambio: un tubo a sé, che può essere quello rotto.
      curves.push(line(vector(x - 0.34, y(r)), vector(x, y(r))));
      collars.push(hoop(x - 0.34, y(r), 0), hoop(x - 0.135, y(r), 0));
      clips.push(block(0.05, 0.05, 0.16, x - 0.3, y(r), -0.14));
    }
    collars.push(hoop(ENTRY + 0.2, y(r), 0), hoop(END - 0.25, y(r), 0));
    clips.push(block(0.05, 0.05, 0.16, -1.9, y(r), -0.14), hoop(-1.9, y(r), 0, 0.078));
    // La bocca da cui arrivano le capsule.
    mouths.push(
      new THREE.LatheGeometry(
        [
          [0.078, 0],
          [0.09, 0.08],
          [0.135, 0.17],
          [0.115, 0.17],
          [0.07, 0.04],
        ].map(([px, py]) => new THREE.Vector2(px, py)),
        24,
      )
        .rotateZ(Math.PI / 2)
        .translate(ENTRY + 0.08, y(r), 0),
      block(0.08, 0.28, 0.2, ENTRY - 0.1, y(r), -0.08),
    );
  }
  add([...collars, ...mouths], brass);
  add(clips, steel);
  add(posts, iron);
  add(holes, dark);
  add(screws, brass);

  const glass = keep(
    new THREE.MeshStandardMaterial({
      color: '#a9dcec',
      metalness: 0.3,
      roughness: 0.04,
      envMap: reflections,
      envMapIntensity: 1.5,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    }),
  );
  const shine = keep(
    new THREE.MeshBasicMaterial({
      color: '#d8f4ff',
      transparent: true,
      opacity: 0.3,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  const tube = (curve: THREE.Curve<THREE.Vector3>, r: number, sides: number) =>
    new THREE.TubeGeometry(curve, curve instanceof THREE.LineCurve3 ? 1 : 16, r, sides);
  add(
    curves.map((curve) => tube(curve, 0.075, 8)),
    glass,
  ).castShadow = false;
  // Il filo di luce che corre su ogni tubo: senza, il vetro non si legge.
  const glint = add(
    // Il secondo riflesso solo sui tratti dritti: dove i tubi si incrociano abbaglierebbe.
    curves.flatMap((curve) => [
      tube(curve, 0.008, 4).translate(0, 0.05, 0.056),
      ...(curve instanceof THREE.LineCurve3 ? [tube(curve, 0.004, 4).translate(0, -0.058, 0.048)] : []),
    ]),
    shine,
  );
  glint.castShadow = false;

  // Il nastro giallo sui tubi rotti, con un lembo che penzola.
  const tape: Geo[] = [];
  for (let c = 0; c < COLUMNS; c++)
    for (let r = 0; r < rows; r++)
      if (game.broken[c]![r]) {
        const x = AT[c]! - 0.23;
        tape.push(
          rod(0.096, 0.19, x, y(r), 0),
          hoop(x - 0.1, y(r), 0, 0.09),
          new THREE.BoxGeometry(0.07, 0.17, 0.008).rotateZ(0.35).translate(x - 0.02, y(r) - 0.13, 0.08),
        );
      }
  if (tape.length) {
    const striped = standard('#ffffff', 0.5);
    striped.map = keep(warning());
    striped.emissive.set('#3a2c00');
    add(tape, striped);
  }

  // Gli scambi: scatola d'ottone, lancetta d'acciaio col pomello, che punta dove manda.
  const total = COLUMNS * rows;
  const many = (geometry: Geo, material: THREE.Material, count: number) => {
    const node = new THREE.InstancedMesh(keep(geometry), material, count);
    node.castShadow = node.receiveShadow = true;
    node.frustumCulled = false;
    scene.add(node);
    return node;
  };
  const box = many(
    join([pin(0.125, 0.06, 0, 0, 0.09), pin(0.1, 0.05, 0, 0, 0.13), block(0.16, 0.3, 0.1, 0, 0, -0.14)]),
    brass,
    total,
  );
  const arm = many(
    join([block(0.25, 0.046, 0.032, 0.105, 0, 0.18), pin(0.044, 0.05, 0, 0, 0.185)]),
    steel,
    total,
  );
  const knobs = many(
    new THREE.SphereGeometry(0.047, 12, 8).translate(0.235, 0, 0.19),
    standard('#e8890c', 0.3),
    total,
  );
  const chevron = new THREE.Shape()
    .moveTo(-0.045, 0.062)
    .lineTo(0.035, 0)
    .lineTo(-0.045, -0.062)
    .lineTo(-0.012, 0)
    .closePath();
  const arrows = many(
    new THREE.ShapeGeometry(chevron),
    keep(new THREE.MeshBasicMaterial({ color: '#a6f21a', toneMapped: false })),
    total * 2,
  );
  arrows.castShadow = false;

  const dummy = new THREE.Object3D();
  const angle = new Float32Array(total);
  const aim = new Float32Array(total);
  function place(node: THREE.InstancedMesh, at: number, x: number, py: number, z: number, turn: number) {
    dummy.position.set(x, py, z);
    dummy.rotation.z = turn;
    dummy.updateMatrix();
    node.setMatrixAt(at, dummy.matrix);
  }
  const none = new THREE.Matrix4().makeScale(0, 0, 0);
  const dim = new THREE.Color('#8c8172');
  function levers(): void {
    for (let c = 0; c < COLUMNS; c++)
      for (let r = 0; r < rows; r++) {
        const i = c * rows + r;
        if (game.broken[c]![r]) {
          arm.setMatrixAt(i, none);
          knobs.setMatrixAt(i, none);
          continue;
        }
        place(arm, i, AT[c]!, y(r), 0, angle[i]!);
        place(knobs, i, AT[c]!, y(r), 0, angle[i]!);
      }
    arm.instanceMatrix.needsUpdate = knobs.instanceMatrix.needsUpdate = true;
  }
  /** Dove punta ogni lancetta, e le frecce lime lungo il tubo scelto. */
  function route(snap: boolean): void {
    for (let c = 0; c < COLUMNS; c++)
      for (let r = 0; r < rows; r++) {
        const i = c * rows + r;
        const to = outputs(rows, c, r)[game.switches[c]![r]!]!;
        aim[i] = Math.sign(r - to) * 0.75;
        if (snap) angle[i] = aim[i];
        const { points } = tracks[c + 1]![r * rows + to]!;
        let at = 0;
        [0.31, 0.43].forEach((far, n) => {
          while (at < SAMPLES - 1 && Math.hypot(points[at]!.x - AT[c]!, points[at]!.y - y(r)) < far) at++;
          const p = points[at]!;
          const q = points[at + 1]!;
          if (game.broken[c]![r]) arrows.setMatrixAt(i * 2 + n, none);
          else place(arrows, i * 2 + n, p.x, p.y, p.z + 0.09, Math.atan2(q.y - p.y, q.x - p.x));
        });
      }
    arrows.instanceMatrix.needsUpdate = true;
    levers();
  }
  for (let c = 0; c < COLUMNS; c++)
    for (let r = 0; r < rows; r++) {
      const i = c * rows + r;
      place(box, i, AT[c]!, y(r), 0, 0);
      box.setColorAt(i, game.broken[c]![r] ? dim : new THREE.Color('#ffffff'));
    }

  // Gli arrivi: cassette di noce con la targa, la forma in smalto e la sua spia.
  const tall = Math.min(0.5, gap - 0.07);
  const crates: Geo[] = [];
  const rims: Geo[] = [];
  const plates: Geo[] = [];
  const emblems = Array.from({ length: rows }, (_, goal) => {
    const py = y(goal);
    crates.push(block(0.48, tall, 0.22, END + 0.02, py, -0.07));
    rims.push(block(0.42, tall - 0.05, 0.03, END + 0.02, py, 0.045), rod(0.095, 0.12, END - 0.24, py, 0));
    plates.push(block(0.38, tall - 0.09, 0.02, END + 0.02, py, 0.065));
    const size = Math.min(0.14, tall * 0.34);
    const shape = new THREE.Shape(SHAPES[goal]!.map(([x, v]) => new THREE.Vector2(x * size, v * size)));
    const paintwork = standard(COLORS[goal]!, 0.28, 0.1);
    paintwork.emissive.set(COLORS[goal]!);
    paintwork.emissiveIntensity = 0.3;
    const node = mesh(
      new THREE.ExtrudeGeometry(shape, {
        depth: 0.035,
        bevelSize: 0.012,
        bevelThickness: 0.012,
        bevelSegments: 2,
      }),
      paintwork,
      [END + 0.02, py, 0.085],
    ) as THREE.Mesh<Geo, THREE.MeshStandardMaterial>;
    return { node, flash: 0 };
  });
  add(crates, wood);
  add(rims, brass);
  add(plates, dark);

  // Le capsule: un gruppo di corpi pronti, ciascuno con la sua targhetta che guarda sempre avanti.
  const bodies = [0, 1].map((urgent) => COLORS.map((_, goal) => keep(shell(goal, urgent > 0))));
  const tags = [0, 1].map((urgent) =>
    COLORS.map((_, goal) =>
      keep(
        new THREE.MeshBasicMaterial({
          map: keep(tag(goal, urgent > 0)),
          transparent: true,
          depthTest: false,
          toneMapped: false,
        }),
      ),
    ),
  );
  const skin = keep(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.34,
      metalness: 0.45,
      envMap: reflections,
    }),
  );
  const face = keep(new THREE.PlaneGeometry(0.23, 0.23));
  const capsuleAt = () => {
    const body = new THREE.Mesh<Geo, THREE.Material>(bodies[0]![0], skin);
    const label = new THREE.Mesh<Geo, THREE.Material>(face, tags[0]![0]);
    body.castShadow = true;
    label.renderOrder = 10;
    body.visible = label.visible = false;
    scene.add(body, label);
    return { body, label };
  };
  type Body = ReturnType<typeof capsuleAt>;
  const pool = Array.from({ length: POOL }, capsuleAt);
  /** Le capsule perse tornano indietro con un soffio. */
  const ghosts = Array.from({ length: 5 }, () => ({
    ...capsuleAt(),
    track: tracks[0]![0]!,
    at: 0,
    left: 0,
  }));
  const puffMap = keep(
    painted(64, 64, (c) => {
      const g = c.createRadialGradient(32, 32, 2, 32, 32, 30);
      g.addColorStop(0, 'rgba(255,255,255,0.9)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 64);
    }),
  );
  const puffs = ghosts.map(() => {
    const puff = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: puffMap, depthTest: false })));
    puff.visible = false;
    puff.renderOrder = 11;
    scene.add(puff);
    return puff;
  });
  let nextGhost = 0;

  const trackOf = (capsule: Capsule) => tracks[capsule.column]![capsule.from * rows + capsule.row]!;
  /** Dove si disegna: «Più lento», chi deve aspettare si ferma appena prima della leva. */
  const shownAt = (capsule: Capsule) =>
    game.calm && !capsule.released && capsule.column < COLUMNS
      ? Math.min(capsule.at, trackOf(capsule).stop)
      : capsule.at;
  /** Il punto del percorso a `at` (0..1), scritto in `into`; torna la direzione. */
  function along({ points }: Track, at: number, into: THREE.Vector3): number {
    const where = Math.max(0, Math.min(1, at)) * SAMPLES;
    const i = Math.min(SAMPLES - 1, Math.floor(where));
    const a = points[i]!;
    const b = points[i + 1]!;
    into.lerpVectors(a, b, where - i);
    return Math.atan2(b.y - a.y, b.x - a.x);
  }
  function put(body: Body, track: Track, at: number, goal: number, urgent: boolean, size: number): void {
    const turn = along(track, at, body.body.position);
    body.body.geometry = bodies[urgent ? 1 : 0]![goal]!;
    body.body.rotation.z = turn;
    body.body.scale.setScalar(size);
    body.label.material = tags[urgent ? 1 : 0]![goal]!;
    body.label.position.copy(body.body.position).z += 0.2;
    body.label.scale.setScalar(size);
    body.body.visible = body.label.visible = true;
  }

  // L'inquadratura: tutto il quadro dentro il riquadro libero, guardato appena dall'alto.
  const direction = new THREE.Vector3(0, Math.sin(0.13), Math.cos(0.13));
  const corners = [-HALF - 0.1, HALF + 0.1].flatMap((x) =>
    [-half - 0.08, half + 0.08].map((py) => new THREE.Vector3(x, py, 0)),
  );
  const projected = new THREE.Vector3();
  let distance = 9;

  function aimCamera(): void {
    camera.position.copy(direction).multiplyScalar(distance);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
  }

  /** Dove finisce sullo schermo, in pixel della finestra, un punto della scena. */
  function onScreen(point: THREE.Vector3, all: DOMRect): readonly [number, number] {
    projected.copy(point).project(camera);
    return [all.left + ((projected.x + 1) / 2) * all.width, all.top + ((1 - projected.y) / 2) * all.height];
  }

  function frame(region: Region): void {
    const all = context.canvas.getBoundingClientRect();
    if (!all.width || !region.width || !region.height) return;
    camera.aspect = region.width / region.height;
    camera.setViewOffset(
      region.width,
      region.height,
      all.left - region.left,
      all.top - region.top,
      all.width,
      all.height,
    );
    for (let turn = 0; turn < 5; turn++) {
      aimCamera();
      let worst = 0;
      for (const corner of corners) {
        const [px, py] = onScreen(corner, all);
        worst = Math.max(
          worst,
          Math.abs(px - region.left - region.width / 2) / (region.width / 2),
          Math.abs(py - region.top - region.height / 2) / (region.height / 2),
        );
      }
      distance *= worst;
    }
    aimCamera();
  }

  route(true);

  const spot = new THREE.Vector3();
  return {
    scene,
    camera,
    frame,
    route,
    /** Dove stanno sullo schermo uno scambio, e quanto è alta una riga. */
    switchAt(column: number, row: number): { x: number; y: number; row: number; column: number } {
      const all = context.canvas.getBoundingClientRect();
      const [x, py] = onScreen(spot.set(AT[column]!, y(row), 0.12), all);
      const [, below] = onScreen(spot.set(AT[column]!, y(row) - gap, 0.12), all);
      const [beside] = onScreen(spot.set(AT[column]! + 1, y(row), 0.12), all);
      return { x, y: py, row: below - py, column: beside - x };
    },
    /** Il punto in cui si vede una capsula. */
    capsuleAt(capsule: Capsule): THREE.Vector3 {
      along(trackOf(capsule), shownAt(capsule), spot);
      return spot;
    },
    /** Una capsula è arrivata o si è persa. */
    outcome(outcome: Outcome, capsule: Capsule): void {
      if (outcome === 'held') return;
      if (outcome === 'delivered') {
        emblems[capsule.goal]!.flash = 0.6;
        return;
      }
      const ghost = ghosts[nextGhost]!;
      const puff = puffs[nextGhost]!;
      nextGhost = (nextGhost + 1) % ghosts.length;
      // Al tubo rotto si ferma prima del nastro.
      ghost.track = trackOf(capsule);
      ghost.at = outcome === 'broken' ? 0.72 : 1;
      ghost.left = 0.7;
      put(ghost, ghost.track, ghost.at, capsule.goal, capsule.urgent, 1);
      puff.position.copy(ghost.body.position).z += 0.25;
      puff.visible = !still;
    },
    update(delta: number): void {
      const ease = still ? 1 : 1 - Math.exp(-11 * delta);
      let turning = false;
      for (let i = 0; i < total; i++) {
        const left = aim[i]! - angle[i]!;
        if (!left) continue;
        angle[i] = Math.abs(left) < 0.005 ? aim[i]! : angle[i]! + left * ease;
        turning = true;
      }
      if (turning) levers();
      for (let i = 0; i < POOL; i++) {
        const capsule = game.capsules[i];
        const slot = pool[i]!;
        if (!capsule) slot.body.visible = slot.label.visible = false;
        else put(slot, trackOf(capsule), shownAt(capsule), capsule.goal, capsule.urgent, 1);
      }
      for (let i = 0; i < ghosts.length; i++) {
        const ghost = ghosts[i]!;
        const puff = puffs[i]!;
        if (ghost.left <= 0) continue;
        ghost.left -= delta;
        if (ghost.left <= 0) {
          ghost.body.visible = ghost.label.visible = puff.visible = false;
          continue;
        }
        if (!still) ghost.at -= delta * 0.9;
        const size = Math.min(1, ghost.left * 2.5);
        const turn = along(ghost.track, ghost.at, ghost.body.position);
        ghost.body.rotation.z = turn;
        ghost.body.scale.setScalar(size);
        ghost.label.position.copy(ghost.body.position).z += 0.2;
        ghost.label.scale.setScalar(size);
        puff.scale.setScalar(0.25 + (0.7 - ghost.left) * 1.1);
        puff.material.opacity = ghost.left;
      }
      for (const emblem of emblems) {
        emblem.flash = Math.max(0, emblem.flash - delta);
        const lit = emblem.flash / 0.6;
        emblem.node.material.emissiveIntensity = 0.3 + lit * 1.2;
        emblem.node.scale.setScalar(still ? 1 : 1 + Math.sin(lit * Math.PI) * 0.22);
      }
    },
    dispose(): void {
      for (const node of [box, arm, knobs, arrows]) node.dispose();
      stage.dispose();
    },
  };
}
