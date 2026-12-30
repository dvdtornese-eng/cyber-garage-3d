import { IcosahedronGeometry, MeshBasicMaterial, MeshStandardMaterial, type Group } from 'three';
import { withSurfaces } from '../../rendering/surfaces';
import { Batch, C, random } from './kit';

/** Edifici del campus e colline oltre i confini: l'orizzonte non è mai vuoto. */
export function buildSurroundings(world: Group): void {
  const solid = new Batch();
  const rand = random(29);
  const walls = ['#e9e4da', '#d8dde3', '#efdcc3', '#c9d6de'];

  // Centro, misure e se le finestre guardano lungo X o lungo Z.
  const buildings: [x: number, z: number, w: number, h: number, d: number][] = [
    [-24, -40, 14, 9, 9],
    [-42, -31, 10, 13, 10],
    [23, -39, 13, 11, 9],
    [41, -27, 10, 8, 12],
    [42, -2, 9, 12, 12],
    [44, 24, 11, 7, 14],
    [-43, -6, 10, 7, 14],
    [-42, 17, 9, 11, 11],
    [-22, 42, 16, 8, 9],
    [2, 47, 18, 11, 9],
    [27, 42, 13, 7, 10],
    [-5, -48, 12, 16, 8],
    [11, -50, 8, 19, 8],
  ];
  buildings.forEach(([x, z, w, h, d], i) => {
    solid.box(w, h, d, walls[i % walls.length]!, x, h / 2, z);
    solid.box(w + 0.8, 0.5, d + 0.8, C.trim, x, h + 0.25, z);
    for (let y = 2; y < h - 0.8; y += 2.6) solid.box(w + 0.16, 1.2, d + 0.16, '#5b8fb8', x, y, z);
    solid.box(w * 0.45, 1.8 + rand() * 2, d * 0.5, walls[(i + 1) % walls.length]!, x, h + 1.2, z);
    if (i % 3 === 0) solid.cylinder(2.2, 2.6, 1.4, C.trim, x + w * 0.2, h + 2.4, z, 14);
  });

  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2 + rand() * 0.2;
    const r = 70 + rand() * 12;
    const size = 13 + rand() * 9;
    solid.add(
      new IcosahedronGeometry(size, 1).scale(1.4, 0.55 + rand() * 0.25, 1),
      i % 2 ? '#6f9e62' : '#82ad6a',
      Math.sin(a) * r,
      -1,
      Math.cos(a) * r,
      rand() * 3,
    );
  }
  world.add(
    solid.mesh(withSurfaces(new MeshStandardMaterial({ vertexColors: true, flatShading: true })), 'none'),
  );

  // Nuvole.
  const clouds = new Batch();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rand() * 0.4;
    const r = 62 + rand() * 10;
    const y = 24 + rand() * 12;
    for (let k = -1; k <= 1; k++)
      clouds.add(
        new IcosahedronGeometry(k ? 2.2 : 3.2, 1).scale(1.2, 0.55, 1),
        k ? '#f2f8ff' : '#ffffff',
        Math.sin(a) * r + Math.cos(a) * k * 3.4,
        y - Math.abs(k) * 0.5,
        Math.cos(a) * r - Math.sin(a) * k * 3.4,
      );
  }
  world.add(clouds.mesh(new MeshBasicMaterial({ vertexColors: true, fog: false }), 'none'));
}
