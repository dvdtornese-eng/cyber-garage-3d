// Pezzi della facciata: materiali propri (metallo, vetri, stanze dipinte) e la facciata continua a moduli.

import {
  AdditiveBlending,
  BoxGeometry,
  Color,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  type Texture,
} from 'three';
import { Batch, canvasTexture, random, roundedRect } from './kit';

export const NAVY = '#1b2c46';
export const ALU = '#b9c2cc';
export const CONCRETE = ['#cfc7b8', '#c8c0b1', '#d4cdbf', '#c3bbac'] as const;
export const ORANGE = '#fa9f0b';
export const CYAN = '#38c6e8';

export interface FacadeBatches {
  /** Metallo verniciato e alluminio: riflette il cielo. */
  metal: Batch;
  /** Gli interni dietro i vetri dei piani alti: un pezzo di stanza dipinta per modulo. */
  rooms: Batch;
  /** Vetro davanti alle stanze: si vede dentro, con sopra il riflesso. */
  pane: Batch;
}

export const createFacadeBatches = (): FacadeBatches => ({
  metal: new Batch(),
  rooms: new Batch(),
  pane: new Batch(),
});

export function facadeMaterials(upstairs: Texture) {
  const rooms = new MeshBasicMaterial({ map: upstairs, vertexColors: true });
  // Oltre 1: le finestre accese restano calde e chiare anche dopo la resa dei toni.
  rooms.color.setScalar(1.75);
  return {
    metal: new MeshStandardMaterial({ vertexColors: true, metalness: 0.65, roughness: 0.38 }),
    rooms,
    // Si somma a ciò che sta dietro: resta solo il riflesso, senza velare l'interno.
    pane: new MeshStandardMaterial({
      vertexColors: true,
      metalness: 1,
      roughness: 0.04,
      transparent: true,
      blending: AdditiveBlending,
      // La nebbia si sommerebbe anche dove la mappa è nera: riquadri chiari.
      fog: false,
      depthWrite: false,
    }),
  };
}

/** Una persona in controluce: braccia staccate dal busto, gambe aperte, un braccio che regge qualcosa. */
function person(ctx: CanvasRenderingContext2D, x: number, side: number): void {
  ctx.strokeStyle = ctx.fillStyle;
  ctx.lineCap = ctx.lineJoin = 'round';
  const limb = (width: number, ...points: [number, number][]) => {
    ctx.lineWidth = width;
    ctx.beginPath();
    points.forEach(([dx, y], i) => (i ? ctx.lineTo(x + dx, y) : ctx.moveTo(x + dx, y)));
    ctx.stroke();
  };
  ctx.beginPath();
  ctx.ellipse(x + side * 2, 197, 12, 15, side * 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(x - 5, 208, 10, 12);
  ctx.beginPath();
  ctx.moveTo(x - 8, 216);
  ctx.quadraticCurveTo(x - 24, 219, x - 22, 232);
  ctx.lineTo(x - 13, 270);
  ctx.lineTo(x - 16, 302);
  ctx.lineTo(x + 16, 302);
  ctx.lineTo(x + 13, 270);
  ctx.lineTo(x + 22, 232);
  ctx.quadraticCurveTo(x + 24, 219, x + 8, 216);
  ctx.fill();
  limb(9, [-side * 22, 228], [-side * 31, 262], [-side * 27, 298]);
  limb(9, [side * 22, 228], [side * 31, 258], [side * 48, 246]);
  ctx.fillRect(x + side * 48 - 9, 232, 18, 13);
  limb(12, [-8, 300], [-12, 340], [-15, 380]);
  limb(12, [8, 300], [13, 340], [12, 380]);
  limb(7, [-15, 382], [-24, 383]);
  limb(7, [12, 382], [21, 383]);
}

/**
 * Lo sfondo di una stanza, dipinto: pareti calde, banchi, scaffali, schermi e lampade. `bare` lascia solo
 * parete, luci e schermi: dove si guarda da vicino il resto ha volume (interiors.ts).
 */
export function roomTexture(seed: number, hall = false, bare = false): Texture {
  return canvasTexture(1024, 384, (ctx) => {
    const rand = random(seed);
    const wall = ctx.createLinearGradient(0, 0, 0, 384);
    wall.addColorStop(0, hall ? '#d9ad7c' : '#8a6c50');
    wall.addColorStop(0.55, hall ? '#f0cb98' : '#b08a64');
    wall.addColorStop(1, hall ? '#8a6647' : '#57412f');
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, 1024, 384);
    const glowAt = (x: number, y: number, r: number, color: string) => {
      const light = ctx.createRadialGradient(x, y, 0, x, y, r);
      light.addColorStop(0, color);
      light.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = light;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };
    for (let x = 90; x < 1024; x += 220) glowAt(x, 40, 190, 'rgba(255,214,150,0.55)');
    // Scaffali con scatole e strumenti.
    for (let shelf = 0; shelf < (bare ? 0 : hall ? 2 : 4); shelf++) {
      const x = hall ? 40 + shelf * 780 : 30 + shelf * 260 + rand() * 40;
      for (let level = 0; level < 3; level++) {
        const y = 110 + level * 62;
        ctx.fillStyle = '#2f241c';
        ctx.fillRect(x, y + 40, 170, 7);
        for (let at = x + 6; at < x + 150; at += 24 + rand() * 18) {
          ctx.fillStyle = ['#b9824f', '#3f5a5f', '#a5533a', '#d8cbb2', '#2f5a41'][Math.floor(rand() * 5)]!;
          const h = 16 + rand() * 24;
          ctx.fillRect(at, y + 40 - h, 14 + rand() * 14, h);
        }
      }
    }
    // Schermi accesi.
    for (let i = 0; i < 3; i++) {
      const x = hall ? 280 + i * 170 : 150 + i * 300 + rand() * 40;
      const y = hall ? 90 : 190;
      glowAt(x + 55, y + 34, 100, 'rgba(90,200,235,0.35)');
      ctx.fillStyle = '#12263a';
      ctx.fillRect(x, y, 112, 70);
      ctx.fillStyle = '#38c6e8';
      for (let line = 0; line < 5; line++) ctx.fillRect(x + 10, y + 12 + line * 11, 20 + rand() * 70, 4);
    }
    if (bare) return;
    // Banchi e persone al lavoro, in controluce.
    ctx.fillStyle = '#2b2119';
    ctx.fillRect(0, 292, 1024, 14);
    for (let x = 40; x < 1024; x += 190) ctx.fillRect(x, 300, 12, 84);
    for (let i = 0; i < (hall ? 2 : 3); i++) person(ctx, 130 + i * 320 + rand() * 90, rand() > 0.5 ? 1 : -1);
    if (hall) {
      // Scala a giorno: fianco, gradini di legno e corrimano.
      const rail = (x0: number, y0: number, x1: number, y1: number, width: number, color: string) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      };
      rail(712, 390, 982, 156, 16, '#4a3727');
      for (let step = 0; step < 9; step++) {
        const x = 700 + step * 30;
        const y = 372 - step * 26;
        ctx.fillStyle = '#d2a774';
        ctx.fillRect(x, y, 40, 8);
        ctx.fillStyle = '#5a412c';
        ctx.fillRect(x, y + 8, 40, 5);
        if (step % 2 === 0) rail(x + 20, y, x + 20, y - 66, 4, '#3a2c20');
      }
      rail(706, 312, 988, 68, 6, '#2b2119');
      ctx.fillStyle = ORANGE;
      ctx.fillRect(330, 316, 300, 8);
    }
  });
}

interface Curtain {
  cx: number;
  cz: number;
  w: number;
  d: number;
  r: number;
  y: number;
  h: number;
}

/**
 * Facciata continua lungo una pianta arrotondata: moduli di circa 1,5 m, montanti sporgenti, traversi,
 * solai a vista e qualche finestra accesa.
 */
export function curtainWall(batches: FacadeBatches, solid: Batch, wall: Curtain, seed: number): void {
  const { cx, cz, w, d, r, y, h } = wall;
  const shape = roundedRect(w, d, r);
  const count = Math.max(8, Math.round(shape.getLength() / 1.45));
  const points = shape.getSpacedPoints(count);
  const rand = random(seed);
  const tint = ['#345a85', '#2f527c', '#3a628e'];
  const color = new Color();
  // Le finestre accese stanno a gruppetti, con almeno tre buie fra l'uno e l'altro.
  let on = 0;
  let off = 1;
  for (let i = 0; i < count; i++) {
    const a = points[i]!;
    const b = points[(i + 1) % count]!;
    const [ax, az, bx, bz] = [cx + a.x, cz - a.y, cx + b.x, cz - b.y];
    const length = Math.hypot(bx - ax, bz - az);
    const angle = -Math.atan2(bz - az, bx - ax);
    const [mx, mz] = [(ax + bx) / 2, (az + bz) / 2];
    if (on === 0 && off === 0 && rand() < 0.3) on = 1 + Math.floor(rand() * 2);
    const lit = on > 0;
    if (lit && --on === 0) off = 3;
    else if (!lit && off > 0) off--;
    const inside = new PlaneGeometry(length - 0.02, h);
    const uv = inside.getAttribute('uv');
    const from = rand() * 0.8;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, from + uv.getX(k) * 0.18, uv.getY(k) * 0.84);
    const shade = lit ? color.set('#ffdcae').multiplyScalar(0.8 + rand() * 0.2) : color.set('#1b2842');
    batches.rooms.add(inside, `#${shade.getHexString()}`, mx, y + h / 2, mz, angle);
    const [ox, oz] = [Math.sin(angle) * 0.03, Math.cos(angle) * 0.03];
    const glass = new BoxGeometry(length - 0.02, h, 0.02);
    batches.pane.add(
      glass,
      lit ? '#1c3048' : tint[Math.floor(rand() * tint.length)]!,
      mx + ox,
      y + h / 2,
      mz + oz,
      angle,
    );
    batches.metal.add(new BoxGeometry(0.06, h, 0.2), ALU, ax, y + h / 2, az, angle);
    batches.metal.add(new BoxGeometry(length, 0.05, 0.12), NAVY, mx, y + h * 0.72, mz, angle);
  }
  // Solaio e davanzale a ogni piano: cemento sporgente con la scossalina di metallo.
  for (const level of [y, y + h]) {
    solid.slab(w + 0.36, d + 0.36, r + 0.18, 0.16, CONCRETE[0], cx, level - 0.08, cz);
    batches.metal.add(new PlaneGeometry(w - r * 2, 0.07), NAVY, cx, level, cz + d / 2 + 0.19);
  }
}
