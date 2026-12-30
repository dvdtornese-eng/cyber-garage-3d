import { Mesh, MeshStandardMaterial, PlaneGeometry, RingGeometry, type Group } from 'three';
import { layout } from '../../content/areas/campus';
import { withSurfaces } from '../../rendering/surfaces';
import { Batch, C, merge, paint } from './kit';

/** Quote: ogni strato ha la sua, così niente sfarfallii. */
const Y = { grass: -0.02, plaza: 0, band: 0.012, ring: 0.018, path: 0.024, avenue: 0.03, edge: 0.036 };

export function buildGround(world: Group, solid: Batch): void {
  const flat = (w: number, d: number, x: number, y: number, z: number) =>
    new PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y, z);

  const grass = new Batch();
  grass.add(flat(260, 260, 0, Y.grass, 0), C.grass);
  // Chiazze d'erba più chiare e più scure, per non avere un verde piatto.
  const patches: [number, number, number, string][] = [
    [24, -14, 4, '#7aa64c'],
    [23, 14, 5, '#628c3f'],
    [-25, -4, 4.5, '#7aa64c'],
    [-24, 20, 3.5, '#628c3f'],
    [38, 10, 8, '#7aa64c'],
    [-40, -12, 9, '#628c3f'],
  ];
  patches.forEach(([x, z, r, color], i) =>
    grass.add(new RingGeometry(0, r, 14).rotateX(-Math.PI / 2), color, x, Y.grass + 0.004 + i * 0.001, z),
  );
  world.add(grass.mesh(withSurfaces(new MeshStandardMaterial({ vertexColors: true })), 'receive'));

  // Lastricato: le lastre seguono le coordinate del mondo, quindi combaciano fra un pezzo e l'altro.
  const parts = [
    paint(flat(37.4, 45, -1.5, Y.plaza, 1.5), C.pave),
    paint(flat(28, 6, 0, Y.plaza, -21), C.pave),
    paint(flat(5.2, 43.3, 0, Y.avenue, 2.35), C.avenue),
    paint(flat(14, 3.2, 0, Y.band, -16), C.accent),
    paint(flat(layout.lounge.size[0], layout.lounge.size[1], -14, Y.path, 9), '#c8986a'),
  ];
  for (const [[x, z], inner, outer] of [
    [layout.globe, 3.1, 4.6],
    [layout.fountain, 3.3, 4.8],
  ] as const)
    parts.push(
      paint(new RingGeometry(inner, outer, 40).rotateX(-Math.PI / 2).translate(x, Y.ring, z), C.accent),
    );
  const paving = new Mesh(merge(parts), withSurfaces(new MeshStandardMaterial({ vertexColors: true })));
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
