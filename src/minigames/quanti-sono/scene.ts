// Il nastro trasportatore dell'Officina: le casse passano sotto la lampada, la serranda si apre e si richiude.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mergeStill } from '../shell/merge';
import { createStage, painted, scatter } from '../shell/stage';
import type { ShellContext } from '../shell/types';
import { CELLS, INSIDE, rowPlace, type Crate, type Kind, type Level } from './logic';

const MARGIN = 8;
const FOV = 24;
/** Quanto la camera guarda dall'alto. */
const PITCH = 0.98;
const MOST = 124;
const WALL = 0.05;
const DEPTH = 0.2;
const BELT = -0.2;
/** Il metro a nastro: larghezza della finestra, metri per numero, e dove sta la console. */
/** `spare`: nastro vuoto prima dello zero e dopo l'ultimo numero, così ai bordi non c'è niente da stirare. */
const TAPE = { wide: 0.98, unit: 0.036, high: 0.19, spare: 3 };
const DESK = { y: 0.02, z: 0.86, tilt: 0.62, wide: 1.84, tall: 0.42 };
const READ = { x: -0.68 };
const PUSH = { x: 0.7, r: 0.115 };

type Mark = 'good' | 'near' | 'far';
const GLOW: Record<Mark, string> = { good: '#b8ff3a', near: '#ffae2b', far: '#ff4a36' };

const rust = () =>
  painted(512, 512, (c) => {
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 900; i++) {
      c.fillStyle = i % 3 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.35)';
      const long = 4 + scatter(i) * 40;
      c.fillRect(scatter(i + 50) * 512, scatter(i + 900) * 512, long, 1.2);
    }
    for (let i = 0; i < 46; i++) {
      c.fillStyle = `rgba(70,38,16,${0.12 + scatter(i + 5) * 0.25})`;
      c.beginPath();
      c.ellipse(
        scatter(i) * 512,
        scatter(i + 77) * 512,
        2 + scatter(i + 9) * 9,
        1 + scatter(i + 3) * 4,
        i,
        0,
        7,
      );
      c.fill();
    }
  });

/** La serranda: doghe di lamiera, con le strisce di attenzione in fondo. */
const slats = () =>
  painted(512, 512, (c) => {
    for (let i = 0; i < 12; i++) {
      const y = (i * 512) / 12;
      const shade = c.createLinearGradient(0, y, 0, y + 43);
      shade.addColorStop(0, '#5d686d');
      shade.addColorStop(0.3, '#aeb8bb');
      shade.addColorStop(0.75, '#7f8b90');
      shade.addColorStop(1, '#353c40');
      c.fillStyle = shade;
      c.fillRect(0, y, 512, 43);
    }
    c.save();
    c.beginPath();
    c.rect(0, 470, 512, 42);
    c.clip();
    c.fillStyle = '#f0b323';
    c.fillRect(0, 470, 512, 42);
    c.fillStyle = '#1a1816';
    for (let x = -60; x < 560; x += 62) {
      c.beginPath();
      c.moveTo(x, 512);
      c.lineTo(x + 31, 512);
      c.lineTo(x + 73, 470);
      c.lineTo(x + 42, 470);
      c.fill();
    }
    c.restore();
  });

/** Il pavimento dell'Officina visto dall'alto, appena fuori fuoco. */
const ground = () =>
  painted(1024, 512, (c) => {
    c.fillStyle = '#4a4742';
    c.fillRect(0, 0, 1024, 512);
    c.filter = 'blur(3px)';
    for (let i = 0; i < 260; i++) {
      c.fillStyle = i % 2 ? 'rgba(255,240,215,0.05)' : 'rgba(0,0,0,0.09)';
      const r = 8 + scatter(i) * 50;
      c.beginPath();
      c.ellipse(scatter(i + 40) * 1024, scatter(i + 400) * 512, r, r * 0.6, i, 0, 7);
      c.fill();
    }
    c.fillStyle = '#26241f';
    for (const x of [205, 512, 819]) c.fillRect(x, 0, 3, 512);
    c.fillRect(0, 250, 1024, 3);
    c.fillStyle = '#c98f1f';
    c.fillRect(0, 86, 1024, 15);
    c.fillRect(0, 420, 1024, 15);
    c.filter = 'none';
  });

/** Il metro: un numero ogni cinque tacche, rosso ogni dieci. */
const tape = (top: number) => {
  const step = (TAPE.unit / TAPE.high) * 160;
  const wide = Math.round((top + 1 + TAPE.spare * 2) * step);
  return painted(wide, 160, (c) => {
    c.fillStyle = '#f6c52c';
    c.fillRect(0, 0, wide, 160);
    c.fillStyle = 'rgba(0,0,0,0.12)';
    c.fillRect(0, 148, wide, 12);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let n = 0; n <= top; n++) {
      const x = (n + TAPE.spare + 0.5) * step;
      c.fillStyle = '#171411';
      c.fillRect(x - 1.5, 0, n % 5 ? 2 : 4, n % 10 === 0 ? 60 : n % 5 === 0 ? 48 : 28);
      if (n % 5) continue;
      c.fillStyle = n % 10 ? '#171411' : '#b3200f';
      c.font = "800 78px 'CG Archivo Narrow', sans-serif";
      c.fillText(String(n), x, 104);
    }
  });
};

/** Una forma con il suo colore scritto nei vertici: bulloni e pile hanno più colori e un disegno solo. */
function tinted(parts: [THREE.BufferGeometry, string][]): THREE.BufferGeometry {
  const ready = parts.map(([source, color]) => {
    const part = source.index ? source.toNonIndexed() : source;
    const tint = new THREE.Color(color);
    const many = part.getAttribute('position').count;
    const colors = new Float32Array(many * 3);
    for (let i = 0; i < many; i++) tint.toArray(colors, i * 3);
    part.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    part.deleteAttribute('uv');
    if (part !== source) source.dispose();
    return part;
  });
  const merged = mergeGeometries(ready)!;
  for (const part of ready) part.dispose();
  return merged;
}

/** Un anello a sei o più lati, sdraiato, con il foro tondo. */
function ring(corners: readonly [number, number][], hole: number, thick: number, bevel: number) {
  const outline = new THREE.Shape();
  corners.forEach(([x, y], i) => (i ? outline.lineTo(x, y) : outline.moveTo(x, y)));
  outline.closePath();
  const inner = new THREE.Path();
  inner.absarc(0, 0, hole, 0, Math.PI * 2, true);
  outline.holes.push(inner);
  const made = new THREE.ExtrudeGeometry(outline, {
    depth: thick,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 1,
    curveSegments: 12,
  });
  return made.rotateX(-Math.PI / 2);
}

const lying = (r: number, r2: number, long: number, sides: number, at: number, y: number) =>
  new THREE.CylinderGeometry(r, r2, long, sides).rotateZ(Math.PI / 2).translate(at, y, 0);

const SHAPES: Record<Kind, () => THREE.BufferGeometry> = {
  bolt: () =>
    tinted([
      [lying(0.043, 0.043, 0.032, 6, -0.052, 0.04), '#c3ccd0'],
      [lying(0.02, 0.02, 0.1, 12, 0.012, 0.034), '#8d979c'],
      ...Array.from({ length: 5 }, (_, i): [THREE.BufferGeometry, string] => [
        lying(0.024, 0.024, 0.006, 12, -0.01 + i * 0.016, 0.034),
        '#aab4b8',
      ]),
    ]),
  nut: () =>
    tinted([
      [
        ring(
          Array.from({ length: 6 }, (_, i) => [
            Math.cos((i * Math.PI) / 3) * 0.05,
            Math.sin((i * Math.PI) / 3) * 0.05,
          ]),
          0.026,
          0.026,
          0.005,
        ).translate(0, 0.006, 0),
        '#d8a24a',
      ],
    ]),
  battery: () =>
    tinted([
      [lying(0.03, 0.03, 0.085, 18, 0.014, 0.031), '#24272a'],
      [lying(0.0302, 0.0302, 0.034, 18, -0.045, 0.031), '#d97b2b'],
      [lying(0.012, 0.012, 0.012, 12, -0.068, 0.031), '#dfe5e6'],
      [lying(0.027, 0.027, 0.004, 18, 0.058, 0.031), '#dfe5e6'],
    ]),
  gear: () =>
    tinted([
      [
        ring(
          Array.from({ length: 48 }, (_, i) => {
            const r = i % 4 < 2 ? 0.062 : 0.049;
            const turn = ((i + (i % 2 ? -0.2 : 0.2)) / 48) * Math.PI * 2;
            return [Math.cos(turn) * r, Math.sin(turn) * r];
          }),
          0.017,
          0.02,
          0.003,
        ).translate(0, 0.004, 0),
        '#e0632a',
      ],
      [new THREE.TorusGeometry(0.03, 0.004, 6, 24).rotateX(-Math.PI / 2).translate(0, 0.03, 0), '#f5a066'],
    ]),
};

export function createCrateScene(context: ShellContext, level: Level) {
  const stage = createStage(context, true);
  const { scene, camera, mesh, standard, keep } = stage;
  scene.background = new THREE.Color('#1b1815');
  scene.environmentIntensity = 0.75;
  for (const light of scene.children)
    if (light instanceof THREE.DirectionalLight && light.castShadow) {
      light.position.set(-1.1, 3, 0.9);
      light.intensity = 2.5;
      light.color.set('#ffe6c4');
      Object.assign(light.shadow.camera, { left: -1.6, right: 1.6, top: 1.3, bottom: -1.3 });
    }
  const grain = keep(rust());
  const coat = (color: string, roughness = 0.55, metalness = 0.15) =>
    keep(new THREE.MeshStandardMaterial({ map: grain, color, roughness, metalness }));
  const still = new THREE.Group();
  scene.add(still);

  const floor = mesh(
    new THREE.PlaneGeometry(9, 4.5).rotateX(-Math.PI / 2),
    keep(new THREE.MeshStandardMaterial({ map: keep(ground()), roughness: 0.75 })),
    [0, -0.75, -0.3],
    scene,
  );
  floor.castShadow = false;

  // Il nastro: la gomma scorre quando passano le casse, ai lati i rulli e le sponde.
  const rubber = keep(
    painted(64, 64, (c) => {
      c.fillStyle = '#23262a';
      c.fillRect(0, 0, 64, 64);
      c.fillStyle = '#33383d';
      c.fillRect(0, 0, 9, 64);
      c.fillStyle = '#15171a';
      c.fillRect(9, 0, 4, 64);
    }),
  );
  rubber.wrapS = rubber.wrapT = THREE.RepeatWrapping;
  rubber.repeat.set(46, 1);
  const band = mesh(
    new THREE.PlaneGeometry(6.4, 1.24).rotateX(-Math.PI / 2),
    keep(new THREE.MeshStandardMaterial({ map: rubber, roughness: 0.85 })),
    [0, BELT, 0],
    scene,
  );
  band.castShadow = false;
  const yellow = coat('#d98a1e');
  const iron = coat('#3b4146', 0.5, 0.5);
  for (const side of [-1, 1]) {
    mesh(new RoundedBoxGeometry(6.4, 0.13, 0.07, 3, 0.015), yellow, [0, BELT + 0.0, side * 0.66], still);
    mesh(new THREE.BoxGeometry(6.4, 0.2, 0.05), iron, [0, BELT - 0.16, side * 0.65], still);
    for (let i = -6; i <= 6; i++)
      mesh(
        new THREE.CylinderGeometry(0.022, 0.022, 0.02, 12),
        iron,
        [i * 0.42, BELT + 0.07, side * 0.66],
        still,
      );
  }

  // La cassa, con il fondo chiaro perché i pezzi si stacchino.
  const crate = new THREE.Group();
  scene.add(crate);
  const box = new THREE.Group();
  crate.add(box);
  const paint = coat('#2f6f78', 0.5, 0.25);
  const edge = coat('#e9e2cf', 0.5);
  const { wide, deep } = INSIDE;
  const bottom = mesh(
    new THREE.PlaneGeometry(wide + 0.02, deep + 0.02).rotateX(-Math.PI / 2),
    keep(
      new THREE.MeshStandardMaterial({
        map: keep(
          painted(800, 460, (c) => {
            c.fillStyle = '#e3d9c2';
            c.fillRect(0, 0, 800, 460);
            for (let i = 0; i < 500; i++) {
              c.fillStyle = i % 2 ? 'rgba(90,70,40,0.07)' : 'rgba(255,255,255,0.25)';
              c.fillRect(scatter(i) * 800, scatter(i + 99) * 460, 2 + scatter(i + 7) * 26, 1.5);
            }
            if (!level.cells) return;
            c.strokeStyle = '#c2531c';
            c.lineWidth = 6;
            for (let i = 1; i < CELLS.across; i++) c.strokeRect((i * 800) / CELLS.across, -9, 0.01, 480);
            for (let i = 1; i < CELLS.down; i++) c.strokeRect(-9, (i * 460) / CELLS.down, 820, 0.01);
          }),
        ),
        roughness: 0.8,
      }),
    ),
    [0, BELT + 0.02, 0],
    box,
  );
  bottom.castShadow = false;
  const wallY = BELT + DEPTH / 2 + 0.01;
  for (const side of [-1, 1]) {
    mesh(
      new RoundedBoxGeometry(wide + WALL * 2, DEPTH, WALL, 3, 0.012),
      paint,
      [0, wallY, side * (deep / 2 + WALL / 2)],
      box,
    );
    mesh(
      new RoundedBoxGeometry(WALL, DEPTH, deep + WALL, 3, 0.012),
      paint,
      [side * (wide / 2 + WALL / 2), wallY, 0],
      box,
    );
    for (const z of [-1, 1])
      mesh(
        new RoundedBoxGeometry(0.13, DEPTH + 0.03, 0.13, 3, 0.02),
        edge,
        [side * (wide / 2 + 0.03), wallY, z * (deep / 2 + 0.03)],
        box,
      );
    mesh(
      new RoundedBoxGeometry(0.05, 0.035, 0.3, 3, 0.012),
      iron,
      [side * (wide / 2 + 0.085), wallY + 0.03, 0],
      box,
    );
  }
  // Il rullo che si mangia la serranda quando si apre.
  const lidY = BELT + DEPTH + 0.02;
  mesh(
    new RoundedBoxGeometry(wide + 0.16, 0.13, 0.13, 4, 0.05),
    yellow,
    [0, lidY + 0.02, -deep / 2 - 0.05],
    box,
  );
  mergeStill(box, [bottom], keep);
  const metal = keep(slats());
  metal.wrapT = THREE.RepeatWrapping;
  const lidPaint = keep(new THREE.MeshStandardMaterial({ map: metal, roughness: 0.4, metalness: 0.45 }));
  // La lunghezza della serranda è la scala: la trama segue, così le doghe non si schiacciano.
  const lid = mesh(
    new THREE.BoxGeometry(wide + 0.02, 0.022, 1).translate(0, 0, 0.5),
    lidPaint,
    [0, lidY - 0.01, -deep / 2 - 0.02],
    crate,
  );

  const pieceMaterial = keep(
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.55 }),
  );
  const instanced = (kind: Kind) => {
    const made = new THREE.InstancedMesh(keep(SHAPES[kind]()), pieceMaterial, MOST);
    made.castShadow = made.receiveShadow = true;
    made.frustumCulled = false;
    made.count = 0;
    crate.add(made);
    return keep(made);
  };
  const counted = instanced(level.kind);
  const decoys = level.decoy ? instanced(level.decoy) : null;

  // La console: il display, il metro che scorre sotto la tacca, il pulsante.
  const desk = new THREE.Group();
  desk.position.set(0, DESK.y, DESK.z);
  desk.rotation.x = -DESK.tilt;
  scene.add(desk);
  const parts = new THREE.Group();
  desk.add(parts);
  mesh(
    new RoundedBoxGeometry(DESK.wide, DESK.tall, 0.12, 5, 0.035),
    coat('#33393d', 0.55, 0.2),
    [0, 0, -0.06],
    parts,
  );
  mesh(
    new RoundedBoxGeometry(DESK.wide + 0.05, 0.05, 0.16, 4, 0.02),
    yellow,
    [0, -DESK.tall / 2 - 0.01, -0.06],
    parts,
  );
  const tapeX = 0.02;
  mesh(
    new RoundedBoxGeometry(TAPE.wide + 0.09, TAPE.high + 0.1, 0.04, 4, 0.016),
    yellow,
    [tapeX, -0.01, 0.005],
    parts,
  );
  mesh(
    new RoundedBoxGeometry(0.36, 0.27, 0.04, 4, 0.016),
    standard('#15181a', 0.5),
    [READ.x, -0.01, 0.005],
    parts,
  );
  mesh(
    new THREE.CylinderGeometry(PUSH.r + 0.03, PUSH.r + 0.04, 0.04, 36).rotateX(Math.PI / 2),
    standard('#15181a', 0.5),
    [PUSH.x, -0.01, 0.01],
    parts,
  );
  mergeStill(parts, [], keep);
  const ruler = keep(tape(level.top));
  ruler.wrapS = THREE.ClampToEdgeWrapping;
  const total = (level.top + 1 + TAPE.spare * 2) * TAPE.unit;
  ruler.repeat.set(TAPE.wide / total, 1);
  const strip = mesh(
    new THREE.PlaneGeometry(TAPE.wide, TAPE.high),
    keep(new THREE.MeshStandardMaterial({ map: ruler, roughness: 0.5 })),
    [tapeX, -0.01, 0.029],
    desk,
  );
  strip.castShadow = false;
  const needle = mesh(
    new THREE.BoxGeometry(0.011, TAPE.high + 0.05, 0.012),
    standard('#e2200c', 0.4),
    [tapeX, -0.01, 0.038],
    desk,
  );
  needle.castShadow = true;
  const push = new THREE.Group();
  const pushPaint = standard('#ff6a1a', 0.35);
  pushPaint.emissive.set('#ff6a1a');
  mesh(
    new THREE.CylinderGeometry(PUSH.r, PUSH.r * 1.04, 0.06, 40).rotateX(Math.PI / 2),
    pushPaint,
    [0, 0, 0.05],
    push,
  );
  const word = mesh(
    new THREE.PlaneGeometry(0.19, 0.095),
    keep(
      new THREE.MeshBasicMaterial({
        transparent: true,
        map: keep(
          painted(256, 128, (c) => {
            c.fillStyle = '#1c0f05';
            c.font = "800 84px 'CG Archivo Narrow', sans-serif";
            c.textAlign = 'center';
            c.textBaseline = 'middle';
            c.fillText(context.t('mg-many.open'), 128, 68);
          }),
        ),
      }),
    ),
    [0, 0, 0.082],
    push,
  );
  word.castShadow = word.receiveShadow = false;
  push.position.set(PUSH.x, -0.01, 0);
  desk.add(push);

  // Il display: si ridisegna solo quando il numero cambia.
  const face = keep(painted(256, 176, () => {}));
  const ink = (face.image as HTMLCanvasElement).getContext('2d');
  const screen = mesh(
    new THREE.PlaneGeometry(0.31, 0.213),
    keep(new THREE.MeshBasicMaterial({ map: face, toneMapped: false })),
    [READ.x, -0.01, 0.0265],
    desk,
  );
  screen.castShadow = screen.receiveShadow = false;
  let written = '';

  const bulbs = Array.from({ length: level.crates }, (_, i) => {
    const glass = standard('#4a4640', 0.3);
    mesh(
      new THREE.SphereGeometry(0.024, 18, 12),
      glass,
      [READ.x + (i - (level.crates - 1) / 2) * 0.075, 0.168, 0.008],
      desk,
    );
    return glass;
  });
  mergeStill(still, [], keep);

  const place = new THREE.Matrix4();
  const spin = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane();
  const hit = new THREE.Vector3();
  desk.updateWorldMatrix(true, true);
  plane.setFromNormalAndCoplanarPoint(
    at.set(0, 0, 1).transformDirection(desk.matrixWorld).clone(),
    hit.set(0, 0, 0.05).applyMatrix4(desk.matrixWorld),
  );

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
    const view = Math.max((1.52 * height) / free, 2.02 / camera.aspect);
    const far = view / 2 / Math.tan(THREE.MathUtils.degToRad(FOV) / 2);
    const middle = 0.25 - ((above - below) / 2 / height) * view * 1.15;
    camera.fov = FOV;
    camera.position.set(0, far * Math.sin(PITCH), middle + far * Math.cos(PITCH));
    camera.lookAt(0, 0, middle);
    camera.updateProjectionMatrix();
  };

  return {
    scene,
    camera,
    /** Il puntatore è sul pulsante? */
    pressed(pointer: THREE.Vector2): boolean {
      ray.setFromCamera(pointer, camera);
      if (!ray.ray.intersectPlane(plane, hit)) return false;
      desk.worldToLocal(hit);
      return Math.hypot(hit.x - PUSH.x, hit.y + 0.01) < PUSH.r * 1.5;
    },
    tape: (into: THREE.Vector3) => desk.localToWorld(into.set(tapeX, 0, 0.05)),
    button: (into: THREE.Vector3) => desk.localToWorld(into.set(PUSH.x, 0, 0.09)),
    inside: (into: THREE.Vector3) => into.set(0, BELT + 0.05, 0),
    write(text: string, color: string): void {
      if (!ink || text + color === written) return;
      written = text + color;
      ink.fillStyle = '#0b0d0a';
      ink.fillRect(0, 0, 256, 176);
      ink.fillStyle = color;
      ink.font = `${text.length > 2 ? 110 : 150}px 'CG Share Tech Mono', monospace`;
      ink.textAlign = 'center';
      ink.textBaseline = 'middle';
      ink.fillText(text, 128, 94);
      face.needsUpdate = true;
    },
    mark(index: number, mark: Mark): void {
      const glass = bulbs[index]!;
      glass.emissive.set(GLOW[mark]);
      glass.color.set('#1a1a18');
      glass.emissiveIntensity = 1;
    },
    /**
     * `shift`: dove sta la cassa sul nastro. `shut`: 0 aperta, 1 chiusa. `value`: il numero sotto la tacca.
     * `sorted`: quanti pezzi sono già in fila, anche a metà del salto.
     */
    pose(now: {
      shift: number;
      shut: number;
      value: number;
      sorted: number;
      press: number;
      ready: boolean;
      time: number;
      crate: Crate;
    }): void {
      crate.position.x = now.shift;
      rubber.offset.x = -now.shift * (46 / 6.4);
      const long = Math.max(0.03, now.shut * (deep + 0.05));
      lid.scale.z = long;
      metal.repeat.y = long / (deep + 0.05);
      let normal = 0;
      let other = 0;
      for (const piece of now.crate.pieces) {
        let { x, z } = piece;
        let y = BELT + 0.022;
        let turn = piece.turn;
        let scale = piece.size;
        if (piece.counts) {
          const part = Math.max(0, Math.min(1, now.sorted - normal));
          if (part > 0) {
            const to = rowPlace(normal, now.crate.count);
            const soft = part * part * (3 - 2 * part);
            x += (to.x - x) * soft;
            z += (to.z - z) * soft;
            y += Math.sin(part * Math.PI) * 0.16;
            turn *= 1 - soft;
            scale += (1 - scale) * soft * 0.5;
          }
        } else scale *= Math.max(0, 1 - now.sorted * 0.5);
        place.compose(
          at.set(x, y, z),
          spin.setFromAxisAngle(up, turn),
          size.setScalar(Math.max(0.001, scale)),
        );
        if (piece.counts) counted.setMatrixAt(normal++, place);
        else decoys?.setMatrixAt(other++, place);
      }
      counted.count = normal;
      counted.instanceMatrix.needsUpdate = true;
      if (decoys) {
        decoys.count = other;
        decoys.instanceMatrix.needsUpdate = true;
      }
      ruler.offset.x = ((now.value + TAPE.spare + 0.5) * TAPE.unit - TAPE.wide / 2) / total;
      push.position.z = -0.03 * now.press;
      pushPaint.emissiveIntensity = now.ready ? 0.35 + Math.sin(now.time * 5) * 0.25 : 0;
      pushPaint.color.set(now.ready ? '#ff6a1a' : '#7a3b18');
    },
    fit,
    dispose: stage.dispose,
  };
}
