// La scheda elettronica generica: un nodo per parte, misure in metri, fronte verso +Z.
// Forme originali: non riproduce alcun prodotto reale.

import * as THREE from 'three';
import { createKit, type Kit } from '../kit';

/** Da unità di disegno (la scheda è 7 × 6) a metri. */
const S = 0.04;
/** Altezza della faccia superiore della base, in unità di disegno. */
const TOP = 0.2;

const MASK = 0x14617a;
const TRACE = 0x2f93a8;
const SILK = 0xdff1f5;
const CHIP = 0x1b202b;
const METAL = 0xc7d0dc;
const GOLD = 0xe6b450;
const TAN = 0xb59a6a;

function baseShape(): THREE.Shape {
  const shape = new THREE.Shape();
  // Angoli arrotondati e uno smussato: dà un verso riconoscibile.
  shape.moveTo(-3.2, -3);
  shape.lineTo(3.2, -3);
  shape.quadraticCurveTo(3.5, -3, 3.5, -2.7);
  shape.lineTo(3.5, 2.7);
  shape.quadraticCurveTo(3.5, 3, 3.2, 3);
  shape.lineTo(-2.7, 3);
  shape.lineTo(-3.5, 2.2);
  shape.lineTo(-3.5, -2.7);
  shape.quadraticCurveTo(-3.5, -3, -3.2, -3);
  for (const [x, y] of HOLES) {
    const hole = new THREE.Path();
    hole.absarc(x, -y, 0.14, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }
  return shape;
}

const HOLES = [
  [-3.05, -2.6],
  [3.1, -2.6],
  [-2.9, 2.55],
  [3.1, 2.6],
] as const;

/** Piste di rame: spezzate sul piano XZ. */
const TRACES: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [
    [-2.6, -1.7],
    [-2.6, -1.45],
    [-1.6, -1.45],
  ],
  [
    [-1.35, -1.1],
    [-1.35, -0.55],
    [-0.85, -0.55],
  ],
  [
    [-1.1, -1.45],
    [-0.35, -1.45],
    [1.55, -1.45],
    [1.9, -1.1],
    [1.9, -0.7],
  ],
  [
    [-2.4, 0.3],
    [-1.6, 0.3],
    [-1.3, 0],
    [-0.85, 0],
  ],
  [
    [-2.4, 0.5],
    [-1.5, 0.5],
    [-1.2, 0.2],
    [-0.85, 0.2],
  ],
  [
    [-2.4, 0.7],
    [-1.4, 0.7],
    [-1.1, 0.4],
    [-0.85, 0.4],
  ],
  [
    [0.85, -0.35],
    [1.3, -0.35],
  ],
  [
    [0.85, -0.15],
    [1.3, -0.15],
  ],
  [
    [0.85, 0.05],
    [1.3, 0.05],
  ],
  [
    [0.2, -0.85],
    [0.2, -1.55],
  ],
  [
    [0.45, -0.85],
    [0.45, -1.55],
  ],
  [
    [0.85, -0.6],
    [1.2, -0.95],
    [2.3, -0.95],
    [2.75, -1.4],
    [2.75, -2.1],
  ],
  [
    [0.85, 0.55],
    [1.3, 1],
    [1.9, 1],
    [2.3, 1.4],
  ],
  [
    [-0.6, 0.85],
    [-0.6, 1.4],
    [-1.3, 2.1],
  ],
  [
    [-0.35, 0.85],
    [-0.35, 1.5],
    [-0.9, 2.1],
  ],
  [
    [-0.1, 0.85],
    [-0.1, 2.1],
  ],
  [
    [0.15, 0.85],
    [0.15, 2.1],
  ],
  [
    [0.4, 0.85],
    [0.4, 1.5],
    [0.95, 2.1],
  ],
  [
    [0.65, 0.85],
    [0.65, 1.4],
    [1.35, 2.1],
  ],
];

/** Piccoli componenti senza nome: [x, z, lungo X]. */
const PASSIVES: ReadonlyArray<readonly [number, number, boolean]> = [
  [-1.6, -0.35, true],
  [-1.6, -0.1, true],
  [-1.95, 1.3, false],
  [-1.7, 1.3, false],
  [1.45, 0.55, true],
  [1.75, 0.55, true],
  [1.1, -1.9, false],
  [1.35, -1.9, false],
  [1.6, -1.9, false],
  [-0.55, -2.2, true],
  [-0.55, -2.45, true],
  [2.9, -0.5, false],
  [2.9, 0.1, false],
  [1.5, 1.6, false],
  [-2.2, 1.9, true],
];

function base(kit: Kit): THREE.Group {
  const slab = new THREE.ExtrudeGeometry(baseShape(), {
    depth: TOP - 0.04,
    bevelEnabled: true,
    bevelSize: 0.02,
    bevelThickness: 0.02,
    bevelSegments: 1,
    curveSegments: 8,
  });
  slab.rotateX(-Math.PI / 2);
  kit.add(slab, MASK, [0, 0.02, 0]);

  for (const [x, z] of HOLES) {
    const ring = new THREE.RingGeometry(0.15, 0.27, 20).rotateX(-Math.PI / 2);
    kit.add(ring, GOLD, [x, TOP + 0.004, z], 'metal');
  }
  for (const line of TRACES) {
    for (let i = 1; i < line.length; i++) {
      const [x1, z1] = line[i - 1]!;
      const [x2, z2] = line[i]!;
      const strip = new THREE.BoxGeometry(Math.hypot(x2 - x1, z2 - z1) + 0.06, 0.012, 0.06);
      strip.rotateY(-Math.atan2(z2 - z1, x2 - x1));
      kit.add(strip, TRACE, [(x1 + x2) / 2, TOP, (z1 + z2) / 2]);
    }
    for (const [x, z] of [line[0]!, line[line.length - 1]!]) {
      kit.cylinder(0.06, 0.02, GOLD, [x, TOP, z], 'metal', 8);
    }
  }
  for (const [x, z, alongX] of PASSIVES) {
    const length = (v: number, w: number): [number, number, number] => (alongX ? [v, 0.09, w] : [w, 0.09, v]);
    kit.box(length(0.1, 0.12), TAN, [x, TOP + 0.045, z]);
    for (const side of [-1, 1]) {
      const shift = side * 0.075;
      kit.box(
        length(0.05, 0.12),
        METAL,
        [x + (alongX ? shift : 0), TOP + 0.045, z + (alongX ? 0 : shift)],
        'metal',
      );
    }
  }
  // Serigrafia: il contorno dei posti delle parti, così la scheda smontata si legge ancora.
  outline(kit, 0, 0, 1.95, 1.95);
  outline(kit, 1.9, -0.15, 1.45, 1.4);
  outline(kit, 0.45, -1.75, 1.1, 0.6);
  outline(kit, 2.6, 1.4, 1.05, 1.05);
  outline(kit, 2.75, -2.3, 0.6, 0.45);
  for (let i = 0; i < 6; i++)
    kit.box([0.12 + (i % 3) * 0.05, 0.008, 0.07], SILK, [1.5 + i * 0.24, TOP, 2.05]);
  return kit.build('base');
}

function outline(kit: Kit, x: number, z: number, w: number, d: number): void {
  for (const side of [-1, 1]) {
    kit.box([w, 0.008, 0.025], SILK, [x, TOP + 0.002, z + (side * d) / 2]);
    kit.box([0.025, 0.008, d], SILK, [x + (side * w) / 2, TOP + 0.002, z]);
  }
}

function processor(kit: Kit): THREE.Group {
  kit.box([1.7, 0.1, 1.7], 0x1f4d3c, [0, 0.09, 0], 'matte', 0.03);
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < 6; j++) {
      kit.add(
        new THREE.SphereGeometry(0.055, 6, 4),
        METAL,
        [-0.65 + i * 0.26, 0.04, -0.65 + j * 0.26],
        'metal',
      );
    }
  }
  kit.box([0.62, 0.05, 0.62], 0x5a6da8, [0, 0.165, 0], 'metal');
  for (let i = 0; i < 9; i++) {
    for (const side of [-1, 1]) {
      kit.box([0.04, 0.015, 0.07], GOLD, [-0.26 + i * 0.065, 0.148, side * 0.37], 'metal');
      kit.box([0.07, 0.015, 0.04], GOLD, [side * 0.37, 0.148, -0.26 + i * 0.065], 'metal');
    }
  }
  const part = kit.build('processor');
  // Il coperchio si solleva da solo nella vista esplosa e scopre il cuore di silicio.
  kit.box([1.3, 0.18, 1.3], 0x9aa6b8, [0, 0.24, 0], 'metal', 0.06);
  kit.box([0.95, 0.02, 0.95], 0xb6c0cf, [0, 0.335, 0], 'metal');
  kit.cylinder(0.06, 0.02, CHIP, [-0.45, 0.34, 0.45]);
  const lid = kit.build('coperchio');
  lid.userData.explode = [0, 1 * S, 0];
  part.add(lid);
  return part;
}

function memory(kit: Kit): THREE.Group {
  for (const z of [-0.33, 0.33]) {
    kit.box([1.1, 0.2, 0.46], CHIP, [0, 0.14, z], 'matte', 0.03);
    kit.cylinder(0.04, 0.02, 0x8b93a6, [-0.4, 0.245, z + 0.1], 'matte', 8);
    kit.box([0.5, 0.008, 0.06], 0x8b93a6, [0.08, 0.242, z]);
    for (let i = 0; i < 8; i++) {
      for (const side of [-1, 1]) {
        kit.box([0.06, 0.04, 0.09], METAL, [-0.42 + i * 0.12, 0.05, z + side * 0.27], 'metal');
      }
    }
  }
  return kit.build('memory');
}

function pins(kit: Kit): THREE.Group {
  kit.box([4.4, 0.22, 0.6], 0x151a23, [0, 0.11, 0], 'matte', 0.04);
  for (let i = 0; i < 12; i++) {
    const x = -2.0 + i * 0.364;
    for (const z of [-0.15, 0.15]) {
      kit.box([0.09, 0.68, 0.09], GOLD, [x, 0.4, z], 'metal', 0.02);
    }
  }
  return kit.build('pins');
}

function power(kit: Kit): THREE.Group {
  kit.box([1, 0.66, 0.85], CHIP, [0, 0.33, 0.12], 'matte', 0.08);
  // Bocca tonda rivolta all'esterno della scheda, con il perno al centro.
  const mouth = (radius: number, depth: number, color: number, z: number, finish: 'matte' | 'metal') =>
    kit.add(
      new THREE.CylinderGeometry(radius, radius, depth, 20).rotateX(Math.PI / 2),
      color,
      [0, 0.36, z],
      finish,
    );
  mouth(0.3, 0.3, 0x2b3242, -0.42, 'matte');
  mouth(0.22, 0.02, 0x05070b, -0.575, 'matte');
  mouth(0.07, 0.2, METAL, -0.52, 'metal');
  kit.add(new THREE.TorusGeometry(0.26, 0.04, 6, 24), METAL, [0, 0.36, -0.57], 'metal');
  for (const x of [-0.3, 0.3]) kit.box([0.14, 0.1, 0.1], METAL, [x, 0.04, 0.55], 'metal');
  return kit.build('power');
}

function regulator(kit: Kit): THREE.Group {
  kit.box([0.62, 0.24, 0.5], CHIP, [0, 0.14, 0.05], 'matte', 0.03);
  kit.box([0.5, 0.08, 0.34], METAL, [0, 0.07, -0.33], 'metal');
  for (const x of [-0.18, 0, 0.18]) kit.box([0.08, 0.05, 0.22], METAL, [x, 0.04, 0.4], 'metal');
  for (const z of [-0.2, 0.35]) {
    kit.cylinder(0.22, 0.5, 0x2a3f8f, [0.68, 0.27, z]);
    kit.cylinder(0.2, 0.04, METAL, [0.68, 0.53, z], 'metal');
    kit.box([0.1, 0.46, 0.02], SILK, [0.68, 0.27, z + 0.215]);
  }
  return kit.build('regulator');
}

function dataPort(kit: Kit): THREE.Group {
  const [w, h, d] = [1.15, 0.62, 1.3];
  kit.box([w, 0.08, d], METAL, [0, 0.04, 0], 'metal', 0.02);
  kit.box([w, 0.08, d], METAL, [0, h - 0.04, 0], 'metal', 0.02);
  for (const side of [-1, 1]) kit.box([w, h - 0.14, 0.08], METAL, [0, h / 2, side * (d / 2 - 0.04)], 'metal');
  kit.box([0.1, h - 0.1, d - 0.12], 0x8792a3, [w / 2 - 0.05, h / 2, 0], 'metal');
  kit.box([0.85, 0.14, 0.9], 0x2463b0, [-0.02, 0.26, 0]);
  for (let i = 0; i < 4; i++) kit.box([0.55, 0.02, 0.1], GOLD, [-0.16, 0.34, -0.3 + i * 0.2], 'metal');
  // Due finestrelle sul guscio: si capisce dall'alto che è una presa.
  for (const z of [-0.3, 0.3]) kit.box([0.34, 0.02, 0.24], 0x39445a, [-0.22, h, z]);
  return kit.build('data-port');
}

function clock(kit: Kit): THREE.Group {
  kit.box([1, 0.05, 0.5], 0xd9d2c0, [0, 0.025, 0]);
  const can = new THREE.CapsuleGeometry(0.19, 0.48, 4, 16).rotateZ(Math.PI / 2);
  can.scale(1, 0.75, 1);
  kit.add(can, METAL, [0, 0.19, 0], 'metal');
  return kit.build('clock');
}

function statusLight(kit: Kit): THREE.Group {
  kit.box([0.42, 0.1, 0.28], 0xe9edf2, [0, 0.05, 0], 'matte', 0.02);
  for (const x of [-0.24, 0.24]) kit.box([0.08, 0.07, 0.2], METAL, [x, 0.035, 0], 'metal');
  kit.add(
    new THREE.SphereGeometry(0.12, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2),
    0x6dffa4,
    [0, 0.1, 0],
    'glow',
  );
  return kit.build('status-light');
}

function button(kit: Kit): THREE.Group {
  kit.box([0.8, 0.2, 0.8], METAL, [0, 0.12, 0], 'metal', 0.05);
  for (const x of [-0.46, 0.46]) {
    for (const z of [-0.24, 0.24]) kit.box([0.14, 0.06, 0.1], METAL, [x, 0.04, z], 'metal');
  }
  for (const x of [-0.28, 0.28]) {
    for (const z of [-0.28, 0.28]) kit.cylinder(0.05, 0.03, CHIP, [x, 0.23, z], 'matte', 8);
  }
  kit.cylinder(0.24, 0.22, 0xd9485f, [0, 0.33, 0]);
  kit.cylinder(0.19, 0.04, 0xf0687c, [0, 0.45, 0]);
  return kit.build('button');
}

interface Placement {
  make: (kit: Kit) => THREE.Group;
  /** Posizione montata sul piano della scheda, in unità di disegno. */
  at: readonly [x: number, z: number];
  /** Spostamento consigliato per la vista esplosa, in unità di disegno. */
  explode: readonly [number, number, number];
}

const PARTS: Record<string, Placement> = {
  base: { make: base, at: [0, 0], explode: [0, 0, 0] },
  processor: { make: processor, at: [0, 0], explode: [0, 2.1, 0] },
  memory: { make: memory, at: [1.9, -0.15], explode: [0.9, 1.4, 0] },
  pins: { make: pins, at: [0.1, 2.45], explode: [0, 1, 0.9] },
  power: { make: power, at: [-2.55, -2.3], explode: [-0.8, 1.3, -0.8] },
  regulator: { make: regulator, at: [-1.45, -1.45], explode: [-0.3, 2.5, -0.5] },
  'data-port': { make: dataPort, at: [-3.05, 0.5], explode: [-1.2, 1.5, 0.2] },
  clock: { make: clock, at: [0.45, -1.75], explode: [0.1, 2.9, -1] },
  'status-light': { make: statusLight, at: [2.75, -2.3], explode: [0.8, 2.1, -0.6] },
  button: { make: button, at: [2.6, 1.4], explode: [0.9, 1.5, 0.6] },
};

export default function electronicsBoard(): THREE.Object3D {
  const root = new THREE.Group();
  root.name = 'electronics-board';
  const kit = createKit(S);
  for (const [id, { make, at, explode }] of Object.entries(PARTS)) {
    const part = make(kit);
    part.position.set(at[0] * S, id === 'base' ? 0 : TOP * S, at[1] * S);
    // Valori da copiare nella definizione dell'oggetto (`explode`, in metri).
    part.userData.explode = explode.map((value) => Math.round(value * S * 1000) / 1000);
    root.add(part);
  }
  return root;
}
