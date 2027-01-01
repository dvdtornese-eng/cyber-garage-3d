// Pergola: legno con piastre e bulloni, rampicante a schede di foglie e filo di lampadine.

import {
  Color,
  CylinderGeometry,
  DoubleSide,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  SphereGeometry,
} from 'three';
import { layout } from '../../content/areas/campus';
import {
  ALU,
  RUBBER,
  STEEL,
  bolt,
  cyl,
  frameAt,
  rbox,
  rod,
  tube,
  type Sinks,
  type Vec,
} from './furniture-kit';
import { C, canvasTexture, random } from './kit';

export function buildPergola({ solid, glow, body, fine, shade }: Sinks): void {
  const [cx, cz] = layout.lounge.center;
  body.use();
  fine.use();
  for (const [px, pz] of layout.pergolaPosts) {
    const x = cx + px;
    const z = cz + pz;
    solid.add(rbox(0.2, 2.94, 0.2, 0.022), C.woodDark, x, 1.53, z);
    // Scarpa di acciaio con quattro bulloni nel pavimento.
    body.add(rbox(0.34, 0.025, 0.34, 0.006).translate(x, 0.036, z), STEEL, 'metal');
    body.add(rbox(0.23, 0.2, 0.23, 0.008).translate(x, 0.14, z), STEEL, 'metal');
    for (const sx of [-0.135, 0.135])
      for (const sz of [-0.135, 0.135]) fine.add(bolt(0.022).translate(x + sx, 0.06, z + sz), ALU, 'metal');
    // Piastra in testa, con i bulloni passanti, e saetta verso il centro.
    const face = Math.sign(pz);
    fine.add(rbox(0.3, 0.34, 0.014, 0.004).translate(x, 2.96, z + face * 0.108), STEEL, 'metal');
    for (const sx of [-0.1, 0.1])
      for (const y of [2.85, 3.07])
        fine.add(
          bolt(0.022)
            .rotateX(Math.PI / 2)
            .translate(x + sx, y, z + face * 0.122),
          ALU,
          'metal',
        );
    solid.add(
      rbox(0.82, 0.1, 0.1, 0.015).rotateZ(-Math.sign(px) * (Math.PI / 4)),
      C.woodDark,
      x - Math.sign(px) * 0.34,
      2.66,
      z,
    );
  }
  for (const z of [-3.7, 3.7]) solid.add(rbox(10.3, 0.22, 0.14, 0.022), C.woodDark, cx, 3.05, cz + z);
  for (let x = -4.7; x <= 4.8; x += 0.94) {
    solid.add(rbox(0.11, 0.16, 8.3, 0.02), C.wood, cx + x, 3.235, cz);
    for (const z of [-3.7, 3.7]) fine.add(bolt(0.018).translate(cx + x, 3.325, cz + z), STEEL, 'metal');
  }

  // Lampadine vere: filo che fa la pancia, portalampada nero, ampolla calda.
  const string = (from: Vec, to: Vec, bulbs: number, sag: number) => {
    const at = (t: number): Vec => [
      from[0] + (to[0] - from[0]) * t,
      from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t),
      from[2] + (to[2] - from[2]) * t,
    ];
    fine.add(
      tube(
        Array.from({ length: 9 }, (_, i) => at(i / 8)),
        0.008,
        24,
        3,
        0.5,
      ),
      RUBBER,
      'paint',
    );
    for (let i = 0; i < bulbs; i++) {
      const [x, y, z] = at((i + 0.5) / bulbs);
      fine.add(
        new CylinderGeometry(0.022, 0.028, 0.07, 5, 1, true).translate(x, y - 0.035, z),
        RUBBER,
        'paint',
      );
      glow.add(new SphereGeometry(0.036, 6, 4).scale(1, 1.35, 1), '#d99a4e', x, y - 0.12, z);
    }
  };
  const corner = (x: number, z: number): Vec => [cx + x, 2.92, cz + z];
  string(corner(-4.6, 3.8), corner(0, 3.8), 7, 0.22);
  string(corner(0, 3.8), corner(4.6, 3.8), 7, 0.2);
  // Lato est: qui solo il filo, le lampadine si spengono una per una (fila.ts).
  string(corner(4.8, 3.6), corner(4.8, -3.6), 0, 0.3);
  string(corner(-4.8, 3.6), corner(-4.8, -3.6), 9, 0.3);

  // Fusti del rampicante su tre montanti.
  for (const [px, pz, phase] of [
    [-4.7, -3.7, 0],
    [4.7, -3.7, 2],
    [4.7, 3.7, 4],
  ] as const) {
    body.add(
      tube(
        Array.from({ length: 12 }, (_, i): Vec => {
          const a = phase + i * 1.15;
          return [cx + px + Math.sin(a) * 0.14, 0.05 + i * 0.29, cz + pz + Math.cos(a) * 0.14];
        }),
        0.022,
        22,
        4,
        0.5,
      ),
      '#5b4631',
      'bark',
    );
    // Vaso al piede.
    body.add(cyl(0.2, 0.15, 0.24, 10).translate(cx + px + 0.24, 0.14, cz + pz), '#9a5838', 'concrete');
    shade.round(cx + px, cz + pz, 0.55, 0.55);
  }
  // Una lanterna appesa a una traversa.
  const lantern = frameAt(cx + 1.2, 0, cz - 3.7);
  fine.use(lantern);
  fine.add(rod([0, 2.94, 0], [0, 2.62, 0], 0.006, 4), RUBBER, 'paint');
  fine.add(cyl(0.02, 0.11, 0.08, 8).translate(0, 2.6, 0), STEEL, 'metal');
  glow.add(cyl(0.065, 0.065, 0.14, 8), '#ffd58a', cx + 1.2, 2.49, cz - 3.7);
  fine.add(cyl(0.09, 0.09, 0.02, 8).translate(0, 2.41, 0), STEEL, 'metal');
}

/** Un ciuffo di foglie su fondo trasparente: lo usa anche il rampicante nel cortile di Elettronica. */
export function leafCard(ctx: CanvasRenderingContext2D): void {
  const rand = random(19);
  const greens = ['#3f7a34', '#55933c', '#6aa843', '#82b84e', '#4a8638'];
  for (let i = 0; i < 46; i++) {
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * 96;
    ctx.save();
    ctx.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r);
    ctx.rotate(a + Math.PI / 2 + (rand() - 0.5));
    const long = 20 + rand() * 14;
    ctx.fillStyle = greens[i % greens.length]!;
    ctx.beginPath();
    ctx.moveTo(0, -long);
    ctx.quadraticCurveTo(long * 0.75, -long * 0.2, 0, long);
    ctx.quadraticCurveTo(-long * 0.75, -long * 0.2, 0, -long);
    ctx.fill();
    ctx.strokeStyle = 'rgba(220, 240, 170, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -long * 0.8);
    ctx.lineTo(0, long);
    ctx.stroke();
    ctx.restore();
  }
}

/** Rampicante: schede di foglie istanziate, su per i montanti e a chiazze sopra i travetti. */
export function ivy(): InstancedMesh {
  const [cx, cz] = layout.lounge.center;
  const rand = random(41);
  const spots: [number, number, number, number, number][] = []; // x, y, z, misura, inclinazione
  for (const [px, pz, phase, top] of [
    [-4.7, -3.7, 0, 1],
    [4.7, -3.7, 2, 0.8],
    [4.7, 3.7, 4, 1],
  ] as const)
    for (let i = 0; i < 40 * top; i++) {
      const y = 0.25 + (i / 40) * 3;
      const a = phase + (y / 0.29) * 1.15 + (rand() - 0.5);
      spots.push([
        cx + px + Math.sin(a) * 0.18,
        y,
        cz + pz + Math.cos(a) * 0.18,
        0.17 + rand() * 0.14,
        rand() * 1.4,
      ]);
    }
  for (const [x, z, rx, rz, count] of [
    [-4.2, -3.1, 1.2, 1.4, 38],
    [-2.3, 2.9, 1.4, 1, 26],
    [1.9, -2.6, 1.3, 1.2, 24],
    [4.3, 3.1, 1, 1.4, 38],
    [3.6, -3.6, 1.5, 0.7, 26],
    [0.2, 3.7, 2.4, 0.4, 24],
  ] as const)
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand());
      spots.push([
        cx + x + Math.cos(a) * r * rx,
        3.34 + rand() * 0.16,
        cz + z + Math.sin(a) * r * rz,
        0.2 + rand() * 0.14,
        0.3 + rand() * 0.8,
      ]);
    }
  // Tralci che pendono dal bordo verso il viale.
  for (const [dz, long] of [
    [3.0, 11],
    [1.6, 6],
    [-2.4, 8],
    [-3.3, 4],
  ] as const)
    for (let i = 0; i < long; i++)
      spots.push([cx + 4.9 + rand() * 0.1, 3.2 - i * 0.11, cz + dz + rand() * 0.18, 0.17, rand() * 0.8]);

  const map = canvasTexture(256, 256, leafCard);
  const leaves = new InstancedMesh(
    new PlaneGeometry(1, 1),
    // Un filo di luce propria: le foglie viste da sotto lasciano passare il tramonto invece di annerire.
    new MeshStandardMaterial({
      map,
      emissiveMap: map,
      emissive: '#34452a',
      alphaTest: 0.45,
      side: DoubleSide,
      roughness: 0.75,
    }),
    spots.length,
  );
  const dummy = new Object3D();
  dummy.rotation.order = 'YXZ';
  const tint = new Color();
  spots.forEach(([x, y, z, size, tilt], i) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(-tilt, rand() * Math.PI * 2, rand() * 6);
    dummy.scale.setScalar(size * 1.35);
    dummy.updateMatrix();
    leaves.setMatrixAt(i, dummy.matrix);
    leaves.setColorAt(i, tint.set(['#ffffff', '#e8f6c8', '#cfe8c4', '#fff0c8'][i % 4]!));
  });
  leaves.computeBoundingSphere();
  leaves.castShadow = true;
  leaves.receiveShadow = true;
  return leaves;
}
