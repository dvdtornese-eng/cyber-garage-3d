// Le immagini della scheda, disegnate su canvas dalla tabella: colore della vernice, rame in rilievo,
// ruvidità e metallo, serigrafia e scritte sui componenti. Senza canvas (nelle prove) non si fa nulla.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  BOARD,
  COMPONENTS,
  courtyard,
  type Component,
  fanout,
  FANOUT,
  HOLE_PAD,
  HOLE_RADIUS,
  HOLES,
  type Pad,
  padsOf,
  PITCH,
  type Point,
  S,
  TRACES,
} from './layout';

const PI2 = Math.PI * 2;

/** Numeri ripetibili: la scheda è sempre la stessa. */
export function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(width: number, height: number): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  const node = document.createElement('canvas');
  node.width = width;
  node.height = height;
  return node.getContext('2d', { willReadFrequently: true });
}

function canvasTexture(ctx: CanvasRenderingContext2D, color: boolean): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(ctx.canvas);
  if (color) texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Come viene una zona: colore, altezza del rilievo (0-255), ruvidità e metallo (0-1). */
interface Ink {
  color: string;
  height: number;
  rough: number;
  metal: number;
}

const INK = {
  pour: { color: '#0b4a60', height: 112, rough: 0.34, metal: 0.18 },
  bare: { color: '#073445', height: 84, rough: 0.3, metal: 0 },
  trace: { color: '#146a84', height: 148, rough: 0.28, metal: 0.25 },
  ring: { color: '#1b7089', height: 160, rough: 0.3, metal: 0.25 },
  drill: { color: '#02090d', height: 30, rough: 0.8, metal: 0 },
  opening: { color: '#8d8a55', height: 92, rough: 0.6, metal: 0 },
  tin: { color: '#c6cbd0', height: 176, rough: 0.34, metal: 1 },
  gold: { color: '#dcb561', height: 176, rough: 0.26, metal: 1 },
  silk: { color: '#e6ebe6', height: 172, rough: 0.72, metal: 0 },
} satisfies Record<string, Ink>;

export interface BoardMaps {
  map: THREE.Texture;
  /** Ruvidità nel verde, metallo nel blu. */
  surface: THREE.Texture;
  normal: THREE.Texture | null;
}

/** Dalle altezze alla mappa delle normali: piste e piazzole risaltano con la luce radente. */
function normalsFrom(ctx: CanvasRenderingContext2D, strength: number): THREE.DataTexture {
  const { width, height } = ctx.canvas;
  const pixels = ctx.getImageData(0, 0, width, height).data;
  const data = new Uint8Array(width * height * 4);
  const at = (x: number, y: number) =>
    pixels[(Math.min(height - 1, Math.max(0, y)) * width + Math.min(width - 1, Math.max(0, x))) * 4]!;
  for (let y = 0; y < height; y++) {
    // La prima riga della texture è quella in basso del canvas.
    const row = height - 1 - y;
    for (let x = 0; x < width; x++) {
      const dx = ((at(x + 1, row) - at(x - 1, row)) / 255) * strength;
      const dy = ((at(x, row - 1) - at(x, row + 1)) / 255) * strength;
      const length = Math.hypot(dx, dy, 1);
      const i = (y * width + x) * 4;
      data[i] = 127.5 - (dx / length) * 127.5;
      data[i + 1] = 127.5 - (dy / length) * 127.5;
      data[i + 2] = 127.5 + 127.5 / length;
      data[i + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, width, height);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

type Draw = (ctx: CanvasRenderingContext2D) => void;

export function paintBoard(high: boolean): BoardMaps | null {
  // Punti per unità di disegno (10 mm veri).
  const px = high ? 256 : 128;
  const size = [BOARD.halfWidth * 2 * px, BOARD.halfDepth * 2 * px] as const;
  const color = canvas(...size);
  const relief = canvas(...size);
  const surface = canvas(...size);
  if (!color || !relief || !surface) return null;
  const layers = [color, relief, surface];
  for (const ctx of layers) {
    // Si disegna direttamente in unità della scheda.
    ctx.setTransform(px, 0, 0, px, BOARD.halfWidth * px, BOARD.halfDepth * px);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }

  const ink = (style: Ink, draw: Draw) => {
    const fills = [
      style.color,
      `rgb(${style.height},${style.height},${style.height})`,
      `rgb(0,${Math.round(style.rough * 255)},${Math.round(style.metal * 255)})`,
    ];
    layers.forEach((ctx, i) => {
      ctx.fillStyle = ctx.strokeStyle = fills[i]!;
      draw(ctx);
    });
  };
  const disc = (style: Ink, x: number, z: number, radius: number) =>
    ink(style, (ctx) => {
      ctx.beginPath();
      ctx.arc(x, z, radius, 0, PI2);
      ctx.fill();
    });
  const rect = (style: Ink, x: number, z: number, w: number, d: number, radius = 0) =>
    ink(style, (ctx) => {
      ctx.beginPath();
      ctx.roundRect(x - w / 2, z - d / 2, w, d, radius);
      ctx.fill();
    });
  const line = (style: Ink, points: readonly Point[], width: number) =>
    ink(style, (ctx) => {
      ctx.lineWidth = width;
      ctx.beginPath();
      points.forEach(([x, z], i) => (i ? ctx.lineTo(x, z) : ctx.moveTo(x, z)));
      ctx.stroke();
    });
  const pad = (style: Ink, item: Pad, grow: number) => {
    if (item.round) disc(style, item.x, item.z, item.w / 2 + grow);
    else rect(style, item.x, item.z, item.w + grow * 2, item.d + grow * 2, 0.018 + grow);
  };

  const pads = COMPONENTS.flatMap(padsOf);
  const outlets: Point[] = (['n', 's', 'e', 'w'] as const).flatMap((side) =>
    Array.from({ length: FANOUT }, (_, i) => fanout(side, i)),
  );
  const vias = [...outlets, ...groundVias(pads, outlets)];

  ink(INK.pour, (ctx) => ctx.fillRect(-BOARD.halfWidth, -BOARD.halfDepth, size[0] / px, size[1] / px));
  // Distacco del piano di massa attorno a tutto ciò che porta corrente.
  for (const { points, width } of TRACES) line(INK.bare, points, width + 0.046);
  for (const item of pads) pad(INK.bare, item, 0.032);
  for (const [x, z] of vias) disc(INK.bare, x, z, 0.056);
  for (const [x, z] of HOLES) disc(INK.bare, x, z, HOLE_PAD + 0.07);
  for (const { points, width } of TRACES) line(INK.trace, points, width);
  for (const [x, z] of vias) {
    disc(INK.ring, x, z, 0.035);
    disc(INK.drill, x, z, 0.013);
  }
  for (const item of pads) {
    pad(INK.opening, item, 0.011);
    pad(item.hole || item.w < 0.075 ? INK.gold : INK.tin, item, 0);
    if (item.hole) disc(INK.drill, item.x, item.z, item.hole);
  }
  // Corone dei fori di fissaggio con i loro fori di massa.
  for (const [x, z] of HOLES) {
    disc(INK.opening, x, z, HOLE_PAD + 0.012);
    disc(INK.gold, x, z, HOLE_PAD);
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * PI2 + 0.4;
      disc(INK.drill, x + Math.cos(angle) * 0.222, z + Math.sin(angle) * 0.222, 0.022);
    }
    disc(INK.drill, x, z, HOLE_RADIUS);
  }
  silkscreen(ink);
  speckle(color);

  return {
    map: canvasTexture(color, true),
    surface: canvasTexture(surface, false),
    normal: high ? normalsFrom(relief, 2.2) : null,
  };
}

/** Fori di massa: una cucitura lungo il bordo e altri sparsi dove non c'è rame. */
function groundVias(pads: readonly Pad[], outlets: readonly Point[]): Point[] {
  const clear = (x: number, z: number, gap: number) =>
    HOLES.every(([hx, hz]) => Math.hypot(x - hx, z - hz) > HOLE_PAD + 0.14) &&
    pads.every((p) => Math.abs(x - p.x) > p.w / 2 + gap || Math.abs(z - p.z) > p.d / 2 + gap) &&
    outlets.every(([ox, oz]) => Math.hypot(x - ox, z - oz) > 0.1) &&
    TRACES.every(({ points, width }) =>
      points.every((b, i) => {
        const a = points[i - 1];
        if (!a) return true;
        const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
        const t = THREE.MathUtils.clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
        return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) > width / 2 + gap;
      }),
    );
  const found: Point[] = [];
  const { halfWidth: w, halfDepth: d } = BOARD;
  for (let x = -w + 0.6; x <= w - 0.4; x += 0.23) {
    for (const z of [-d + 0.11, d - 0.11]) if (clear(x, z, 0.06)) found.push([x, z]);
  }
  for (let z = -d + 0.6; z <= d - 0.4; z += 0.23) {
    for (const x of [-w + 0.11, w - 0.11]) if (clear(x, z, 0.06)) found.push([x, z]);
  }
  const random = seeded(11);
  for (let i = 0; i < 520; i++) {
    const [x, z] = [(random() - 0.5) * (w * 2 - 0.5), (random() - 0.5) * (d * 2 - 0.5)];
    if (clear(x, z, 0.1) && found.every(([fx, fz]) => Math.hypot(x - fx, z - fz) > 0.16)) found.push([x, z]);
  }
  return found;
}

function silkscreen(ink: (style: Ink, draw: Draw) => void): void {
  const stroke = (draw: Draw, width = 0.018) =>
    ink(INK.silk, (ctx) => {
      ctx.lineWidth = width;
      ctx.beginPath();
      draw(ctx);
      ctx.stroke();
    });
  const text = (value: string, x: number, z: number, size = 0.11, weight = 600) =>
    ink(INK.silk, (ctx) => {
      // Il canvas non accetta caratteri sotto il pixel: si disegna cento volte più grande.
      ctx.save();
      ctx.translate(x, z);
      ctx.scale(size / 100, size / 100);
      ctx.font = `${weight} 100px "Arial Narrow", Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(value, 0, 0);
      ctx.restore();
    });
  const dot = (x: number, z: number, radius: number) =>
    stroke((ctx) => ctx.arc(x, z, radius, 0, PI2), radius);

  for (const item of COMPONENTS) {
    if (item.pack === 'fiducial') continue;
    const [x, z] = item.at;
    const [w, d] = courtyard(item);
    const gap = 0.035;
    const [halfW, halfD] = [w / 2 + gap, d / 2 + gap];
    outline(item, x, z, halfW, halfD);
    if (!item.label) continue;
    const beside = 0.08 + item.ref.length * 0.031;
    const spot = {
      n: [x, z - halfD - 0.075],
      s: [x, z + halfD + 0.085],
      w: [x - halfW - beside + 0.02, z],
      e: [x + halfW + beside - 0.02, z],
    }[item.label];
    text(item.ref, spot[0]!, spot[1]!);
  }

  function outline(item: Component, x: number, z: number, halfW: number, halfD: number): void {
    switch (item.pack) {
      case 'testpoint':
        stroke((ctx) => ctx.arc(x, z, 0.085, 0, PI2));
        break;
      case 'elcap':
        stroke((ctx) => ctx.arc(x, z, 0.355, 0, PI2), 0.02);
        text('+', x - 0.4, z - 0.25, 0.15);
        break;
      case 'r0402':
      case 'c0402':
      case 'r0603':
      case 'c0603':
      case 'r0805':
      case 'c0805':
        // Due tratti a metà, tra le due piazzole.
        for (const side of [-1, 1]) {
          stroke((ctx) => {
            if (item.turn % 2) {
              ctx.moveTo(x + side * halfW, z - 0.035);
              ctx.lineTo(x + side * halfW, z + 0.035);
            } else {
              ctx.moveTo(x - 0.035, z + side * halfD);
              ctx.lineTo(x + 0.035, z + side * halfD);
            }
          });
        }
        break;
      case 'bga':
      case 'header':
      case 'jack':
      case 'port':
      case 'crystal':
      case 'switch':
      case 'header2x3':
        stroke((ctx) => ctx.rect(x - halfW, z - halfD, halfW * 2, halfD * 2), 0.022);
        if (item.pack === 'bga' || item.pack === 'header2x3') dot(x - halfW - 0.08, z + halfD - 0.05, 0.028);
        break;
      default:
        // Solo gli angoli.
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            stroke((ctx) => {
              ctx.moveTo(x + sx * halfW, z + sz * halfD - sz * 0.09);
              ctx.lineTo(x + sx * halfW, z + sz * halfD);
              ctx.lineTo(x + sx * halfW - sx * 0.09, z + sz * halfD);
            });
          }
        }
        if (item.pack === 'tsop' || item.pack === 'soic8') dot(x - halfW - 0.07, z + halfD - 0.06, 0.025);
        if (item.pack === 'sod' || item.pack === 'tantalum') text('+', x - halfW - 0.06, z - 0.1, 0.12);
    }
  }

  // Nome del modello e scritte di servizio.
  text('SCHEDA X', -2.55, 1.4, 0.29, 700);
  text('REV 2.1  ·  FATTA IN GARAGE', -2.55, 1.65, 0.1);
  stroke((ctx) => ctx.rect(-3.3, 1.19, 1.52, 0.6), 0.016);
  text('ALIM 9V', -1.45, -2.76, 0.13);
  text('DATI', -2.55, 1.32 - 0.24, 0.13);
  text('STATO', 2.15, -2.5, 0.11);
  text('SW1  AVVIO', 2.6, 1.93, 0.12);
  text('1', -2.17, 2.6, 0.12);
  text('34', 2.42, 2.3, 0.12);
  const names = [
    '5V',
    '3V3',
    'GND',
    'D0',
    'D1',
    'D2',
    'D3',
    'D4',
    'D5',
    'D6',
    'D7',
    'A0',
    'A1',
    'RX',
    'TX',
    'RST',
    'GND',
  ];
  names.forEach((name, i) => text(name, 0.1 + (i - 8) * PITCH, 2.82, 0.085));
  // Quadratino per il magazzino, come il codice a matrice delle schede vere.
  const random = seeded(5);
  for (let i = 0; i < 12; i++) {
    for (let j = 0; j < 12; j++) {
      if (i === 0 || j === 11 || random() > 0.55)
        ink(INK.silk, (ctx) => ctx.fillRect(1.6 + i * 0.022, 1.84 + j * 0.022, 0.023, 0.023));
    }
  }
}

/** La vernice non è mai di un colore solo: puntini appena più chiari e più scuri. */
function speckle(ctx: CanvasRenderingContext2D): void {
  const random = seeded(23);
  const { width, height } = ctx.canvas;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < (width * height) / 90; i++) {
    ctx.fillStyle = random() > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.07)';
    ctx.fillRect(random() * width, random() * height, 2, 2);
  }
}

// ---------------------------------------------------------------------------------------------------
// Scritte sui componenti: un solo foglio condiviso, ogni parte ne prende i ritagli che le servono.

export interface Label {
  /** Posizione del centro, in unità di disegno rispetto alla parte. */
  at: readonly [number, number, number];
  w: number;
  d: number;
  turn?: number;
  /** Chiave del ritaglio: le scritte uguali usano lo stesso. */
  key: string;
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
}

export interface Atlas {
  texture: THREE.Texture;
  /** Unisce i rettangoli con le scritte in una sola geometria, in metri. */
  geometry(labels: readonly Label[]): THREE.BufferGeometry;
}

const CELL = { w: 256, h: 128, columns: 4, rows: 8 };

export function createAtlas(): Atlas | null {
  const ctx = canvas(CELL.w * CELL.columns, CELL.h * CELL.rows);
  if (!ctx) return null;
  const cells = new Map<string, number>();
  const texture = canvasTexture(ctx, true);

  function cell(label: Label): [number, number] {
    let index = cells.get(label.key);
    const known = index !== undefined;
    index ??= cells.size;
    if (index >= CELL.columns * CELL.rows) throw new Error('Foglio delle scritte pieno');
    const [x, y] = [(index % CELL.columns) * CELL.w, Math.floor(index / CELL.columns) * CELL.h];
    if (!known) {
      cells.set(label.key, index);
      // Si disegna senza deformazioni: la larghezza virtuale segue la forma del rettangolo.
      const [width, height] = [(100 * label.w) / label.d, 100];
      ctx!.save();
      ctx!.beginPath();
      ctx!.rect(x, y, CELL.w, CELL.h);
      ctx!.clip();
      ctx!.setTransform(CELL.w / width, 0, 0, CELL.h / height, x, y);
      label.draw(ctx!, width, height);
      ctx!.restore();
      texture.needsUpdate = true;
    }
    return [x, y];
  }

  return {
    texture,
    geometry(labels) {
      const { width, height } = ctx.canvas;
      const planes = labels.map((label) => {
        const [x, y] = cell(label);
        const plane = new THREE.PlaneGeometry(label.w, label.d);
        const uv = plane.getAttribute('uv');
        for (let i = 0; i < uv.count; i++) {
          uv.setXY(
            i,
            (x + 1 + uv.getX(i) * (CELL.w - 2)) / width,
            1 - (y + 1 + (1 - uv.getY(i)) * (CELL.h - 2)) / height,
          );
        }
        plane.rotateX(-Math.PI / 2).rotateY((-(label.turn ?? 0) * Math.PI) / 2);
        plane.translate(...(label.at as [number, number, number]));
        return plane.scale(S, S, S);
      });
      const merged = mergeGeometries(planes)!;
      planes.forEach((plane) => plane.dispose());
      return merged;
    },
  };
}

/** Righe di testo stampato o inciso col laser. */
export function printed(lines: string, color: string, fill = 0.8): Label['draw'] {
  return (ctx, width, height) => {
    const rows = lines.split('\n');
    const widest = Math.max(...rows.map((row) => row.length));
    const size = Math.min((height * fill) / rows.length, (width * 0.92) / (widest * 0.62));
    ctx.font = `700 ${size}px "Arial Narrow", Arial, sans-serif`;
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    rows.forEach((row, i) =>
      ctx.fillText(row, width / 2, height / 2 + (i - (rows.length - 1) / 2) * size * 1.08),
    );
  };
}

/** Il disegno dei circuiti sul silicio: blocchi fitti dai riflessi diversi. */
export const dieFloorplan: Label['draw'] = (ctx, width, height) => {
  const random = seeded(41);
  ctx.fillStyle = '#1d2338';
  ctx.fillRect(0, 0, width, height);
  const colors = ['#2c3a63', '#3b3566', '#22405c', '#4a4470', '#2f4f6e', '#59506a'];
  const blocks = [
    [0.08, 0.08, 0.5, 0.42],
    [0.62, 0.08, 0.3, 0.2],
    [0.62, 0.31, 0.3, 0.19],
    [0.08, 0.54, 0.26, 0.38],
    [0.37, 0.54, 0.26, 0.38],
    [0.66, 0.54, 0.26, 0.38],
  ] as const;
  blocks.forEach(([x, y, w, h], i) => {
    ctx.fillStyle = colors[i]!;
    ctx.fillRect(x * width, y * height, w * width, h * height);
    ctx.fillStyle = 'rgba(190,200,255,0.2)';
    const step = 2 + Math.floor(random() * 3);
    for (let at = y + 0.02; at < y + h - 0.02; at += step / 100)
      ctx.fillRect((x + 0.015) * width, at * height, (w - 0.03) * width, height * 0.008);
  });
  // Piazzole di saldatura lungo il bordo.
  ctx.fillStyle = '#c9a86a';
  for (let i = 0; i < 18; i++) {
    const at = 0.05 + i * 0.052;
    for (const edge of [0.015, 0.955]) {
      ctx.fillRect(at * width, edge * height, width * 0.028, height * 0.028);
      ctx.fillRect(edge * width, at * height, width * 0.028, height * 0.028);
    }
  }
};

/** Il rame dorato sul supporto del processore, attorno al silicio. */
export const substrateArt: Label['draw'] = (ctx, width, height) => {
  const random = seeded(77);
  ctx.strokeStyle = 'rgba(200,170,90,0.6)';
  ctx.fillStyle = '#d8b566';
  ctx.lineWidth = 0.7;
  for (let side = 0; side < 4; side++) {
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.rotate((side * Math.PI) / 2);
    for (let i = -18; i <= 18; i++) {
      const x = i * 1.9;
      const bend = i * (0.45 + random() * 0.1);
      ctx.beginPath();
      ctx.moveTo(x, 22);
      ctx.lineTo(x, 26);
      ctx.lineTo(x + bend * 0.6, 34);
      ctx.lineTo(x + bend * 0.6, 40);
      ctx.stroke();
      ctx.fillRect(x + bend * 0.6 - 0.6, 39, 1.2, 2.4);
    }
    ctx.restore();
  }
  // Angolo del piedino 1.
  ctx.beginPath();
  ctx.moveTo(3, height - 3);
  ctx.lineTo(10, height - 3);
  ctx.lineTo(3, height - 10);
  ctx.fill();
};
