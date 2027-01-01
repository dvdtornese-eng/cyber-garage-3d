// I pezzi veri sulla scheda: ghiere, specchi, dissipatori, condensatori, beccuccio, bersaglio e piste.
// Tutto ciò che sta fermo finisce in una mesh per materiale.

import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  TorusGeometry,
  type BufferGeometry,
  type Material,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { canvasTexture } from '../../world/campus/kit';

/** La parte libera del pannello vero, dentro la cornice. */
export const PANEL = { w: 5.56, h: 2.46 };

export interface Spot {
  x: number;
  y: number;
}

export interface Pieces {
  mirrors: readonly Spot[];
  walls: readonly Spot[];
  source: Spot;
  target: Spot;
  cell: number;
  /** Il centro del pannello e il piano dei pezzi. */
  at: { x: number; y: number; z: number };
  /** Metà larghezza occupata dalla griglia: le piste si fermano prima. */
  reach: number;
}

/** La faccia lucida: un riflesso obliquo che dice «sono uno specchio». */
export function glintTexture() {
  return canvasTexture(64, 16, (paint) => {
    const light = paint.createLinearGradient(0, 0, 64, 16);
    for (const [stop, color] of [
      [0, '#6f8299'],
      [0.24, '#8fa4bd'],
      [0.34, '#ffffff'],
      [0.42, '#93a9c2'],
      [0.5, '#e9f4ff'],
      [0.56, '#7f95ae'],
      [1, '#5d7088'],
    ] as const)
      light.addColorStop(stop, color);
    paint.fillStyle = light;
    paint.fillRect(0, 0, 64, 16);
  });
}

/** Lo specchio che gira: il telaio di metallo e, davanti, la lastra smussata che riflette. */
export function plate(cell: number): { frame: BufferGeometry; face: BufferGeometry } {
  return {
    frame: new RoundedBoxGeometry(cell * 0.96, cell * 0.25, 0.07, 2, cell * 0.06),
    face: new RoundedBoxGeometry(cell * 0.86, cell * 0.15, 0.035, 2, 0.012).translate(0, 0, -0.045),
  };
}

/** Un cilindro con l'asse verso chi guarda. */
const drum = (near: number, far: number, depth: number, segments = 24) =>
  new CylinderGeometry(far, near, depth, segments).rotateX(-Math.PI / 2);

export function buildBoard({ mirrors, walls, source, target, cell, at, reach }: Pieces): Group {
  const dark: BufferGeometry[] = [];
  const black: BufferGeometry[] = [];
  const steel: BufferGeometry[] = [];
  const edge: BufferGeometry[] = [];
  const faint: BufferGeometry[] = [];
  const bright: BufferGeometry[] = [];
  const lime: BufferGeometry[] = [];
  const put = (list: BufferGeometry[], geometry: BufferGeometry, x: number, y: number, z = 0) =>
    list.push(geometry.translate(x, y, at.z + z));

  // La ghiera di ogni specchio, con le tacche dei quarti di giro.
  for (const { x, y } of mirrors) {
    put(dark, drum(cell * 0.44, cell * 0.44, 0.02, 28), x, y, 0.025);
    put(dark, new TorusGeometry(cell * 0.46, cell * 0.055, 8, 32), x, y, 0.005);
    for (let i = 0; i < 4; i++) {
      const turn = Math.PI / 4 + (i * Math.PI) / 2;
      const notch = new BoxGeometry(cell * 0.13, cell * 0.035, 0.015).rotateZ(turn);
      put(steel, notch, x + Math.cos(turn) * cell * 0.46, y + Math.sin(turn) * cell * 0.46, -0.028);
    }
  }

  // Gli ostacoli sono componenti della scheda: dissipatori e condensatori, uno sì e uno no.
  walls.forEach(({ x, y }, i) => {
    if (i % 2 === 0) {
      put(black, new BoxGeometry(cell * 0.76, cell * 0.76, 0.04), x, y, 0.01);
      for (let fin = -2; fin <= 2; fin++)
        put(steel, new BoxGeometry(cell * 0.07, cell * 0.66, 0.13), x + fin * cell * 0.145, y, -0.07);
      for (const side of [-1, 1]) {
        put(edge, new BoxGeometry(cell * 0.78, cell * 0.022, 0.01), x, y + side * cell * 0.39, -0.015);
        put(edge, new BoxGeometry(cell * 0.022, cell * 0.78, 0.01), x + side * cell * 0.39, y, -0.015);
      }
      return;
    }
    put(dark, drum(cell * 0.4, cell * 0.4, 0.12), x, y, -0.035);
    put(steel, drum(cell * 0.3, cell * 0.33, 0.04), x, y, -0.11);
    for (const turn of [0.6, 0.6 + Math.PI / 2])
      put(black, new BoxGeometry(cell * 0.5, cell * 0.035, 0.008).rotateZ(turn), x, y, -0.132);
    put(steel, new TorusGeometry(cell * 0.36, cell * 0.035, 6, 16, Math.PI * 0.55), x, y, -0.097);
    put(edge, new TorusGeometry(cell * 0.43, cell * 0.014, 6, 32), x, y, -0.02);
  });

  // La sorgente: un blocco avvitato e il beccuccio puntato verso la griglia.
  put(dark, new BoxGeometry(cell * 0.46, cell * 0.64, 0.12), source.x + cell * 0.1, source.y, -0.02);
  const barrel = new CylinderGeometry(cell * 0.12, cell * 0.17, cell * 0.38, 20).rotateZ(Math.PI / 2);
  put(steel, barrel, source.x - cell * 0.3, source.y, -0.05);
  const lip = new TorusGeometry(cell * 0.125, cell * 0.035, 8, 20).rotateY(Math.PI / 2);
  put(steel, lip, source.x - cell * 0.49, source.y, -0.05);
  put(edge, new BoxGeometry(cell * 0.05, cell * 0.42, 0.01), source.x + cell * 0.1, source.y, -0.085);
  for (const dy of [-0.23, 0.23])
    put(
      steel,
      drum(cell * 0.045, cell * 0.045, 0.02, 10),
      source.x + cell * 0.23,
      source.y + dy * cell,
      -0.085,
    );

  // Il bersaglio: una ghiera spessa, avvitata, con il vetro dentro.
  put(dark, new TorusGeometry(cell * 0.38, cell * 0.11, 10, 32), target.x, target.y, -0.02);
  put(steel, new TorusGeometry(cell * 0.485, cell * 0.018, 6, 32), target.x, target.y, -0.015);
  for (let i = 0; i < 4; i++) {
    const turn = Math.PI / 4 + (i * Math.PI) / 2;
    const [dx, dy] = [Math.cos(turn) * cell * 0.39, Math.sin(turn) * cell * 0.39];
    put(steel, drum(cell * 0.045, cell * 0.045, 0.025, 10), target.x + dx, target.y + dy, -0.07);
  }

  // Le piste entrano dalla cornice e finiscono in un nodo, prima della griglia.
  const stop = reach + 0.18;
  const line = (list: BufferGeometry[], x0: number, y0: number, x1: number, y1: number) =>
    put(
      list,
      new BoxGeometry(Math.abs(x1 - x0) + 0.028, Math.abs(y1 - y0) + 0.028, 0.004),
      at.x + (x0 + x1) / 2,
      at.y + (y0 + y1) / 2,
      0.032,
    );
  const node = (list: BufferGeometry[], x: number, y: number, size: number) =>
    put(list, new BoxGeometry(size, size, 0.008), at.x + x, at.y + y, 0.028);
  const end = PANEL.w / 2 - 0.02;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const y = -1 + i * 0.25;
      const from = stop + ((i * 7) % 4) * 0.1;
      if (from > end - 0.1) continue;
      line(faint, side * from, y, side * end, y);
      node(faint, side * from, y, 0.055);
    }
    (
      [
        [0.3, 0.85],
        [0.0, 0.45],
        [-0.3, -0.95],
      ] as const
    ).forEach(([near, far], i) => {
      const list = i === 1 && side < 0 ? lime : bright;
      const bend = (stop + end) / 2 + (i - 1) * 0.12;
      line(list, side * stop, near, side * bend, near);
      line(list, side * bend, near, side * bend, far);
      line(list, side * bend, far, side * end, far);
      node(list, side * stop, near, 0.085);
    });
  }

  const board = new Group();
  const add = (list: BufferGeometry[], material: Material) => {
    if (!list.length) return;
    board.add(new Mesh(mergeGeometries(list)!, material));
    for (const geometry of list) geometry.dispose();
  };
  const back = new Mesh(
    new BoxGeometry(PANEL.w, PANEL.h, 0.05),
    new MeshStandardMaterial({ color: '#16233a', roughness: 0.55, metalness: 0.35, emissive: '#070c17' }),
  );
  back.position.set(at.x, at.y, at.z + 0.06);
  board.add(back);
  add(
    dark,
    new MeshStandardMaterial({ color: '#6d7a8c', roughness: 0.34, metalness: 0.9, emissive: '#141b26' }),
  );
  add(
    steel,
    new MeshStandardMaterial({ color: '#d3dbe6', roughness: 0.28, metalness: 0.9, emissive: '#39434f' }),
  );
  add(black, new MeshStandardMaterial({ color: '#10151d', roughness: 0.8 }));
  add(edge, new MeshBasicMaterial({ color: '#2f9fc4' }));
  add(faint, new MeshBasicMaterial({ color: '#1d3f5c' }));
  add(bright, new MeshBasicMaterial({ color: '#2792b5' }));
  add(lime, new MeshBasicMaterial({ color: '#6fae12' }));
  return board;
}
