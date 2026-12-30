import {
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Vector3,
  type CanvasTexture,
  type Object3D,
} from 'three';
import {
  BOOKCASE,
  CHAIRS,
  DESKS,
  PLANTS,
  POUFS,
  POUF_RADIUS,
  SOFA,
  TABLE,
  WALL_MAP,
} from '../../../../content/rooms/garage-ideas';
import { Batch, canvasTexture, codeTexture, seeded, type Materials, type RoomFactory } from '../../kit';
import { buildShell, HEIGHT } from '../../shell';

const PI = Math.PI;
const DARK = '#22262f';
const STEEL = '#3b4356';
const WOOD = '#b9834f';
const PALE = '#e8ecf2';
const INKS = ['#f2b84b', '#5ec7a5', '#e97f5f', '#7fb2ec', '#c79be8', '#f0d36b'];

/** Mappa concettuale disegnata sulla lavagna: riquadri colorati e collegamenti. */
function mapTexture(center: string, labels: readonly string[]): CanvasTexture {
  return canvasTexture(1536, 576, (c) => {
    c.fillStyle = '#f4efe4';
    c.fillRect(0, 0, 1536, 576);
    c.fillStyle = 'rgba(70,60,40,0.13)';
    for (let x = 24; x < 1536; x += 32) for (let y = 24; y < 576; y += 32) c.fillRect(x, y, 3, 3);
    const spots = labels.map((label, i) => {
      const angle = (i / labels.length) * PI * 2 - 0.52;
      return { label, x: 768 + Math.cos(angle) * 520, y: 288 + Math.sin(angle) * 195, ink: INKS[i % 6]! };
    });
    c.lineCap = 'round';
    for (const { x, y, ink } of spots) {
      c.strokeStyle = ink;
      c.lineWidth = 9;
      c.beginPath();
      c.moveTo(768, 288);
      c.quadraticCurveTo((768 + x) / 2, y, x, y);
      c.stroke();
    }
    const card = (label: string, x: number, y: number, w: number, h: number, fill: string, size: number) => {
      c.fillStyle = 'rgba(60,45,25,0.18)';
      c.beginPath();
      c.roundRect(x - w / 2 + 6, y - h / 2 + 9, w, h, 22);
      c.fill();
      c.fillStyle = fill;
      c.beginPath();
      c.roundRect(x - w / 2, y - h / 2, w, h, 22);
      c.fill();
      c.fillStyle = '#26221c';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `700 ${size}px "Avenir Next", "Segoe UI", Arial, sans-serif`;
      c.fillText(label, x, y + 2, w - 24);
    };
    for (const { label, x, y, ink } of spots) card(label, x, y, 290, 92, ink, 42);
    card(center, 768, 288, 380, 128, '#fffdf7', 56);
    c.strokeStyle = '#26221c';
    c.lineWidth = 5;
    c.beginPath();
    c.roundRect(578, 224, 380, 128, 22);
    c.stroke();
  });
}

/** Rete di punti collegati sopra il tavolo: gli appunti che si parlano. */
function network(): Group {
  const random = seeded(41);
  const points = Array.from({ length: 22 }, (_, i) => {
    const y = 1 - (i / 21) * 2;
    const ring = Math.sqrt(1 - y * y);
    return new Vector3(Math.cos(i * 2.4) * ring, y * 0.8, Math.sin(i * 2.4) * ring).multiplyScalar(
      0.3 + random() * 0.28,
    );
  });
  const dots = new Batch();
  points.forEach((point, i) =>
    dots.add(new IcosahedronGeometry(0.022 + random() * 0.026, 1), INKS[i % 6]!, [point.x, point.y, point.z]),
  );
  const ends: number[] = [];
  points.forEach((point, i) =>
    points
      .map((other, j) => ({ j, distance: point.distanceTo(other) }))
      .filter(({ j }) => j > i)
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 2)
      .forEach(({ j }) => ends.push(...point.toArray(), ...points[j]!.toArray())),
  );
  const lines = new BufferGeometry();
  lines.setAttribute('position', new BufferAttribute(new Float32Array(ends), 3));
  const group = new Group();
  group.add(
    dots.mesh(new MeshBasicMaterial({ vertexColors: true })),
    new LineSegments(lines, new LineBasicMaterial({ color: '#ffe3a6', transparent: true, opacity: 0.55 })),
  );
  return group;
}

function named(name: string, ...objects: Object3D[]): Group {
  const group = new Group().add(...objects);
  group.name = name;
  return group;
}

function table(materials: Materials): { node: Group; brain: Group } {
  const solid = new Batch();
  const glow = new Batch();
  const { x, z, radius } = TABLE;
  solid.cyl(radius, radius, 0.07, WOOD, [x, 0.8, z], undefined, 32);
  solid.cyl(radius - 0.05, radius - 0.12, 0.05, DARK, [x, 0.74, z], undefined, 32);
  solid.cyl(0.16, 0.24, 0.72, STEEL, [x, 0.36, z], undefined, 16);
  solid.cyl(0.52, 0.56, 0.05, STEEL, [x, 0.025, z], undefined, 24);
  // Base del proiettore e fogli sparsi.
  solid.cyl(0.3, 0.34, 0.06, DARK, [x, 0.865, z], undefined, 24);
  glow.cyl(0.24, 0.24, 0.01, '#ffd98c', [x, 0.9, z], undefined, 24);
  [0.5, 1.7, 2.9, 4.2, 5.3].forEach((angle, i) => {
    const at = [x + Math.cos(angle) * 0.7, 0.84 + i * 0.001, z + Math.sin(angle) * 0.7] as const;
    solid.box([0.21, 0.006, 0.28], i % 2 ? PALE : INKS[i]!, at, [0, -angle + 0.4, 0]);
  });
  const brain = network();
  brain.position.set(x, 1.5, z);
  return {
    node: named('second-brain', solid.mesh(materials.matte, 'cast'), glow.mesh(materials.glow), brain),
    brain,
  };
}

function desks(materials: Materials, code: CanvasTexture): Group {
  const solid = new Batch();
  const glow = new Batch();
  const screens = new Batch(true);
  DESKS.forEach(({ x, z, w, d }, desk) => {
    solid.soft([w, 0.06, d], WOOD, [x, 0.75, z], 0.02);
    for (const side of [-1, 1]) {
      solid.box([0.06, 0.72, d - 0.12], STEEL, [x + side * (w / 2 - 0.08), 0.36, z]);
      const mx = x + side * 0.4;
      solid.box([0.2, 0.02, 0.16], DARK, [mx, 0.79, z - 0.2]);
      solid.box([0.05, 0.2, 0.04], DARK, [mx, 0.88, z - 0.2]);
      solid.soft([0.74, 0.46, 0.045], DARK, [mx, 1.17, z - 0.18], 0.015, [0, -side * 0.16, 0]);
      screens.plane(0.68, 0.4, '#ffffff', [mx - side * 0.004, 1.17, z - 0.155], [0, -side * 0.16, 0]);
    }
    solid.soft([0.5, 0.025, 0.17], '#454d5c', [x - 0.05, 0.795, z + 0.18], 0.01);
    solid.soft([0.07, 0.03, 0.11], PALE, [x + 0.34, 0.797, z + 0.18], 0.012);
    solid.cyl(0.045, 0.04, 0.1, INKS[desk * 2]!, [x + 0.8, 0.83, z + 0.1]);
    // Foglietti sul muro sopra lo schermo.
    for (let i = 0; i < 7; i++)
      solid.box(
        [0.16, 0.16, 0.006],
        INKS[(i + desk) % 6]!,
        [x - 0.72 + i * 0.24, 1.75 + (i % 3) * 0.11, -6.07],
        [0, 0, ((i * 37) % 11) / 60 - 0.08],
      );
    glow.plane(w - 0.2, 0.03, '#ffd98c', [x, 0.7, z + d / 2 + 0.002]);
  });
  for (const [x, z] of CHAIRS) {
    solid.soft([0.48, 0.09, 0.46], '#3f7f8f', [x, 0.5, z], 0.04);
    solid.soft([0.44, 0.46, 0.07], '#3f7f8f', [x, 0.84, z + 0.23], 0.035, [-0.12, 0, 0]);
    solid.cyl(0.03, 0.03, 0.42, STEEL, [x, 0.27, z], undefined, 8);
    for (let i = 0; i < 5; i++) {
      const angle = (i / 5) * PI * 2;
      solid.box(
        [0.26, 0.03, 0.05],
        DARK,
        [x + Math.cos(angle) * 0.13, 0.06, z + Math.sin(angle) * 0.13],
        [0, -angle, 0],
      );
    }
  }
  return named(
    'code-desk',
    solid.mesh(materials.matte, 'cast'),
    glow.mesh(materials.glow),
    screens.mesh(new MeshBasicMaterial({ map: code })),
  );
}

function corner(solid: Batch): void {
  // Divano.
  const { x, z, w, d } = SOFA;
  solid.soft([w, 0.3, d], '#a9633a', [x, 0.25, z], 0.08);
  solid.soft([w, 0.62, 0.24], '#c9804a', [x, 0.66, z + d / 2 - 0.12], 0.1);
  for (const side of [-1, 1]) {
    solid.soft([0.22, 0.32, d], '#c9804a', [x + side * (w / 2 - 0.11), 0.53, z], 0.09);
    solid.soft([1.04, 0.18, 0.62], '#d6905a', [x + side * 0.54, 0.47, z - 0.11], 0.08);
  }
  solid.soft([0.42, 0.34, 0.14], '#3f7f8f', [x - 0.8, 0.72, z + 0.1], 0.07, [-0.2, 0.2, 0]);
  // Pouf.
  POUFS.forEach(([px, pz], i) => {
    solid.cyl(
      POUF_RADIUS - 0.06,
      POUF_RADIUS,
      0.34,
      i ? '#e0a447' : '#2f5f6c',
      [px, 0.19, pz],
      undefined,
      18,
    );
    solid.cyl(
      POUF_RADIUS - 0.16,
      POUF_RADIUS - 0.06,
      0.07,
      i ? '#e0a447' : '#3f7f8f',
      [px, 0.395, pz],
      undefined,
      18,
    );
  });
  // Libreria bassa, con libri e quaderni.
  const random = seeded(23);
  const b = BOOKCASE;
  for (const y of [0.05, 0.55, 1.05, 1.5]) solid.box([b.w, 0.05, b.d], WOOD, [b.x, y, b.z]);
  for (const dx of [-b.w / 2 + 0.03, 0, b.w / 2 - 0.03])
    solid.box([0.05, 1.5, b.d], WOOD, [b.x + dx, 0.76, b.z]);
  solid.box([b.w, 1.5, 0.02], '#8a6242', [b.x, 0.76, b.z + b.d / 2 - 0.02]);
  for (const y of [0.08, 0.58, 1.08])
    for (const half of [-1, 1])
      for (let u = 0.09; u < b.w / 2 - 0.16;) {
        const thick = 0.035 + random() * 0.05;
        const tall = 0.24 + random() * 0.13;
        if (random() > 0.12)
          solid.box([thick, tall, 0.24], INKS[Math.floor(random() * 6)]!, [
            b.x + half * u,
            y + tall / 2,
            b.z - 0.06,
          ]);
        u += thick + 0.006;
      }
  // Piante.
  for (const [px, pz] of PLANTS) {
    solid.cyl(0.28, 0.2, 0.46, '#c4704a', [px, 0.23, pz], undefined, 14);
    solid.cyl(0.25, 0.25, 0.02, '#4a3426', [px, 0.465, pz], undefined, 14);
    for (let i = 0; i < 12; i++) {
      const angle = i * 2.4;
      const lean = 0.35 + random() * 0.5;
      solid.add(
        new CylinderGeometry(0.02, 0.085, 0.75 + random() * 0.3, 4).scale(1, 1, 0.25).translate(0, 0.4, 0),
        ['#3e8a55', '#55a065', '#2f7350'][i % 3]!,
        [px, 0.45, pz],
        [Math.cos(angle) * lean, angle, Math.sin(angle) * lean],
      );
    }
  }
}

const createIdeas: RoomFactory = async ({ game, room, materials }) => {
  const shell = buildShell(
    room,
    {
      floor: { tint: '#b58a5e', kind: 'wood' },
      base: { tint: '#6f8f86', kind: 'plaster' },
      wall: '#e3d6bf',
      line: '#e8b45a',
      ceiling: '#8b7a66',
      windows: { south: [-2.2, 2.2], north: [-0.3] },
    },
    materials,
  );
  const solid = new Batch();
  const glow = new Batch();
  const rug = new Batch();
  rug.add(new CylinderGeometry(2.3, 2.3, 0.02, 40), '#54657c', [TABLE.x, 0.01, TABLE.z], [0, 0, 0], 'fabric');
  rug.add(
    new CylinderGeometry(2.05, 2.05, 0.022, 40),
    '#8b9bb0',
    [TABLE.x, 0.0105, TABLE.z],
    [0, 0, 0],
    'fabric',
  );
  corner(solid);
  // Ciò che sta in alto non fa ombra: dall'alto sparisce e l'ombra resterebbe sola.
  const high = new Batch();
  // Travi di legno e luci calde sul soffitto.
  for (const z of [-4.5, -1.5, 1.5, 4.5]) high.box([10.2, 0.22, 0.16], '#8a6242', [0, HEIGHT - 0.12, z]);
  for (const x of [-2.5, 2.5])
    for (const z of [-3, 0, 3]) glow.plane(1.5, 0.3, '#ffedc9', [x, HEIGHT - 0.01, z], [PI / 2, 0, 0]);
  // Lampada sopra il tavolo.
  high.cyl(0.012, 0.012, 2, DARK, [TABLE.x, HEIGHT - 1, TABLE.z], undefined, 5);
  high.cyl(0.1, 0.55, 0.26, '#d9893c', [TABLE.x, HEIGHT - 2.05, TABLE.z], undefined, 22);
  glow.cyl(0.48, 0.48, 0.02, '#fff0c4', [TABLE.x, HEIGHT - 2.17, TABLE.z], undefined, 22);

  const { node, brain } = table(materials);
  const code = codeTexture();

  // Parete delle mappe.
  const board = new Batch();
  board.box([0.05, WALL_MAP.h + 0.12, WALL_MAP.w + 0.12], WOOD, [WALL_MAP.x - 0.05, WALL_MAP.y, WALL_MAP.z]);
  board.box([0.12, 0.04, WALL_MAP.w * 0.5], WOOD, [WALL_MAP.x + 0.02, WALL_MAP.y - WALL_MAP.h / 2 - 0.05, 0]);
  const drawing = new Mesh(
    new PlaneGeometry(WALL_MAP.w, WALL_MAP.h),
    new MeshBasicMaterial({
      color: '#d8d2c6',
      map: mapTexture(
        game.text('ideas.map.idea'),
        ['notes', 'links', 'project', 'code', 'try', 'friends'].map((id) => game.text(`ideas.map.${id}`)),
      ),
    }),
  );
  drawing.rotation.y = PI / 2;
  drawing.position.set(WALL_MAP.x - 0.015, WALL_MAP.y, WALL_MAP.z);

  return {
    objects: [
      ...shell.objects,
      rug.mesh(materials.matte, 'receive'),
      node,
      desks(materials, code),
      named('concept-wall', board.mesh(materials.matte, 'receive'), drawing),
      solid.mesh(materials.matte, 'cast'),
      high.mesh(materials.matte, 'receive'),
      glow.mesh(materials.glow),
    ],
    rim: shell.rim,
    lights: [
      { color: '#ffd9a0', intensity: 14, distance: 7, at: [TABLE.x, 2.7, TABLE.z] },
      { color: '#fff0d8', intensity: 9, distance: 7, at: [-3.2, 3.2, 0] },
      { color: '#ffb870', intensity: 8, distance: 6, at: [-1, 2.4, 4] },
    ],
    animate(time) {
      brain.rotation.y = time * 0.25;
      brain.position.y = 1.5 + Math.sin(time * 1.1) * 0.03;
      code.offset.y = Math.floor(time * 2) / 16;
    },
  };
};

export default createIdeas;
