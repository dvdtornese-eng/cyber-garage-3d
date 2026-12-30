import {
  CatmullRomCurve3,
  CircleGeometry,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  RepeatWrapping,
  RingGeometry,
  TubeGeometry,
  Vector3,
  type CanvasTexture,
  type Object3D,
} from 'three';
import { Batch, canvasTexture, seeded, type Materials } from './kit';
import { HALF_X, onWall, WALLS, type Wall } from './room';

const PI = Math.PI;
const DARK = '#22262f';
const PALE = '#d5dbe4';

/** Insegna decorativa del maxischermo. */
function titleTexture(title: string): CanvasTexture {
  return canvasTexture(1024, 512, (c) => {
    const sky = c.createLinearGradient(0, 0, 0, 512);
    sky.addColorStop(0, '#0d2748');
    sky.addColorStop(1, '#10405c');
    c.fillStyle = sky;
    c.fillRect(0, 0, 1024, 512);
    c.strokeStyle = 'rgba(94,232,255,0.13)';
    for (let x = 0; x <= 1024; x += 64) c.strokeRect(x, 0, 64, 512);
    for (let y = 0; y <= 512; y += 64) c.strokeRect(0, y, 1024, 64);
    c.strokeStyle = '#5ee8ff';
    c.lineWidth = 8;
    c.strokeRect(24, 24, 976, 464);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.shadowColor = '#5ee8ff';
    c.shadowBlur = 28;
    c.fillStyle = '#e8fdff';
    const words = title.toUpperCase().split(' ');
    words.forEach((word, i) => {
      c.font = '900 150px "Arial Black", Arial, sans-serif';
      c.fillText(word, 512, 256 + (i - (words.length - 1) / 2) * 160, 900);
    });
  });
}

/** Righe di «codice» che scorrono sui monitor accesi. */
export function codeTexture(): CanvasTexture {
  const texture = canvasTexture(256, 256, (c) => {
    const random = seeded(5);
    c.fillStyle = '#0d2236';
    c.fillRect(0, 0, 256, 256);
    for (let y = 8; y < 256; y += 16) {
      let x = 12 + Math.floor(random() * 3) * 20;
      while (x < 200) {
        const width = 12 + random() * 44;
        c.fillStyle = ['#5ee8ff', '#7dff9a', '#ffd27a', '#9bb8ff'][Math.floor(random() * 4)]!;
        c.fillRect(x, y, width, 6);
        x += width + 10;
        if (random() > 0.6) break;
      }
    }
  });
  texture.wrapS = texture.wrapT = RepeatWrapping;
  return texture;
}

/** Forma d'onda che scorre sotto l'insegna. */
function waveTexture(): CanvasTexture {
  const texture = canvasTexture(256, 64, (c) => {
    c.fillStyle = '#000';
    c.fillRect(0, 0, 256, 64);
    c.strokeStyle = '#5ee8ff';
    c.lineWidth = 3;
    c.beginPath();
    for (let x = 0; x <= 256; x += 4) {
      const y = 32 + Math.sin((x / 256) * PI * 8) * 14 * Math.sin((x / 256) * PI * 2);
      c.lineTo(x, y);
    }
    c.stroke();
  });
  texture.wrapS = RepeatWrapping;
  return texture;
}

/** Quattro manifesti di circuiti astratti in un'unica texture. */
function posterTexture(): CanvasTexture {
  return canvasTexture(1024, 384, (c) => {
    const random = seeded(17);
    const themes = [
      ['#14324f', '#5ee8ff'],
      ['#4a2440', '#ffb35c'],
      ['#123f37', '#7dff9a'],
      ['#2c2a58', '#c3b4ff'],
    ] as const;
    themes.forEach(([back, ink], i) => {
      const left = i * 256;
      c.fillStyle = back;
      c.fillRect(left, 0, 256, 384);
      c.strokeStyle = c.fillStyle = ink;
      c.lineWidth = 6;
      for (let n = 0; n < 9; n++) {
        let x = left + 30 + Math.floor(random() * 6) * 36;
        let y = 30 + Math.floor(random() * 9) * 36;
        c.beginPath();
        c.arc(x, y, 9, 0, PI * 2);
        c.fill();
        c.beginPath();
        c.moveTo(x, y);
        x = Math.min(Math.max(x + (random() > 0.5 ? 72 : -72), left + 30), left + 226);
        c.lineTo(x, y);
        y = Math.min(y + 72, 354);
        c.lineTo(x, y);
        c.stroke();
        c.beginPath();
        c.arc(x, y, 9, 0, PI * 2);
        c.stroke();
      }
      c.fillRect(left + 92, 156, 72, 72);
      c.lineWidth = 10;
      c.strokeRect(left + 8, 8, 240, 368);
    });
  });
}

const POSTERS: [wall: Wall, u: number, y: number, which: number][] = [
  ['north', -4.3, 2.15, 0],
  ['north', 4.3, 2.15, 2],
  ['south', -4.3, 2.1, 1],
  ['south', 4.3, 2.1, 3],
  ['west', 2.6, 2.1, 2],
  ['east', -2.6, 2.1, 1],
  ['east', 6.6, 2.1, 0],
];

function pegboard(solid: Batch): void {
  const wall = 'north';
  const u = -7.4;
  onWall(solid, wall, u, 1.95, 2.9, 1.4, '#8a6242', 0.05);
  onWall(solid, wall, u, 1.95, 2.76, 1.26, '#d8b584', 0.065);
  for (let i = 0; i < 12; i++) {
    for (let j = 0; j < 5; j++)
      onWall(solid, wall, u - 1.21 + i * 0.22, 1.48 + j * 0.235, 0.025, 0.025, '#8a6242', 0.07);
  }
  const tool = (du: number, y: number, w: number, h: number, tint: string, roll = 0, depth = 0.09) =>
    onWall(solid, wall, u + du, y, w, h, tint, depth, roll);
  // Martello.
  tool(-1.05, 1.9, 0.07, 0.62, '#a9633a');
  tool(-1.05, 2.24, 0.3, 0.12, DARK, 0, 0.1);
  // Chiavi.
  for (const [du, size] of [
    [-0.68, 0.6],
    [-0.45, 0.5],
    [-0.25, 0.4],
  ] as const) {
    tool(du, 2.35 - size / 2, 0.06, size, PALE);
    tool(du, 2.37, 0.14, 0.11, PALE, 0, 0.1);
    tool(du, 2.41, 0.05, 0.08, '#d8b584', 0, 0.11);
  }
  // Cacciaviti.
  for (const [du, tint] of [
    [0.05, '#e0573c'],
    [0.22, '#e8b13c'],
    [0.39, '#3f8fd4'],
    [0.56, '#3f8a8f'],
  ] as const) {
    tool(du, 2.22, 0.08, 0.22, tint);
    tool(du, 1.96, 0.028, 0.32, '#7b8494');
  }
  // Seghetto e pinze.
  tool(0.95, 2.18, 0.55, 0.06, '#7b8494', -0.1);
  tool(0.95, 2.04, 0.55, 0.035, PALE, -0.1);
  tool(0.68, 2.11, 0.1, 0.24, '#e0573c', -0.1, 0.1);
  for (const side of [-1, 1]) {
    tool(0.95 + side * 0.07, 1.6, 0.06, 0.34, '#3f8fd4', side * 0.25);
    tool(-0.3 + side * 0.035, 1.55, 0.04, 0.24, '#7b8494', -side * 0.2);
  }
  solid.add(new RingGeometry(0.09, 0.15, 16), DARK, WALLS.north.at(u - 0.65, 1.6, 0.09));
}

/** Porta a due ante sulla parete sud, fatta solo di facce rivolte nella stanza. */
function exitDoor(materials: Materials): Object3D {
  const solid = new Batch();
  const glow = new Batch();
  const wall = 'south';
  onWall(solid, wall, 0, 1.45, 2.5, 2.9, '#2b303c', 0.04);
  for (const side of [-1, 1]) {
    onWall(solid, wall, side * 0.555, 1.38, 1.07, 2.72, '#eda04c', 0.055);
    onWall(glow, wall, side * 0.555, 1.85, 0.72, 0.95, '#9fd6ea', 0.07);
    onWall(solid, wall, side * 0.555, 1.85, 0.05, 0.95, '#eda04c', 0.085);
    onWall(solid, wall, side * 0.555, 0.55, 0.78, 0.7, '#c4752f', 0.07);
    onWall(solid, wall, side * 0.12, 1.15, 0.07, 0.34, PALE, 0.085);
    onWall(glow, wall, side * 1.36, 1.45, 0.07, 2.9, '#5ee8ff', 0.05);
  }
  // Insegna di uscita: una freccia, senza scritte.
  onWall(solid, wall, 0, 3.2, 0.9, 0.42, '#1f6b4a', 0.05);
  onWall(glow, wall, 0, 3.29, 0.09, 0.16, '#d9ffe9', 0.065);
  const [x, y, z] = WALLS[wall].at(0, 3.16, 0.065);
  glow.add(new CircleGeometry(0.14, 3).rotateZ(-PI / 2), '#d9ffe9', [x, y, z], [0, PI, 0]);

  const door = solid.mesh(materials.matte, 'receive');
  door.name = 'campus-door';
  door.add(glow.mesh(materials.glow));
  return door;
}

function cables(solid: Batch): void {
  const run = (tint: string, points: [number, number, number][]) =>
    solid.add(
      new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), 24, 0.018, 4),
      tint,
    );
  // Matasse a terra lungo le pareti e cavi appesi tra le capriate.
  run('#2b303c', [
    [-8.4, 0.02, -7.9],
    [-7.2, 0.02, -7.45],
    [-6.4, 0.02, -7.9],
    [-4.6, 0.02, -7.75],
    [-3.2, 0.02, -8.05],
  ]);
  run('#c9604a', [
    [3.2, 0.02, -8.05],
    [4.4, 0.02, -7.6],
    [5, 0.02, -8],
    [7.6, 0.02, -7.7],
    [9, 0.02, -8.05],
  ]);
  for (const x of [-HALF_X + 2.6, HALF_X - 2.6]) {
    run('#2b303c', [
      [x, 4.55, -6.4],
      [x + 0.2, 4.15, -5.2],
      [x, 4.5, -4],
      [x - 0.2, 4.1, -2.6],
      [x, 4.55, -1.2],
    ]);
  }
}

export interface Decor {
  objects: Object3D[];
  /** Movimento delle parti decorative; `time` in secondi. */
  animate(time: number): void;
}

export function buildDecor(materials: Materials, title: string): Decor {
  const solid = new Batch();
  const glow = new Batch();
  const posters = new Batch(true);

  // Maxischermo sulla parete nord.
  onWall(solid, 'north', 0, 3.05, 5.5, 2.8, DARK, 0.03);
  onWall(glow, 'north', 0, 1.62, 5.5, 0.045, '#5ee8ff', 0.04);
  const titleMap = titleTexture(title);
  const screen = new Mesh(new PlaneGeometry(5.2, 2.6), new MeshBasicMaterial({ map: titleMap }));
  screen.position.set(...WALLS.north.at(0, 3.05, 0.05));
  const waveMap = waveTexture();
  const wave = new Mesh(new PlaneGeometry(4.4, 0.3), materials.halo.clone());
  wave.material.map = waveMap;
  wave.material.vertexColors = false;
  wave.position.set(...WALLS.north.at(0, 2.02, 0.065));

  const posterMap = posterTexture();
  for (const [wall, u, y, which] of POSTERS) {
    onWall(solid, wall, u, y, 0.98, 1.4, '#ece7da', 0.035);
    const geometry = new PlaneGeometry(0.9, 1.32);
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setX(i, (which + uv.getX(i)) / 4);
    const { ry, at } = WALLS[wall];
    posters.add(geometry, '#ffffff', at(u, y, 0.05), [0, ry, 0]);
  }

  // Targhette delle spie.
  for (const [u, y] of [
    [-2.2, 1.45],
    [2.2, 1.45],
    [7.4, 0.98],
  ] as const) {
    onWall(solid, 'north', u, y, 0.62, 0.14, DARK, 0.006);
  }

  pegboard(solid);
  cables(solid);

  // Ventola di aerazione: cornice fissa e pale che girano piano.
  const [fx, fy, fz] = WALLS.north.at(7.4, 1.95, 0);
  solid.add(new CircleGeometry(0.72, 20), '#1b1f28', [fx, fy, fz + 0.04]);
  solid.add(new RingGeometry(0.72, 0.84, 20), '#7b8494', [fx, fy, fz + 0.09]);
  const blades = new Batch();
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * PI * 2;
    blades.add(new CircleGeometry(0.64, 4, -0.32, 0.64), '#9aa5b8', [0, 0, i * 0.001], [0, 0, angle]);
  }
  blades.add(new CircleGeometry(0.14, 12), '#e0843c', [0, 0, 0.02]);
  const fan = blades.mesh(materials.matte);
  fan.position.set(fx, fy, fz + 0.065);

  const posterMesh = posters.mesh(new MeshBasicMaterial({ map: posterMap, color: '#cfcfcf' }));

  return {
    objects: [
      solid.mesh(materials.matte, 'receive'),
      glow.mesh(materials.glow),
      posterMesh,
      screen,
      wave,
      fan,
      exitDoor(materials),
    ],
    animate(time) {
      waveMap.offset.x = (time * 0.12) % 1;
      fan.rotation.z = -time * 1.4;
    },
  };
}
