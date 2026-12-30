import {
  DoubleSide,
  DynamicDrawUsage,
  IcosahedronGeometry,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  TorusGeometry,
  type Group,
} from 'three';
import { layout } from '../../content/areas/campus';
import { Batch, C, canvasTexture } from './kit';

export function buildFurniture(solid: Batch, glow: Batch): void {
  for (const [x, z] of layout.benches) {
    const back = Math.sign(x); // schienale verso l'esterno: chi siede guarda il viale
    for (const dx of [-0.2, 0, 0.2]) solid.box(0.17, 0.07, 2.1, C.wood, x + dx, 0.48, z);
    for (const y of [0.72, 0.93]) solid.box(0.07, 0.16, 2.1, C.wood, x + back * 0.33, y, z);
    for (const dz of [-0.85, 0.85]) {
      solid.box(0.62, 0.45, 0.1, C.dark, x, 0.22, z + dz);
      solid.box(0.07, 0.6, 0.1, C.dark, x + back * 0.33, 0.75, z + dz);
    }
  }

  for (const [x, z] of layout.posts) {
    const out = Math.sign(x);
    solid.cylinder(0.18, 0.22, 0.3, C.dark, x, 0.15, z, 8);
    solid.cylinder(0.07, 0.09, 4.3, C.dark, x, 2.3, z, 8);
    solid.box(1, 0.07, 0.07, C.dark, x + out * 0.5, 4.02, z);
    solid.box(1, 0.07, 0.07, C.dark, x + out * 0.5, 1.9, z);
    solid.cylinder(0.3, 0.18, 0.16, C.dark, x, 4.75, z, 8);
    glow.cylinder(0.17, 0.17, 0.22, '#ffe6b0', x, 4.56, z, 8);
  }

  // Zona relax con pergola.
  const [cx, cz] = layout.lounge.center;
  for (const [x, z] of layout.pergolaPosts) solid.box(0.22, 3, 0.22, C.woodDark, cx + x, 1.5, cz + z);
  for (const z of [-3.7, 3.7]) solid.box(10.2, 0.22, 0.2, C.woodDark, cx, 3.05, cz + z);
  for (let x = -4.7; x <= 4.8; x += 0.94) solid.box(0.16, 0.14, 8.2, C.wood, cx + x, 3.23, cz);
  // Ciuffi di rampicante e lampadine.
  for (const [x, z] of [
    [-4.2, -3],
    [-2.3, 2.6],
    [1.9, -2.2],
    [4.2, 3.1],
    [3.6, -3.4],
  ] as const)
    for (const [dx, dz, r] of [
      [0, 0, 0.55],
      [0.5, 0.2, 0.36],
      [-0.45, -0.25, 0.4],
    ] as const)
      solid.add(
        new IcosahedronGeometry(r, 0).scale(1, 0.45, 1),
        dx ? C.leafLight : C.leaf,
        cx + x + dx,
        3.36,
        cz + z + dz,
      );
  for (let x = -4; x <= 4; x += 1.6) glow.box(0.1, 0.14, 0.1, '#ffd58a', cx + x, 2.86, cz - 3.7);

  layout.tables.forEach(([x, z], i) => {
    const tx = cx + x;
    const tz = cz + z;
    solid.cylinder(0.55, 0.55, 0.07, C.trim, tx, 0.75, tz, 14);
    solid.cylinder(0.06, 0.06, 0.72, C.dark, tx, 0.37, tz, 6);
    solid.cylinder(0.3, 0.34, 0.05, C.dark, tx, 0.05, tz, 10);
    solid.cylinder(0.07, 0.06, 0.14, i % 2 ? C.cyan : C.amber, tx + 0.2, 0.86, tz + 0.1, 8);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + i;
      const sx = tx + Math.sin(a) * 0.9;
      const sz = tz + Math.cos(a) * 0.9;
      solid.cylinder(0.24, 0.22, 0.12, i % 2 ? C.amber : C.cyan, sx, 0.47, sz, 10);
      solid.cylinder(0.05, 0.14, 0.42, C.dark, sx, 0.21, sz, 6);
    }
  });
  for (const [x, z, w, d] of layout.sofas) {
    const back = Math.sign(x);
    solid.slab(w, d, 0.2, 0.45, C.navy, cx + x, 0.04, cz + z);
    solid.box(0.24, 0.55, d, C.navy, cx + x + back * (w / 2 - 0.12), 0.75, cz + z);
    for (const side of [-1, 1])
      solid.slab(
        0.62,
        d / 2 - 0.12,
        0.12,
        0.14,
        '#3f7fb5',
        cx + x - back * 0.1,
        0.49,
        cz + z + (side * d) / 4,
      );
  }

  // Fioriere e muretti.
  for (const [x, z, w, d] of layout.planters) {
    solid.slab(w, d, 0.3, 0.55, C.stone, x, 0, z);
    solid.slab(w - 0.3, d - 0.3, 0.2, 0.04, C.soil, x, 0.55, z);
  }
  for (const [x, z, w, d] of layout.walls) {
    solid.box(w - 0.1, 0.55, d - 0.1, C.stone, x, 0.275, z);
    solid.box(w, 0.1, d, C.trim, x, 0.6, z);
  }

  // Basamento del globo.
  const [gx, gz] = layout.globe;
  solid.cylinder(2.7, 3, 0.3, C.stone, gx, 0.15, gz, 24);
  solid.cylinder(1.9, 2.2, 0.4, C.trim, gx, 0.5, gz, 24);
  solid.cylinder(0.7, 1.2, 0.6, C.dark, gx, 1, gz, 16);
  glow.add(new TorusGeometry(2.05, 0.05, 4, 36).rotateX(Math.PI / 2), C.cyan, gx, 0.72, gz);
  glow.add(new TorusGeometry(0.75, 0.07, 4, 24).rotateX(Math.PI / 2), C.cyan, gx, 1.32, gz);
}

/** Emblema di fantasia: esagono con tre nodi collegati. */
function emblem(ctx: CanvasRenderingContext2D): void {
  const gradient = ctx.createLinearGradient(0, 0, 0, 320);
  gradient.addColorStop(0, '#2a5c9e');
  gradient.addColorStop(1, '#16335c');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 320);
  ctx.strokeStyle = '#7fe3f7';
  ctx.fillStyle = '#7fe3f7';
  ctx.lineWidth = 6;
  const corner = (i: number, r: number): [number, number] => [
    64 + Math.sin((i * Math.PI) / 3) * r,
    110 - Math.cos((i * Math.PI) / 3) * r,
  ];
  ctx.beginPath();
  for (let i = 0; i < 6; i++) ctx.lineTo(...corner(i, 46));
  ctx.closePath();
  ctx.stroke();
  for (const i of [0, 2, 4]) {
    ctx.beginPath();
    ctx.moveTo(64, 110);
    ctx.lineTo(...corner(i, 27));
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(...corner(i, 27), 8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#f2a93b';
  ctx.fillRect(20, 230, 88, 10);
  ctx.fillRect(34, 252, 60, 10);
  ctx.fillStyle = '#7fe3f7';
  ctx.fillRect(0, 304, 128, 16);
}

/** Stendardi: un'unica mesh istanziata che ondeggia piano. */
export function buildBanners(world: Group): (time: number) => void {
  const posts = layout.posts;
  const banners = new InstancedMesh(
    new PlaneGeometry(0.8, 2.05).translate(0, -1.025, 0),
    new MeshStandardMaterial({ map: canvasTexture(128, 320, emblem), side: DoubleSide, roughness: 0.9 }),
    posts.length,
  );
  banners.instanceMatrix.setUsage(DynamicDrawUsage);
  const dummy = new Object3D();
  const sway = (time: number) => {
    for (let i = 0; i < posts.length; i++) {
      const [x, z] = posts[i]!;
      dummy.position.set(x + Math.sign(x) * 0.54, 3.98, z);
      dummy.rotation.set(Math.sin(time * 1.3 + i * 1.7) * 0.07, 0, 0);
      dummy.updateMatrix();
      banners.setMatrixAt(i, dummy.matrix);
    }
    banners.instanceMatrix.needsUpdate = true;
  };
  sway(0);
  banners.computeBoundingSphere();
  world.add(banners);
  return sway;
}
