import { BufferAttribute, Mesh, MeshStandardMaterial, PlaneGeometry, RingGeometry, type Group } from 'three';
import { layout } from '../../content/areas/campus';
import { Batch, C, canvasTexture, merge, paint } from './kit';

/** Quote: ogni strato ha la sua, così niente sfarfallii. */
const Y = { grass: -0.02, plaza: 0, band: 0.012, ring: 0.018, path: 0.024, avenue: 0.03, edge: 0.036 };

export function buildGround(world: Group, solid: Batch): void {
  const flat = (w: number, d: number, x: number, y: number, z: number) =>
    new PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y, z);

  const grass = new Batch();
  grass.add(flat(260, 260, 0, Y.grass, 0), C.grass);
  // Chiazze d'erba più chiare e più scure, per non avere un verde piatto.
  const patches: [number, number, number, string][] = [
    [24, -14, 4, '#97c35c'],
    [23, 14, 5, '#7fb04d'],
    [-25, -4, 4.5, '#97c35c'],
    [-24, 20, 3.5, '#7fb04d'],
    [38, 10, 8, '#97c35c'],
    [-40, -12, 9, '#7fb04d'],
  ];
  patches.forEach(([x, z, r, color], i) =>
    grass.add(new RingGeometry(0, r, 14).rotateX(-Math.PI / 2), color, x, Y.grass + 0.004 + i * 0.001, z),
  );
  world.add(grass.mesh(new MeshStandardMaterial({ vertexColors: true, roughness: 1 }), 'receive'));

  // Lastricato: una sola texture di piastrelle, ripetuta secondo le coordinate del mondo.
  const tiles = canvasTexture(
    128,
    128,
    (ctx) => {
      ctx.fillStyle = '#c9c4bc';
      ctx.fillRect(0, 0, 128, 128);
      const shades = ['#ffffff', '#f4f1ec', '#f9f6f0', '#efede8'];
      shades.forEach((shade, i) => {
        ctx.fillStyle = shade;
        ctx.fillRect((i % 2) * 64 + 1.5, Math.floor(i / 2) * 64 + 1.5, 61, 61);
      });
    },
    true,
  );
  const parts = [
    paint(flat(37.4, 45, -1.5, Y.plaza, 1.5), C.pave, true),
    paint(flat(28, 6, 0, Y.plaza, -21), C.pave, true),
    paint(flat(5.2, 43.3, 0, Y.avenue, 2.35), C.avenue, true),
    paint(flat(14, 3.2, 0, Y.band, -16), C.accent, true),
    paint(flat(layout.lounge.size[0], layout.lounge.size[1], -14, Y.path, 9), '#c8986a', true),
  ];
  for (const [[x, z], inner, outer] of [
    [layout.globe, 3.1, 4.6],
    [layout.fountain, 3.3, 4.8],
  ] as const)
    parts.push(
      paint(new RingGeometry(inner, outer, 40).rotateX(-Math.PI / 2).translate(x, Y.ring, z), C.accent, true),
    );
  for (const part of parts) {
    const position = part.getAttribute('position');
    const uv = new Float32Array(position.count * 2);
    for (let i = 0; i < position.count; i++) uv.set([position.getX(i) / 2.4, position.getZ(i) / 2.4], i * 2);
    part.setAttribute('uv', new BufferAttribute(uv, 2));
  }
  const paving = new Mesh(
    merge(parts),
    new MeshStandardMaterial({ vertexColors: true, map: tiles, roughness: 0.95 }),
  );
  paving.receiveShadow = true;
  world.add(paving);

  // Bordi del viale.
  for (const x of [-2.72, 2.72]) solid.add(flat(0.22, 43.3, x, Y.edge, 2.35), C.trim);

  // Vialetti curvi nei prati.
  const path = (cx: number, cz: number, r: number, from: number, length: number, y: number) =>
    solid.add(
      new RingGeometry(r - 0.8, r + 0.8, 28, 1, from, length).rotateX(-Math.PI / 2),
      '#e3d3b0',
      cx,
      y,
      cz,
    );
  path(32, -2, 11, Math.PI * 0.55, Math.PI * 0.9, Y.path);
  path(14, 27, 11, Math.PI * 0.02, Math.PI * 0.55, Y.path + 0.002);
  path(-33, 4, 10, -Math.PI * 0.42, Math.PI * 0.84, Y.path + 0.004);
  path(-12, 31, 11, Math.PI * 0.4, Math.PI * 0.55, Y.path + 0.006);
}
