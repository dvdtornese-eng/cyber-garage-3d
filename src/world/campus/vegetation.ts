import {
  Color,
  CylinderGeometry,
  IcosahedronGeometry,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  type BufferGeometry,
  type Group,
} from 'three';
import { layout } from '../../content/areas/campus';
import { withSurfaces } from '../../rendering/surfaces';
import { C, merge, paint, random } from './kit';

/** x, z, scala, quota. */
type Spot = readonly [number, number, number, number?];

const trunk = () => paint(new CylinderGeometry(0.14, 0.24, 1.8, 6).translate(0, 0.9, 0), C.woodDark);
const blob = (r: number, x: number, y: number, z: number, color: string, detail = 1) =>
  paint(new IcosahedronGeometry(r, detail).translate(x, y, z), color);

function instances(
  world: Group,
  geometry: BufferGeometry,
  material: MeshStandardMaterial,
  spots: readonly Spot[],
  seed: number,
  colors: readonly string[] = ['#ffffff'],
): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, spots.length);
  const dummy = new Object3D();
  const color = new Color();
  const rand = random(seed);
  spots.forEach(([x, z, s, y = 0], i) => {
    dummy.position.set(x, y, z);
    dummy.rotation.y = rand() * Math.PI * 2;
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, color.set(colors[i % colors.length]!));
  });
  mesh.computeBoundingSphere();
  mesh.receiveShadow = true;
  world.add(mesh);
  return mesh;
}

export function buildVegetation(world: Group): void {
  const material = withSurfaces(new MeshStandardMaterial({ vertexColors: true, flatShading: true }));
  const rand = random(11);

  const round = merge([
    trunk(),
    blob(1.25, 0, 2.7, 0, C.leaf),
    blob(0.85, 0.75, 2.35, 0.3, C.leafLight),
    blob(0.8, -0.7, 2.5, -0.35, C.leaf),
    blob(0.75, 0.1, 3.6, -0.1, C.leafLight),
  ]);
  const tall = merge([
    trunk(),
    blob(0.95, 0, 2.2, 0, '#3f8a4a'),
    blob(0.78, 0.05, 3.2, 0.05, '#4f9a4c'),
    blob(0.52, 0, 4.05, 0, C.leaf),
  ]);
  const inside: Spot[] = layout.trees.map(([x, z, s]) => [x, z, s]);
  // Fuori dai confini: un anello rado di alberi che chiude la vista.
  const outside: Spot[] = [];
  while (outside.length < 34) {
    const x = (rand() - 0.5) * 110;
    const z = (rand() - 0.5) * 110;
    if (Math.max(Math.abs(x), Math.abs(z)) < 32 || (Math.abs(x) < 17 && z < 0)) continue;
    outside.push([x, z, 1 + rand() * 0.6]);
  }
  const tint = ['#ffffff', '#f2ffe0', '#fff3d6', '#e4f4e4'];
  instances(
    world,
    round,
    material,
    inside.filter((_, i) => i % 3 !== 0),
    1,
    tint,
  ).castShadow = true;
  instances(
    world,
    tall,
    material,
    inside.filter((_, i) => i % 3 === 0),
    2,
    tint,
  ).castShadow = true;
  instances(world, round.clone(), material, outside, 3, tint);

  // Arbusti nelle fioriere, ai piedi dei muretti e sparsi nei prati.
  const shrubs: Spot[] = [];
  const flowers: Spot[] = [];
  for (const [x, z, w, d] of layout.planters) {
    for (let dx = -w / 2 + 0.6; dx <= w / 2 - 0.5; dx += 1)
      shrubs.push([x + dx, z + (rand() - 0.5) * 0.2, 0.75 + rand() * 0.3, 0.55]);
    for (let i = 0; i < w * 4; i++)
      flowers.push([
        x + (rand() - 0.5) * (w - 0.5),
        z + (i % 2 ? 1 : -1) * (d / 2 - 0.3),
        0.8 + rand() * 0.5,
        0.66,
      ]);
  }
  for (const [x, z, , d] of layout.walls)
    for (let dz = -d / 2 + 0.7; dz < d / 2; dz += 1.7)
      shrubs.push([x + Math.sign(x) * 0.8, z + dz, 0.9 + rand() * 0.4]);
  for (let i = 0; i < 40; i++) {
    const side = i % 2 ? -1 : 1;
    shrubs.push([side * (21 + rand() * 9), (rand() - 0.5) * 58, 0.8 + rand() * 0.8]);
  }
  // Aiuole fiorite nei prati.
  for (const [cx, cz] of [
    [19.5, -15],
    [20, 3],
    [19.5, 15],
    [-22.5, -13],
    [-22.5, 4],
    [-22, 16],
    [-13, 19],
    [14, 19],
  ] as const) {
    shrubs.push([cx, cz, 0.7]);
    for (let i = 0; i < 26; i++) {
      const a = rand() * Math.PI * 2;
      const r = 0.45 + rand() * 1.1;
      flowers.push([cx + Math.sin(a) * r, cz + Math.cos(a) * r, 0.9 + rand() * 0.6, 0.12]);
    }
  }
  const shrub = merge([
    blob(0.45, 0, 0.28, 0, C.leaf, 0),
    blob(0.33, 0.35, 0.2, 0.1, C.leafLight, 0),
    blob(0.3, -0.32, 0.2, -0.08, C.leafLight, 0),
  ]);
  instances(world, shrub, material, shrubs, 4, tint);
  instances(world, blob(0.11, 0, 0, 0, '#ffffff', 0), material, flowers, 5, [
    '#ff8a5c',
    '#ffd24d',
    '#f7f2ff',
    '#c58cf0',
    '#ff6f91',
  ]);
}
