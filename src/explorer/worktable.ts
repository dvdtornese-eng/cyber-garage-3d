// Il banco da lavoro attorno al soggetto: assi di legno usate, tappetino con la quadrettatura e tre
// attrezzi veri. Le misure sono in "raggi del soggetto" e il piano del tappetino è a y = 0.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { contactShadow, createKit, type Detail, type Kit } from './kit';
import { grain, grayTexture, wood } from './textures';

/** Numeri ripetibili: il tavolo ha gli stessi segni a ogni visita. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

/** Sfuma ai bordi: il piano del tavolo sparisce nello sfondo senza un taglio netto. */
function fade(): THREE.DataTexture {
  return grayTexture(64, (u, v) => (1 - Math.hypot(u - 0.5, v - 0.5) * 2) * 2.2);
}

const SPAN = 14;

/** Assi larghe, ognuna con il suo tono, le sue venature e una giunta in un punto diverso. */
function planks(detail: Detail): THREE.Mesh {
  const random = seeded(11);
  const pieces: THREE.BufferGeometry[] = [];
  const width = 0.92;
  const color = new THREE.Color();
  for (let z = -SPAN / 2 + width / 2; z < SPAN / 2; z += width) {
    const joint = (random() - 0.5) * SPAN * 0.55;
    for (const [from, to] of [
      [-SPAN / 2, joint],
      [joint, SPAN / 2],
    ] as const) {
      const length = to - from - 0.007;
      const geometry = new THREE.BoxGeometry(length, 0.05, width - 0.007).toNonIndexed();
      // Ogni asse prende un pezzo diverso della venatura, a volte girato.
      const uv = geometry.getAttribute('uv');
      const [du, dv] = [random(), random()];
      const flip = random() > 0.5 ? -1 : 1;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, ((uv.getX(i) * length) / 5.5) * flip + du, (uv.getY(i) * width) / 2.6 + dv);
      }
      geometry.translate((from + to) / 2, 0, z);
      color
        .set(0x9c6b41)
        .offsetHSL((random() - 0.5) * 0.02, (random() - 0.5) * 0.08, (random() - 0.5) * 0.07);
      const position = geometry.getAttribute('position');
      const colors = new Float32Array(position.count * 3);
      const edge = new Float32Array(position.count * 2);
      for (let i = 0; i < position.count; i++) {
        color.toArray(colors, i * 3);
        edge.set([position.getX(i) / SPAN + 0.5, position.getZ(i) / SPAN + 0.5], i * 2);
      }
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geometry.setAttribute('uv1', new THREE.BufferAttribute(edge, 2));
      pieces.push(geometry);
    }
  }
  const geometry = mergeGeometries(pieces)!;
  pieces.forEach((piece) => piece.dispose());
  const figure = wood(2, detail === 'high' ? 1024 : 256);
  if (detail === 'low') figure.anisotropy = 1;
  let material: THREE.Material;
  if (detail === 'high') {
    const alphaMap = fade();
    alphaMap.channel = 1;
    material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: figure,
      bumpMap: figure,
      bumpScale: 0.35,
      roughness: 0.55,
      transparent: true,
      alphaMap,
    });
  } else {
    // Il piano riempie lo schermo: senza scheda grafica un materiale senza luci costa molto meno.
    material = new THREE.MeshBasicMaterial({ vertexColors: true, map: figure });
  }
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = -0.085;
  mesh.renderOrder = -3;
  mesh.receiveShadow = true;
  return mesh;
}

/** Graffi, qualche macchia e il segno tondo di una tazza. */
function wear(): THREE.Mesh {
  const size = 512;
  const random = seeded(5);
  const marks = new Uint8Array(size * size);
  const dot = (x: number, y: number, value: number) => {
    const [ix, iy] = [Math.round(x), Math.round(y)];
    if (ix < 0 || iy < 0 || ix >= size || iy >= size) return;
    marks[iy * size + ix] = Math.max(marks[iy * size + ix]!, value);
  };
  for (let i = 0; i < 260; i++) {
    let [x, y] = [random() * size, random() * size];
    const angle = (random() - 0.5) * 0.9;
    const length = 4 + random() * random() * 60;
    const value = 40 + random() * 130;
    for (let step = 0; step < length; step++) {
      dot(x, y, value);
      x += Math.cos(angle);
      y += Math.sin(angle);
    }
  }
  for (const [cx, cy, radius] of [
    [0.16, 0.6, 17],
    [0.86, 0.3, 15],
  ] as const) {
    for (let a = 0; a < Math.PI * 1.7; a += 0.02) {
      for (let thick = 0; thick < 3; thick++) {
        dot(cx * size + Math.cos(a) * (radius + thick), cy * size + Math.sin(a) * (radius + thick), 90);
      }
    }
  }
  const data = new Uint8Array(size * size * 4);
  marks.forEach((value, i) => data.set([value, value, value, 255], i * 4));
  const alphaMap = new THREE.DataTexture(data, size, size);
  alphaMap.magFilter = alphaMap.minFilter = THREE.LinearFilter;
  alphaMap.needsUpdate = true;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0x1a0f07,
      alphaMap,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
  );
  mesh.position.y = -0.059;
  mesh.renderOrder = -2;
  return mesh;
}

function roundedRect<T extends THREE.Path>(path: T, w: number, d: number, r: number): T {
  path.moveTo(-w + r, -d);
  path.lineTo(w - r, -d);
  path.quadraticCurveTo(w, -d, w, -d + r);
  path.lineTo(w, d - r);
  path.quadraticCurveTo(w, d, w - r, d);
  path.lineTo(-w + r, d);
  path.quadraticCurveTo(-w, d, -w, d - r);
  path.lineTo(-w, -d + r);
  path.quadraticCurveTo(-w, -d, -w + r, -d);
  return path;
}

/** Lastra con gli angoli tondi e il bordo smussato, appoggiata a y = 0. */
function slab(shape: THREE.Shape, height: number, bevel: number): THREE.BufferGeometry {
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: height - bevel * 2,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelOffset: -bevel,
    bevelSegments: 3,
    curveSegments: 10,
  }).rotateX(-Math.PI / 2);
  return geometry.translate(0, bevel, 0);
}

/** Quadrettatura stampata, con i segni dell'uso. */
function matTexture(): THREE.DataTexture {
  const random = seeded(23);
  const size = 512;
  const scratches = new Float32Array(size * size);
  for (let i = 0; i < 90; i++) {
    let [x, y] = [random() * size, random() * size];
    const angle = random() * Math.PI;
    for (let step = 0; step < 6 + random() * 36; step++) {
      const [ix, iy] = [((Math.round(x) % size) + size) % size, ((Math.round(y) % size) + size) % size];
      scratches[iy * size + ix] = 0.05 + random() * 0.08;
      x += Math.cos(angle);
      y += Math.sin(angle);
    }
  }
  const texture = grayTexture(size, (u, v) => {
    const line = (value: number, count: number, width: number) => {
      const at = (value * count) % 1;
      return at < width || at > 1 - width;
    };
    const worn = scratches[Math.floor(v * size) * size + Math.floor(u * size)]!;
    if (line(u, 4, 0.008) || line(v, 4, 0.008)) return 0.98;
    if (line(u, 20, 0.02) || line(v, 20, 0.02)) return 0.86 + worn;
    return 0.74 + worn;
  });
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function mat(detail: Detail): THREE.Mesh {
  const squares = matTexture();
  squares.repeat.set(0.62, 0.62);
  const rubber = detail === 'high' ? grain(9) : null;
  rubber?.repeat.set(5, 5);
  const mesh = new THREE.Mesh(
    slab(roundedRect(new THREE.Shape(), 1.62, 1.28, 0.14), 0.06, 0.014),
    detail === 'high'
      ? new THREE.MeshStandardMaterial({
          color: 0x55524a,
          map: squares,
          roughness: 0.82,
          ...(rubber ? { bumpMap: rubber, bumpScale: 0.004, roughnessMap: rubber } : {}),
        })
      : new THREE.MeshBasicMaterial({ color: 0x66625a, map: squares }),
  );
  mesh.position.y = -0.06;
  mesh.receiveShadow = true;
  return mesh;
}

/** Cacciavite: manico sagomato con le impugnature in gomma, ghiera, stelo cromato e punta piatta. */
function screwdriver(kit: Kit): void {
  kit.place(
    new THREE.Matrix4().compose(
      new THREE.Vector3(1.8, 0.096, -0.55),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0.35)),
      new THREE.Vector3(1, 1, 1),
    ),
  );
  kit.lathe(
    [
      [0, 0],
      [0.05, 0.004],
      [0.072, 0.02],
      [0.076, 0.05],
      [0.062, 0.075],
      [0.078, 0.11],
      [0.092, 0.2],
      [0.09, 0.3],
      [0.074, 0.4],
      [0.062, 0.45],
      [0.078, 0.49],
      [0.08, 0.52],
      [0.05, 0.545],
      [0, 0.545],
    ],
    0xe2700f,
    [0, 0, 0],
    'gloss',
    32,
  );
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const [x, z] = [Math.cos(angle) * 0.084, Math.sin(angle) * 0.084];
    kit.add(new THREE.CapsuleGeometry(0.017, 0.17, 3, 8), 0x1b1a18, [x, 0.24, z], 'rubber');
  }
  kit.cylinder(0.046, 0.05, 0xc9ced6, [0, 0.565, 0], 'brushed', 32);
  kit.cylinder(0.024, 0.52, 0xe6eaef, [0, 0.85, 0], 'metal', 20);
  // La punta si schiaccia a scalpello.
  const tip = new THREE.CylinderGeometry(0.021, 0.025, 0.11, 16).scale(1.45, 1, 0.3);
  kit.add(tip, 0x9ba2ab, [0, 1.155, 0], 'brushed');
  kit.place(null);
}

/** Due lame d'acciaio che si stringono verso la punta, unite in coda. */
function tweezers(kit: Kit): void {
  for (const side of [-1, 1]) {
    const blade = new THREE.Shape([
      new THREE.Vector2(side * 0.012, -0.55),
      new THREE.Vector2(side * 0.07, -0.18),
      new THREE.Vector2(side * 0.1, 0.1),
      new THREE.Vector2(side * 0.028, 0.5),
      new THREE.Vector2(0, 0.52),
      new THREE.Vector2(side * 0.006, 0.42),
      new THREE.Vector2(side * 0.062, 0.08),
      new THREE.Vector2(side * 0.04, -0.2),
      new THREE.Vector2(side * 0.002, -0.55),
    ]);
    kit.add(slab(blade, 0.028, 0.008), 0xbfc6ce, [-1.82, 0.004, 0.2], 'brushed');
  }
  kit.box([0.022, 0.03, 0.12], 0x9aa2ab, [-1.82, 0.018, -0.28], 'brushed', 0.008);
}

/** Rocchetto di stagno: flange bombate, filo avvolto spira per spira, etichetta e capo libero. */
function spool(kit: Kit): void {
  const detail = kit.detail;
  const [x, z] = [-1.55, -1.05];
  const flange = [
    [0.055, 0],
    [0.235, 0],
    [0.255, 0.012],
    [0.255, 0.028],
    [0.24, 0.04],
    [0.215, 0.032],
    [0.09, 0.032],
    [0.075, 0.042],
    [0.055, 0.04],
  ] as const;
  kit.lathe(flange, 0x25221e, [x, 0.001, z], 'gloss', 48);
  kit.lathe(flange, 0x25221e, [x, 0.285, z], 'gloss', 48);
  kit.cylinder(0.13, 0.26, 0x1a1815, [x, 0.16, z], 'matte', 32);
  const turns = detail === 'high' ? 17 : 9;
  for (let layer = 0; layer < 2; layer++) {
    for (let i = 0; i < turns - layer; i++) {
      const loop = new THREE.TorusGeometry(
        0.165 + layer * 0.018,
        0.118 / turns,
        detail === 'high' ? 6 : 4,
        detail === 'high' ? 48 : 24,
      ).rotateX(Math.PI / 2);
      // Spire non perfette: ognuna pende un filo dalla sua parte.
      loop.rotateZ(Math.sin(i * 2.7 + layer) * 0.014);
      kit.add(loop, 0xc9d0d8, [x, 0.05 + ((i + layer * 0.5) * 0.228) / turns, z], 'metal');
    }
  }
  kit.cylinder(0.14, 0.004, 0xd9a21c, [x, 0.3275, z], 'matte', 40);
  kit.cylinder(0.052, 0.012, 0x0d0c0a, [x, 0.33, z], 'matte', 24);
  kit.tube(
    [
      [x + 0.165, 0.2, z],
      [x + 0.3, 0.1, z + 0.02],
      [x + 0.4, 0.012, z + 0.14],
      [x + 0.34, 0.012, z + 0.3],
      [x + 0.42, 0.012, z + 0.44],
    ],
    0.009,
    0xd7dde4,
    'metal',
  );
}

/** Ciotola d'acciaio per le viti, con le viti vere: testa a croce e gambo filettato. */
function screws(kit: Kit): void {
  const [x, z] = [1.45, -1.27];
  const wall = roundedRect(new THREE.Shape(), 0.37, 0.25, 0.1);
  wall.holes.push(roundedRect(new THREE.Path(), 0.33, 0.21, 0.07));
  kit.add(slab(wall, 0.1, 0.014), 0xaab0b8, [x, 0.012, z], 'brushed');
  kit.add(
    slab(roundedRect(new THREE.Shape(), 0.36, 0.24, 0.09), 0.02, 0.005),
    0x8f959d,
    [x, 0, z],
    'brushed',
  );
  const random = seeded(31);
  const thread: [number, number][] = [[0, 0]];
  for (let i = 0; i < 7; i++) thread.push([0.0085, 0.008 + i * 0.009], [0.012, 0.012 + i * 0.009]);
  thread.push([0.009, 0.072], [0.028, 0.074], [0.026, 0.088], [0.016, 0.094], [0, 0.095]);
  for (let i = 0; i < 16; i++) {
    const lying = random() > 0.3;
    const turn = new THREE.Euler(lying ? Math.PI / 2 : 0, 0, random() * Math.PI * 2);
    kit.place(
      new THREE.Matrix4().compose(
        new THREE.Vector3(x + (random() - 0.5) * 0.54, lying ? 0.05 : 0.068, z + (random() - 0.5) * 0.32),
        new THREE.Quaternion().setFromEuler(turn),
        new THREE.Vector3(1, 1, 1),
      ),
    );
    kit.lathe(thread, 0xc4cad1, [0, -0.047, 0], 'metal', 14);
    kit.box([0.028, 0.006, 0.006], 0x2a2d31, [0, 0.048, 0], 'metal', 0);
    kit.box([0.006, 0.006, 0.028], 0x2a2d31, [0, 0.048, 0], 'metal', 0);
  }
  kit.place(null);
}

/** Tutte le ombre di contatto degli attrezzi in un disegno solo. */
function shadows(places: ReadonlyArray<readonly [number, number, number, number]>): THREE.Mesh {
  const [first, ...others] = places.map(([width, depth, x, z]) => {
    const mesh = contactShadow(width, depth, 0.003, 0.55);
    mesh.geometry.translate(x, 0, z);
    return mesh;
  });
  const geometry = mergeGeometries([first!, ...others].map((mesh) => mesh.geometry))!;
  for (const mesh of [first!, ...others]) mesh.geometry.dispose();
  for (const mesh of others) {
    const material = mesh.material as THREE.MeshBasicMaterial;
    material.map?.dispose();
    material.dispose();
  }
  first!.geometry = geometry;
  return first!;
}

export function createWorktable(detail: Detail): THREE.Group {
  const group = new THREE.Group();
  group.name = 'banco-da-lavoro';
  // Un kit solo per tutti gli attrezzi: si disegna una volta per finitura.
  const kit = createKit(1, detail);
  screwdriver(kit);
  tweezers(kit);
  spool(kit);
  screws(kit);
  group.add(
    planks(detail),
    ...(detail === 'high' ? [wear()] : []),
    mat(detail),
    kit.build('attrezzi'),
    shadows([
      [0.75, 0.75, -1.55, -1.05],
      [1, 0.75, 1.45, -1.27],
      [0.3, 1.2, -1.82, 0.2],
    ]),
  );
  // Il mouse non tocca il banco.
  group.traverse((node) => (node.raycast = () => {}));
  return group;
}
