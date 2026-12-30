import { Mesh, MeshStandardMaterial, PlaneGeometry, RepeatWrapping, type Object3D } from 'three';
import { Batch, canvasTexture, seeded, type Materials, type Triple } from './kit';

/** Semidimensioni interne e altezza della stanza. */
export const HALF_X = 10.1;
export const HALF_Z = 8.1;
export const HEIGHT = 5.05;

const PI = Math.PI;

/** Le quattro pareti viste dall'interno: `u` scorre lungo la parete, `depth` la stacca dal muro. */
export const WALLS = {
  north: { length: HALF_X * 2, ry: 0, at: (u: number, y: number, d: number): Triple => [u, y, -HALF_Z + d] },
  south: { length: HALF_X * 2, ry: PI, at: (u: number, y: number, d: number): Triple => [-u, y, HALF_Z - d] },
  west: {
    length: HALF_Z * 2,
    ry: PI / 2,
    at: (u: number, y: number, d: number): Triple => [-HALF_X + d, y, -u],
  },
  east: {
    length: HALF_Z * 2,
    ry: -PI / 2,
    at: (u: number, y: number, d: number): Triple => [HALF_X - d, y, u],
  },
} as const;
export type Wall = keyof typeof WALLS;

/** Rettangolo appeso a una parete: a una faccia, quindi da fuori non copre mai la vista. */
export function onWall(
  batch: Batch,
  wall: Wall,
  u: number,
  y: number,
  width: number,
  height: number,
  tint: string,
  depth: number,
  roll = 0,
): void {
  const { ry, at } = WALLS[wall];
  batch.add(new PlaneGeometry(width, height).rotateZ(roll), tint, at(u, y, depth), [0, ry, 0]);
}

function floor(): Mesh {
  const texture = canvasTexture(512, 512, (c) => {
    const random = seeded(7);
    c.fillStyle = '#8b8680';
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = random() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(40,30,20,0.06)';
      c.fillRect(random() * 512, random() * 512, 2 + random() * 5, 2 + random() * 5);
    }
    c.strokeStyle = 'rgba(50,45,40,0.35)';
    c.lineWidth = 3;
    c.strokeRect(0, 0, 512, 512);
  });
  texture.wrapS = texture.wrapT = RepeatWrapping;
  // Lastre di 2 metri.
  texture.repeat.set(HALF_X, HALF_Z);
  const mesh = new Mesh(
    new PlaneGeometry(HALF_X * 2, HALF_Z * 2).rotateX(-PI / 2),
    new MeshStandardMaterial({ map: texture, roughness: 0.75 }),
  );
  mesh.receiveShadow = true;
  return mesh;
}

export function buildRoom(materials: Materials): Object3D[] {
  const shell = new Batch();
  const glow = new Batch();
  const marks = new Batch();

  for (const wall of Object.keys(WALLS) as Wall[]) {
    const { length } = WALLS[wall];
    // Fasce sovrapposte senza doppioni: zoccolo, boiserie, filetto ciano, intonaco.
    onWall(shell, wall, 0, 0.09, length, 0.18, '#2b303c', 0);
    onWall(shell, wall, 0, 0.74, length, 1.12, '#46566e', 0);
    onWall(glow, wall, 0, 1.325, length, 0.05, '#2fb8cc', 0);
    onWall(shell, wall, 0, (1.35 + HEIGHT) / 2, length, HEIGHT - 1.35, '#cfc2ad', 0);
    // Pilastri in acciaio.
    const bays = Math.round(length / 4);
    for (let i = 0; i <= bays; i++) {
      const u = -length / 2 + 0.12 + ((length - 0.24) * i) / bays;
      onWall(shell, wall, u, HEIGHT / 2, 0.24, HEIGHT, '#3a4254', 0.02);
    }
  }

  // Finestre alte con il cielo del tardo pomeriggio.
  const windows: [Wall, number[]][] = [
    ['north', [-7.4, 7.4]],
    ['west', [-6, -2, 2, 6]],
    ['east', [-6, -2, 2, 6]],
    ['south', [-6, -2.6, 2.6, 6]],
  ];
  for (const [wall, spots] of windows) {
    for (const u of spots) {
      onWall(shell, wall, u, 3.75, 2.5, 1.45, '#323a4c', 0.04);
      onWall(glow, wall, u, 3.45, 2.3, 0.65, '#d6ebf2', 0.06);
      onWall(glow, wall, u, 4.1, 2.3, 0.65, '#a4d0ee', 0.06);
      for (const offset of [-0.57, 0, 0.57])
        onWall(shell, wall, u + offset, 3.775, 0.06, 1.31, '#323a4c', 0.08);
      // Sagome di tetti lontani.
      [0.34, 0.2, 0.42, 0.14, 0.28].forEach((h, i) =>
        onWall(glow, wall, u - 0.92 + i * 0.46, 3.125 + h / 2, 0.46, h, i % 2 ? '#93b0c4' : '#a5bfce', 0.07),
      );
      onWall(shell, wall, u, 2.99, 2.6, 0.08, '#d8cbb4', 0.08);
    }
  }

  // Soffitto e capriate: tutto sopra i 4,5 m, dove la camera non arriva.
  shell.plane(HALF_X * 2, HALF_Z * 2, '#6d6257', [0, HEIGHT, 0], [PI / 2, 0, 0]);
  const steel = '#333a48';
  for (const z of [-6.4, -4, -1.2, 1.6, 4.4, 6.8]) {
    shell.box([HALF_X * 2, 0.1, 0.12], steel, [0, 4.55, z]);
    shell.box([HALF_X * 2, 0.08, 0.1], steel, [0, 5.0, z]);
    for (let x = -10; x < 10; x += 1.25) {
      const lean = ((x + 10) / 1.25) % 2 ? 1 : -1;
      shell.box([0.06, 0.6, 0.06], steel, [x + 0.625, 4.77, z], [0, 0, lean * 0.92]);
    }
  }
  for (const x of [-6.5, 0, 6.5]) shell.box([0.18, 0.14, HALF_Z * 2], steel, [x, 4.96, 0]);
  for (const x of [-4, 4]) {
    for (const z of [-5.2, 0.2, 5.6]) glow.plane(2.2, 0.35, '#fff1d4', [x, HEIGHT - 0.01, z], [PI / 2, 0, 0]);
  }

  // Segnaletica a terra: la zona dei banchi e il passaggio verso l'uscita.
  const paint = (w: number, d: number, x: number, z: number, tint: string) =>
    marks.plane(w, d, tint, [x, 0.005, z], [-PI / 2, 0, 0]);
  for (const x of [-6, -2, 2, 6]) {
    paint(2.9, 0.07, x, -2.05, '#d9a13f');
    for (const side of [-1.45, 1.45]) paint(0.07, 1.2, x + side, -2.69, '#d9a13f');
  }
  for (let z = 3.2; z <= 6.8; z += 0.9) for (const x of [-1.1, 1.1]) paint(0.1, 0.5, x, z, '#3fb6c9');
  paint(5.2, 3.6, 7.3, 5.7, '#54657c');

  const trim = shell.mesh(materials.matte, 'receive');
  return [floor(), trim, glow.mesh(materials.glow), marks.mesh(materials.matte, 'receive')];
}
