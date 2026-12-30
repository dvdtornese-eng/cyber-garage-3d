import {
  ExtrudeGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Shape,
  type Group,
} from 'three';
import { Batch, C, canvasTexture } from './kit';

/** Arco squadrato e stondato: il portale dell'ingresso, in pianta frontale. */
function portal(): ExtrudeGeometry {
  const shape = new Shape()
    .moveTo(-3.7, 0)
    .lineTo(-3.7, 4.3)
    .quadraticCurveTo(-3.7, 5.9, -2.1, 5.9)
    .lineTo(2.1, 5.9)
    .quadraticCurveTo(3.7, 5.9, 3.7, 4.3)
    .lineTo(3.7, 0)
    .lineTo(2.7, 0)
    .lineTo(2.7, 3.5)
    .quadraticCurveTo(2.7, 4.1, 2.1, 4.1)
    .lineTo(-2.1, 4.1)
    .quadraticCurveTo(-2.7, 4.1, -2.7, 3.5)
    .lineTo(-2.7, 0);
  return new ExtrudeGeometry(shape, { depth: 1.5, bevelEnabled: false, curveSegments: 6 });
}

export function buildGarage(world: Group, solid: Batch, glass: Batch, glow: Batch, title: string): void {
  // Piano terra: due ali e l'ingresso arretrato di un metro.
  for (const side of [-1, 1]) {
    solid.box(10.25, 4.6, 10, C.wall, side * 7.875, 2.3, -24);
    glass.box(8.6, 2.7, 0.12, '#5f9fc4', side * 7.9, 2.05, -18.98);
    for (let i = 0; i <= 4; i++) solid.box(0.14, 2.8, 0.2, C.trim, side * (3.6 + i * 2.15), 2.05, -18.94);
    solid.box(8.9, 0.16, 0.34, C.trim, side * 7.9, 3.45, -18.9);
    solid.box(8.9, 0.3, 0.34, C.dark, side * 7.9, 0.55, -18.9);
    glow.box(8.2, 0.07, 0.06, '#ffd58a', side * 7.9, 3.25, -18.89);
  }
  solid.box(5.5, 4.6, 8.8, C.wall, 0, 2.3, -24.6);

  // Vetrata d'ingresso: luce calda dentro, telai scuri.
  glow.box(5.5, 3.9, 0.05, '#ffe2ae', 0, 1.95, -20.17);
  for (const x of [-2.7, -1.75, 1.75, 2.7]) solid.box(0.12, 3.9, 0.14, C.dark, x, 1.95, -19.62);
  solid.box(5.5, 0.14, 0.14, C.dark, 0, 2.95, -19.62);
  for (const side of [-1, 1]) glass.box(0.85, 2.9, 0.05, '#8fd3ee', side * 2.22, 1.48, -19.65);
  glass.box(5.4, 0.85, 0.05, '#8fd3ee', 0, 3.45, -19.65);
  solid.box(3.6, 0.04, 1.6, C.dark, 0, 0.04, -18.9);

  const door = new Batch();
  for (const side of [-1, 1]) {
    door.box(1.62, 2.82, 0.06, '#4fb4d8', side * 0.85, 1.43, -19.6);
    for (const x of [0.05, 1.64]) door.box(0.09, 2.86, 0.1, C.trim, side * x, 1.45, -19.58);
    for (const y of [0.1, 2.83]) door.box(1.6, 0.11, 0.1, C.trim, side * 0.85, y, -19.58);
    door.box(0.06, 0.7, 0.14, C.amber, side * 0.3, 1.3, -19.52);
  }
  const doorMesh = door.mesh(
    new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.3,
      emissive: '#1b6f8c',
      emissiveIntensity: 0.35,
    }),
    'receive',
  );
  doorMesh.name = 'garage-door';
  world.add(doorMesh);

  // Portale, pensilina arrotondata e insegna.
  solid.add(portal(), C.trim, 0, 0, -19.6);
  for (const x of [-2.68, 2.68]) glow.box(0.1, 3.4, 0.08, C.cyan, x, 1.75, -18.12);
  glow.box(4.1, 0.1, 0.08, C.cyan, 0, 4.05, -18.12);
  solid.slab(8.4, 2.6, 1.2, 0.28, C.dark, 0, 5.9, -18.9);
  glow.box(5.8, 0.07, 0.06, C.cyan, 0, 6.04, -17.57);

  const sign = canvasTexture(1024, 192, (ctx) => {
    ctx.fillStyle = '#10263f';
    ctx.fillRect(0, 0, 1024, 192);
    ctx.strokeStyle = '#38c6e8';
    ctx.lineWidth = 10;
    ctx.strokeRect(14, 14, 996, 164);
    ctx.font = 'bold 104px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#38c6e8';
    ctx.shadowBlur = 26;
    ctx.fillStyle = '#eafcff';
    ctx.fillText(title.toUpperCase(), 512, 102, 940);
  });
  const signMesh = new Mesh(new PlaneGeometry(5.6, 1.05), new MeshBasicMaterial({ map: sign, fog: false }));
  signMesh.position.set(0, 4.98, -18.07);
  world.add(signMesh);

  // Fascia sopra il piano terra e piani superiori, arretrati e stondati.
  solid.slab(27, 10.6, 1.4, 0.55, C.trim, 0, 4.6, -24.2);
  solid.slab(22, 8, 2.6, 2.7, C.wall, 0, 5.15, -24.9);
  glass.slab(22.2, 8.2, 2.7, 1.35, '#4d86b5', 0, 5.85, -24.9);
  for (let x = -8; x <= 8; x += 2) solid.box(0.16, 1.4, 0.1, C.trim, x, 6.52, -20.78);
  solid.slab(23.6, 9, 3, 0.45, C.trim, 0, 7.85, -24.9);
  solid.slab(13, 7, 3.4, 2.2, C.wall, 0, 8.3, -25.2);
  glass.slab(13.2, 7.2, 3.5, 1.1, '#4d86b5', 0, 8.8, -25.2);
  solid.slab(14.4, 8, 3.8, 0.4, C.trim, 0, 10.5, -25.2);
  solid.cylinder(3, 3.4, 1.2, C.wall, 0, 11.5, -25.2, 20);
  solid.cylinder(3.6, 3.6, 0.25, C.trim, 0, 12.2, -25.2, 20);
  solid.cylinder(0.07, 0.07, 2.4, C.dark, 0, 13.5, -25.2, 6);
  glow.box(0.28, 0.28, 0.28, C.amber, 0, 14.75, -25.2);

  // Pilastri d'angolo e verde sul tetto.
  for (const side of [-1, 1]) {
    solid.box(0.7, 4.6, 0.7, C.navy, side * 12.75, 2.3, -19.15);
    glow.box(0.12, 3.6, 0.05, C.cyan, side * 12.75, 2.4, -18.78);
    for (const x of [6.5, 9, 11.5]) solid.box(1.6, 0.4, 0.5, C.leaf, side * x, 5.35, -19.5);
  }
}
