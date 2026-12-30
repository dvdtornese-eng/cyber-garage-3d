// La breadboard: piastra di ABS con i fori quadri veri (svasati), le lamelle di contatto sul fondo,
// il solco centrale, le file di alimentazione (solo decorative) e le scritte.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createKit } from '../../explorer/kit';
import { grain } from '../../explorer/textures';
import { COLUMNS, columnZ, HOLES, ROWS, rowX, terminalPoint, TOP } from './layout';
import { decal, groundShadow, roundedPath, type Print } from './surfaces';

export const BOARD_SIZE = { width: 6.6, depth: 5.8 } as const;
const PLASTIC = 0xc4c2b8;
/** Spessore della piastra forata, smussi compresi. */
const PLATE = 0.22;
const BEVEL = 0.028;
const HOLE = 0.2;
const CHANNEL = { width: 5.7, depth: 0.36 } as const;
const RAIL_Z = 2.53;
const STRIPE_Z = 2.76;

/** I fori delle file di alimentazione: si vedono, ma non fanno parte del circuito. */
const RAIL_HOLES: readonly (readonly [number, number])[] = [-RAIL_Z, RAIL_Z].flatMap((z) =>
  Array.from({ length: ROWS }, (_, i) => [rowX(i + 1), z] as const),
);

const HOLE_PLACES: readonly (readonly [number, number])[] = [
  ...HOLES.map((hole) => {
    const [x, , z] = terminalPoint(hole);
    return [x, z] as const;
  }),
  ...RAIL_HOLES,
];

function plate(): THREE.Mesh {
  const { width, depth } = BOARD_SIZE;
  const shape = roundedPath(new THREE.Shape(), width - BEVEL * 2, depth - BEVEL * 2, 0.09);
  // Nella forma piana la y diventa -z dopo la rotazione.
  for (const [x, z] of HOLE_PLACES) {
    shape.holes.push(roundedPath(new THREE.Path(), HOLE, HOLE, 0, x, -z));
  }
  shape.holes.push(roundedPath(new THREE.Path(), CHANNEL.width, CHANNEL.depth, 0.04));
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: PLATE - BEVEL * 2,
    bevelEnabled: true,
    bevelThickness: BEVEL,
    bevelSize: BEVEL,
    bevelSegments: 2,
    curveSegments: 3,
  }).rotateX(-Math.PI / 2);
  geometry.translate(0, TOP - PLATE + BEVEL, 0);

  // Dentro fori e solco la luce arriva meno: si scurisce in proporzione alla profondità.
  const position = geometry.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const inside = Math.abs(x) < width / 2 - 0.12 && Math.abs(z) < depth / 2 - 0.12;
    const deep = THREE.MathUtils.clamp((TOP - y) / PLATE, 0, 1);
    let shade = 1;
    if (inside && deep > 0.01) {
      shade = Math.abs(z) < CHANNEL.depth ? 0.72 - deep * 0.3 : 0.42 - deep * 0.36;
    }
    colors.set([shade, shade, shade], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const fine = grain(4);
  fine.repeat.set(0.9, 0.9);
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshPhysicalMaterial({
      color: PLASTIC,
      vertexColors: true,
      roughness: 0.55,
      roughnessMap: fine,
      bumpMap: fine,
      bumpScale: 0.12,
      clearcoat: 0.25,
      clearcoatRoughness: 0.45,
    }),
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.name = 'piastra';
  return mesh;
}

/** Due lamelle di metallo per foro, poco sotto il bordo: luccicano quando le guardi. */
function contacts(): THREE.InstancedMesh {
  const blades = [-1, 1].map((side) =>
    new THREE.BoxGeometry(0.02, 0.09, 0.1).rotateZ(side * 0.24).translate(side * 0.046, 0, 0),
  );
  const geometry = mergeGeometries(blades)!;
  blades.forEach((blade) => blade.dispose());
  const mesh = new THREE.InstancedMesh(
    geometry,
    new THREE.MeshStandardMaterial({ color: 0xe9d9b0, metalness: 1, roughness: 0.3, envMapIntensity: 1.5 }),
    HOLE_PLACES.length,
  );
  const matrix = new THREE.Matrix4();
  HOLE_PLACES.forEach(([x, z], i) => mesh.setMatrixAt(i, matrix.makeTranslation(x, TOP - 0.135, z)));
  mesh.computeBoundingSphere();
  mesh.name = 'contatti';
  return mesh;
}

function writing({ paint, scale, px, pz }: Print): void {
  const ink = '#4b5262';
  paint.fillStyle = ink;
  paint.font = `600 ${scale * 0.19}px system-ui, sans-serif`;
  for (let row = 1; row <= ROWS; row++) {
    for (const z of [-2.31, 2.31]) paint.fillText(String(row), px(rowX(row)), pz(z));
  }
  [...COLUMNS].forEach((letter, column) => {
    for (const x of [rowX(1) - 0.42, rowX(ROWS) + 0.42]) {
      paint.fillText(letter.toUpperCase(), px(x), pz(columnZ(column)));
    }
  });
  // Strisce e segni delle file di alimentazione: rosso il +, blu il −.
  for (const [z, color, sign] of [
    [-STRIPE_Z, '#c73b46', '+'],
    [STRIPE_Z, '#2f62b8', '−'],
  ] as const) {
    paint.fillStyle = color;
    paint.fillRect(px(-2.75), pz(z) - scale * 0.018, scale * 5.5, scale * 0.036);
    paint.font = `bold ${scale * 0.24}px system-ui, sans-serif`;
    for (const x of [-3.02, 3.02]) paint.fillText(sign, px(x), pz(z + (z < 0 ? 0.14 : -0.14)));
  }
}

export function createBreadboard(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'breadboard';
  const { width, depth } = BOARD_SIZE;
  group.add(plate(), contacts());

  const kit = createKit();
  const floor = TOP - PLATE;
  // Fondo, con il biadesivo sotto.
  kit.box([width, floor - 0.035, depth], PLASTIC, [0, 0.035 + (floor - 0.035) / 2, 0], 'matte', 0.035);
  kit.box([width - 0.12, 0.04, depth - 0.12], 0xc9a15a, [0, 0.02, 0]);
  // Il buio in fondo ai fori.
  for (const side of [-1, 1]) {
    kit.box([width - 0.35, 0.004, 2.5], 0x22211f, [0, floor + 0.002, side * 1.48]);
  }
  kit.box([CHANNEL.width, 0.07, CHANNEL.depth + 0.1], 0xb9b4a6, [0, floor + 0.035, 0]);
  // Gli incastri sui fianchi, per unire due breadboard.
  for (const z of [-1.7, 0, 1.7]) {
    kit.box([0.11, 0.24, 0.3], PLASTIC, [-width / 2 - 0.04, 0.2, z], 'matte', 0.03);
    kit.box([0.012, 0.3, 0.34], 0x8f8a7e, [width / 2 + 0.001, 0.2, z]);
  }
  group.add(kit.build('corpo'));

  const face = decal(width, depth, 150, writing);
  if (face) {
    face.position.y = TOP + 0.002;
    group.add(face);
  }
  group.add(groundShadow(width + 0.7, depth + 0.6, 0.12, 0.003, 0.08, 0.6));
  return group;
}
