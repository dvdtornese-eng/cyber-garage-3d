// Il foglio dipinto dei palazzi: stanze accese, vetrine, porte, insegne, giunti di pietra e foglie.
// Una sola tela per una sola mesh: le tinte piatte pescano dalla tessera bianca.

import type { CanvasTexture } from 'three';
import { canvasTexture, random } from './kit';

/** Ritaglio del foglio: u0, v0 (in basso), u1, v1. */
export type Tile = readonly [u0: number, v0: number, u1: number, v1: number];

type Ctx = CanvasRenderingContext2D;
type Paint = (ctx: Ctx, w: number, h: number, rand: () => number) => void;

const SIZE = 2048;
const HIGH = 1536;
const GUTTER = 12;
const INK = '#1a1824';

/* ---------------------------------------------------------------- pennelli */

const fill = (ctx: Ctx, color: string | CanvasGradient, x: number, y: number, w: number, h: number) => {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
};

function vertical(ctx: Ctx, h: number, stops: string[]): CanvasGradient {
  const gradient = ctx.createLinearGradient(0, 0, 0, h);
  stops.forEach((color, i) => gradient.addColorStop(i / (stops.length - 1), color));
  return gradient;
}

/** Alone di una lampada. */
function glow(ctx: Ctx, x: number, y: number, r: number, color = '255, 232, 190'): void {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
  gradient.addColorStop(0, `rgba(${color}, 0.95)`);
  gradient.addColorStop(0.3, `rgba(${color}, 0.45)`);
  gradient.addColorStop(1, `rgba(${color}, 0)`);
  fill(ctx, gradient, x - r, y - r, r * 2, r * 2);
}

function disc(ctx: Ctx, color: string, x: number, y: number, rx: number, ry = rx, turn = 0): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
  ctx.fill();
}

/** Persona in controluce, coi piedi in (x, y) e alta `tall`. */
function person(ctx: Ctx, x: number, y: number, tall: number, color = '#3a2634'): void {
  const s = tall / 100;
  disc(ctx, color, x, y - 89 * s, 8 * s, 10 * s);
  ctx.beginPath();
  ctx.moveTo(x - 15 * s, y - 42 * s);
  ctx.quadraticCurveTo(x - 16 * s, y - 78 * s, x, y - 77 * s);
  ctx.quadraticCurveTo(x + 16 * s, y - 78 * s, x + 15 * s, y - 42 * s);
  ctx.fill();
  fill(ctx, color, x - 10 * s, y - 44 * s, 8 * s, 44 * s);
  fill(ctx, color, x + 2 * s, y - 44 * s, 8 * s, 44 * s);
}

function screen(ctx: Ctx, x: number, y: number, w: number, h: number, rand: () => number): void {
  fill(ctx, INK, x - 3, y - 3, w + 6, h + 6);
  fill(ctx, '#123a55', x, y, w, h);
  for (let i = 0; i < h / 7 - 1; i++)
    fill(ctx, rand() < 0.8 ? '#5fe0f5' : '#a6f05a', x + 4, y + 4 + i * 7, (w - 8) * (0.3 + rand() * 0.7), 3);
  fill(ctx, INK, x + w / 2 - 3, y + h + 3, 6, 9);
}

/** Ripiani con libri o scatole. */
function shelves(ctx: Ctx, x: number, y: number, w: number, h: number, rand: () => number): void {
  const tones = ['#b5564c', '#4f7d8c', '#d9b26a', '#6f8a5a', '#8b6aa0', '#e8d8c0', '#3f4a70'];
  fill(ctx, '#5c3a2c', x, y, w, h);
  const rows = Math.max(2, Math.round(h / 34));
  const step = h / rows;
  for (let r = 0; r < rows; r++) {
    const floor = y + (r + 1) * step - 5;
    for (let at = x + 4; at < x + w - 8;) {
      const wide = 4 + rand() * 7;
      const tall = step * (0.45 + rand() * 0.35);
      if (rand() < 0.86) fill(ctx, tones[Math.floor(rand() * tones.length)]!, at, floor - tall, wide, tall);
      at += wide + 1;
    }
    fill(ctx, '#3a2420', x, floor, w, 5);
  }
}

function pendant(ctx: Ctx, x: number, drop: number): void {
  fill(ctx, INK, x - 1, 0, 2, drop);
  glow(ctx, x, drop + 8, 46);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.moveTo(x - 4, drop - 6);
  ctx.lineTo(x + 4, drop - 6);
  ctx.lineTo(x + 14, drop + 6);
  ctx.lineTo(x - 14, drop + 6);
  ctx.fill();
  disc(ctx, '#fff6dc', x, drop + 7, 9, 3);
}

function plant(ctx: Ctx, x: number, y: number, size: number, rand: () => number): void {
  fill(ctx, '#3b2f36', x - size * 0.28, y - size * 0.4, size * 0.56, size * 0.4);
  for (let i = 0; i < 22; i++)
    disc(
      ctx,
      rand() < 0.5 ? '#3f5a3c' : '#5c7a46',
      x + (rand() - 0.5) * size * 0.8,
      y - size * (0.55 + rand() * 0.75),
      size * 0.2,
      size * 0.08,
      rand() * 3,
    );
}

/** Telaio scuro del serramento, con montanti e traverso. */
function frame(ctx: Ctx, w: number, h: number, mullions: number[], transom = 0): void {
  ctx.strokeStyle = INK;
  ctx.lineWidth = 12;
  ctx.strokeRect(0, 0, w, h);
  // L'ombra dell'imbotte: il vetro sta indietro rispetto al muro.
  fill(ctx, 'rgba(14, 10, 24, 0.45)', 0, 0, w, 13);
  fill(ctx, 'rgba(14, 10, 24, 0.3)', 0, 0, 12, h);
  for (const at of mullions) fill(ctx, INK, w * at - 3, 0, 6, h);
  if (transom) fill(ctx, INK, 0, h * transom - 3, w, 6);
}

/* ------------------------------------------------------------------ stanze */

const WALLS = [
  ['#8a4f34', '#f7b566', '#d98a4e'],
  ['#93633f', '#ffd595', '#c98d5c'],
  ['#6d4a52', '#e9a27a', '#a96458'],
  ['#2f4a62', '#6fa7b4', '#3c5a70'],
];

/** Stanza di un piano alto, vista da sotto: soffitto, parete e ciò che spunta dal davanzale. */
function room(variant: number): Paint {
  return (ctx, w, h, rand) => {
    fill(ctx, vertical(ctx, h, WALLS[variant % 4]!), 0, 0, w, h);
    fill(ctx, 'rgba(40, 18, 22, 0.55)', 0, h - 26, w, 26);
    const lamp = w * (0.3 + rand() * 0.4);
    glow(ctx, lamp, h * 0.14, w * 0.55);
    fill(ctx, '#fff3d6', lamp - 22, h * 0.09, 44, 7);
    if (variant === 0) {
      shelves(ctx, 16, 68, 66, 100, rand);
      person(ctx, w * 0.68, h + 6, 112);
      screen(ctx, w * 0.42, 116, 44, 30, rand);
    } else if (variant === 1) {
      shelves(ctx, 14, 48, w - 90, 122, rand);
      plant(ctx, w - 40, h - 12, 62, rand);
    } else if (variant === 2) {
      // Tende raccolte e lampada da terra.
      for (const side of [0, w - 46])
        for (let i = 0; i < 4; i++)
          fill(ctx, i % 2 ? '#7a2f46' : '#95405a', side + i * 11.5, 0, 12, h - i * 3);
      glow(ctx, w * 0.6, 96, 56);
      fill(ctx, INK, w * 0.6 - 2, 96, 4, 90);
      disc(ctx, '#ffe9b8', w * 0.6, 92, 17, 11);
    } else if (variant === 3) {
      screen(ctx, 26, 84, 62, 42, rand);
      screen(ctx, 104, 96, 48, 34, rand);
      fill(ctx, '#241d2e', 0, 146, w, 10);
      person(ctx, w * 0.45, h + 22, 104, '#1c2234');
    } else if (variant === 4) {
      // Veneziana abbassata a metà.
      fill(ctx, '#e9c9a0', 0, 0, w, h * 0.42);
      for (let y = 4; y < h * 0.42; y += 10) fill(ctx, 'rgba(96, 52, 40, 0.55)', 0, y, w, 3);
      plant(ctx, 44, h - 8, 58, rand);
      person(ctx, w * 0.7, h + 14, 100);
    } else if (variant === 5) {
      fill(ctx, '#f3ead9', 38, 56, 112, 66);
      for (let i = 0; i < 4; i++)
        fill(ctx, i % 2 ? '#3f7fa8' : '#b5564c', 48, 66 + i * 13, 30 + rand() * 60, 4);
      person(ctx, 46, h + 16, 108);
      person(ctx, 140, h + 24, 100, '#4a3040');
    } else if (variant === 6) {
      // Armadio di rete con le spie.
      fill(ctx, '#161c2c', 100, 46, 70, h - 46);
      for (let y = 56; y < h - 10; y += 14) {
        fill(ctx, '#2b3550', 106, y, 58, 9);
        fill(ctx, rand() < 0.7 ? '#5fe0f5' : '#a6f05a', 110 + rand() * 40, y + 3, 8, 3);
      }
      person(ctx, 56, h + 4, 112, '#1c2234');
    } else {
      pendant(ctx, w * 0.28, 52);
      pendant(ctx, w * 0.72, 62);
      fill(ctx, '#4a2c28', 14, 140, w - 28, 8);
      fill(ctx, '#4a2c28', 40, 146, 10, 46);
      fill(ctx, '#4a2c28', w - 50, 146, 10, 46);
      disc(ctx, '#8a3f4a', 70, 134, 9, 7);
    }
    frame(ctx, w, h, [variant % 2 ? 0.5 : 0.62], variant % 3 === 0 ? 0.3 : 0);
  };
}

/** Vetro spento: rispecchia il cielo del tramonto. */
function dark(variant: number): Paint {
  return (ctx, w, h, rand) => {
    const skies = [
      ['#5d4d74', '#33416a', '#141d38', '#111830'],
      ['#2c3f6e', '#24345c', '#131c36', '#0f162c'],
      ['#a86f7e', '#62527a', '#222c50', '#141a34'],
    ];
    fill(ctx, vertical(ctx, h, skies[variant]!), 0, 0, w, h);
    ctx.fillStyle = 'rgba(190, 190, 235, 0.14)';
    for (const at of [0.05 + rand() * 0.2, 0.55 + rand() * 0.2]) {
      ctx.beginPath();
      ctx.moveTo(w * at, h);
      ctx.lineTo(w * (at + 0.14), h);
      ctx.lineTo(w * (at + 0.5), 0);
      ctx.lineTo(w * (at + 0.36), 0);
      ctx.fill();
    }
    // Le cime degli alberi e dei tetti di fronte.
    for (let x = 0; x < w; x += 14) fill(ctx, 'rgba(10, 12, 26, 0.55)', x, h - 18 - rand() * 30, 16, 50);
    frame(ctx, w, h, [0.5], variant === 1 ? 0.3 : 0);
  };
}

/** Ufficio lungo, per le facciate continue. */
function office(variant: number): Paint {
  return (ctx, w, h, rand) => {
    fill(ctx, vertical(ctx, h, WALLS[variant ? 1 : 0]!), 0, 0, w, h);
    fill(ctx, 'rgba(36, 20, 34, 0.6)', 0, 0, w, 24);
    for (let x = 30; x < w - 40; x += 96) {
      glow(ctx, x + 32, 24, 54);
      fill(ctx, '#fff6dc', x, 20, 64, 6);
    }
    if (variant) {
      // Sala riunioni: schermo a parete e gente attorno al tavolo.
      screen(ctx, w * 0.36, 52, 108, 58, rand);
      for (const x of [66, 118, 262, 318]) person(ctx, x, 190, 92 + rand() * 14);
      fill(ctx, '#4a2c28', 44, 146, w - 88, 11);
      for (const x of [70, w - 82]) fill(ctx, '#4a2c28', x, 156, 12, h - 156);
      plant(ctx, 24, h - 6, 60, rand);
      frame(ctx, w, h, [0.25, 0.5, 0.75]);
      return;
    }
    for (let i = 0; i < 3; i++) {
      const x = 28 + i * 118 + rand() * 20;
      if (rand() < 0.7) person(ctx, x + 54, h + 14, 108);
      screen(ctx, x, 110, 42, 30, rand);
      fill(ctx, '#3a2428', x - 14, 150, 86, 8);
      fill(ctx, '#3a2428', x - 8, 156, 6, 36);
    }
    plant(ctx, w - 30, h - 6, 56, rand);
    frame(ctx, w, h, [0.25, 0.5, 0.75]);
  };
}

/* ----------------------------------------------------------------- vetrine */

function shop(variant: number): Paint {
  return (ctx, w, h, rand) => {
    const wall = [
      ['#4a2a2c', '#c97f4a', '#7d4a36'],
      ['#14283c', '#2f6478', '#1d3448'],
      ['#4f3226', '#d9a262', '#8a5a3c'],
      ['#3a3048', '#9a6a70', '#544058'],
      ['#6a4a3a', '#f2c78a', '#a9764e'],
    ][variant]!;
    fill(ctx, vertical(ctx, h, wall), 0, 0, w, h);
    fill(ctx, 'rgba(30, 14, 20, 0.6)', 0, h - 34, w, 34);
    if (variant === 0) {
      // Il caffè: lavagna, bancone, macchina, tavolini.
      fill(ctx, '#2a2a30', 24, 58, 96, 62);
      for (let i = 0; i < 5; i++) fill(ctx, '#e8dcc0', 34, 68 + i * 10, 30 + rand() * 46, 2);
      shelves(ctx, 196, 56, 104, 70, rand);
      for (const x of [66, 160, 252]) pendant(ctx, x, 44 + (x % 3) * 8);
      person(ctx, 214, 196, 92);
      fill(ctx, '#7a4630', 150, 168, 170, 62);
      for (let x = 158; x < 316; x += 16) fill(ctx, '#5c3222', x, 172, 3, 58);
      fill(ctx, '#e6c79a', 144, 162, 176, 8);
      fill(ctx, '#b9c2cc', 266, 130, 36, 32);
      disc(ctx, INK, 284, 146, 7);
      fill(ctx, INK, 40, 190, 70, 6);
      fill(ctx, INK, 72, 190, 6, 44);
      person(ctx, 34, 236, 84, '#2e1d28');
    } else if (variant === 1) {
      // Il laboratorio: schermi, scaffale di apparati, banco.
      for (const x of [34, 122, 210]) screen(ctx, x, 62 + (x % 5) * 4, 70, 48, rand);
      for (let y = 140; y < 176; y += 14)
        for (let x = 236; x < 300; x += 22) {
          fill(ctx, '#202a44', x, y, 18, 10);
          fill(ctx, '#a6f05a', x + 4, y + 3, 4, 3);
        }
      glow(ctx, 160, 14, 120, '150, 230, 255');
      fill(ctx, '#e8fbff', 90, 8, 140, 7);
      person(ctx, 104, 232, 118, '#111a2c');
      fill(ctx, '#c9b28a', 20, 180, 196, 9);
      fill(ctx, '#3a3448', 34, 189, 9, 50);
      fill(ctx, '#3a3448', 192, 189, 9, 50);
      screen(ctx, 140, 148, 46, 30, rand);
    } else if (variant === 2) {
      // La libreria.
      shelves(ctx, 14, 40, 120, 182, rand);
      shelves(ctx, 214, 40, 92, 182, rand);
      pendant(ctx, 174, 66);
      person(ctx, 178, 224, 108);
      fill(ctx, '#4a2c28', 120, 188, 110, 8);
      fill(ctx, '#4a2c28', 130, 194, 8, 40);
      fill(ctx, '#4a2c28', 212, 194, 8, 40);
      disc(ctx, '#ffe9b8', 142, 180, 11, 8);
    } else if (variant === 3) {
      // L'officina: parete attrezzata, un robot sul banco.
      fill(ctx, '#6d5468', 30, 50, 180, 100);
      for (let i = 0; i < 16; i++) {
        const x = 42 + (i % 8) * 21;
        const y = 62 + Math.floor(i / 8) * 42;
        fill(ctx, '#201a2a', x, y, 5, 22 + rand() * 14);
        disc(ctx, '#201a2a', x + 2, y, 7, 5);
      }
      pendant(ctx, 250, 56);
      fill(ctx, '#d9d4cc', 238, 138, 34, 30);
      disc(ctx, '#d9d4cc', 255, 126, 18, 15);
      disc(ctx, '#38c6e8', 249, 125, 4);
      disc(ctx, '#38c6e8', 262, 125, 4);
      fill(ctx, '#8a5a3c', 16, 168, 290, 10);
      fill(ctx, '#2c2436', 30, 178, 12, 60);
      fill(ctx, '#2c2436', 280, 178, 12, 60);
      person(ctx, 120, 240, 112, '#1c2234');
    } else {
      // L'atrio: banco d'accoglienza, scala, pianta.
      for (let i = 0; i < 9; i++) fill(ctx, '#7a5440', 196 + i * 13, 206 - i * 17, 124, 7);
      for (const x of [70, 140]) pendant(ctx, x, 48);
      fill(ctx, '#1b2c46', 56, 66, 100, 34);
      for (let i = 0; i < 3; i++) disc(ctx, '#5fe0f5', 82 + i * 24, 83, 7);
      person(ctx, 120, 190, 80);
      fill(ctx, '#3a2a34', 54, 164, 134, 62);
      fill(ctx, '#f0d9b0', 48, 158, 146, 8);
      fill(ctx, '#5fe0f5', 62, 214, 118, 4);
      plant(ctx, 30, 232, 78, rand);
    }
    frame(ctx, w, h, variant === 4 ? [0.33, 0.67] : [0.64], 0.16);
  };
}

/** Porta a vetri a due ante, con l'atrio acceso dietro. */
function door(variant: number): Paint {
  return (ctx, w, h, rand) => {
    fill(ctx, vertical(ctx, h, variant ? ['#5a3a3a', '#f0b878', '#8a5a46'] : WALLS[1]!), 0, 0, w, h);
    glow(ctx, w / 2, 72, 130);
    if (variant) shelves(ctx, 26, 118, 70, 120, rand);
    else for (let i = 0; i < 8; i++) fill(ctx, '#8a5c40', 30 + i * 12, h - 70 - i * 18, 100, 6);
    plant(ctx, w - 52, h - 30, 80, rand);
    fill(ctx, 'rgba(40, 18, 22, 0.5)', 0, h - 36, w, 36);
    // Ante, sopraluce, zoccoli e maniglioni d'acciaio.
    frame(ctx, w, h, [0.5], 0.2);
    for (const x of [16, w / 2 + 6]) {
      ctx.strokeStyle = '#2a3044';
      ctx.lineWidth = 10;
      ctx.strokeRect(x, h * 0.2 + 12, w / 2 - 22, h * 0.8 - 20);
      fill(ctx, '#2a3044', x, h - 30, w / 2 - 22, 24);
    }
    for (const x of [w / 2 - 22, w / 2 + 15]) fill(ctx, '#e4eaf2', x, h * 0.48, 7, 78);
    ctx.fillStyle = 'rgba(210, 220, 255, 0.13)';
    ctx.beginPath();
    ctx.moveTo(30, h);
    ctx.lineTo(70, h);
    ctx.lineTo(150, h * 0.2);
    ctx.lineTo(110, h * 0.2);
    ctx.fill();
  };
}

/* ----------------------------------------------------------------- insegne */

export const SIGNS = [
  'OFFICINA DATI',
  'CAFFÈ PIXEL',
  'LABORATORIO RETI',
  'BIBLIOTECA',
  'RIPARAZIONI',
  'CENTRO STUDI',
  'ATELIER BIT',
  'CASA NODO',
] as const;
export const BLADES = ['CAFFÈ', 'LAB', 'LIBRI', 'HUB'] as const;

const NEON = ['#7fe9ff', '#ffe8c4'];

function sign(text: string, variant: number): Paint {
  return (ctx, w, h) => {
    fill(ctx, vertical(ctx, h, ['#22304e', '#131a30']), 0, 0, w, h);
    ctx.strokeStyle = '#8c97ad';
    ctx.lineWidth = 5;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.font = '700 54px Archivo, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const color = NEON[variant % 2]!;
    // Un contorno largo e leggero fa l'alone del neon.
    ctx.strokeStyle = variant % 2 ? 'rgba(255, 200, 140, 0.25)' : 'rgba(56, 198, 232, 0.3)';
    ctx.lineWidth = 12;
    ctx.lineJoin = 'round';
    ctx.strokeText(text, w / 2 + 18, h / 2 + 3, w - 90);
    ctx.fillStyle = color;
    ctx.fillText(text, w / 2 + 18, h / 2 + 3, w - 90);
    disc(ctx, variant % 2 ? '#38c6e8' : '#ffe8c4', 30, h / 2, 9);
  };
}

function blade(text: string, variant: number): Paint {
  return (ctx, w, h) => {
    fill(ctx, '#17203a', 0, 0, w, h);
    ctx.strokeStyle = NEON[variant % 2]!;
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = NEON[variant % 2]!;
    ctx.font = '800 54px Archivo, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const step = (h - 70) / text.length;
    [...text].forEach((letter, i) => ctx.fillText(letter, w / 2, 37 + step * (i + 0.5)));
  };
}

/* ---------------------------------------------------- muri, lastre, foglie */

/** Blocchi a giunti sfalsati, chiari: il colore lo dà la facciata. */
function courses(columns: number, rows: number, joint: number, spread: number): Paint {
  return (ctx, w, h, rand) => {
    fill(ctx, '#8e868a', 0, 0, w, h);
    const bw = w / columns;
    const bh = h / rows;
    for (let r = 0; r < rows; r++)
      for (let c = -1; c < columns; c++) {
        const x = (c + (r % 2) * 0.5) * bw;
        // Lo stesso tono ai due capi, così il disegno si ripete senza stacchi.
        const tone = 236 - random(((c + columns) % columns) * 31 + r * 7 + 5)() * spread;
        fill(
          ctx,
          `rgb(${tone}, ${tone - 3}, ${tone - 5})`,
          x + joint / 2,
          r * bh + joint / 2,
          bw - joint,
          bh - joint,
        );
        fill(ctx, 'rgba(255, 255, 255, 0.75)', x + joint / 2, r * bh + joint / 2, bw - joint, 2);
        fill(ctx, 'rgba(40, 30, 40, 0.18)', x + joint / 2, (r + 1) * bh - joint / 2 - 4, bw - joint, 4);
      }
    for (let i = 0; i < 900; i++)
      fill(
        ctx,
        rand() < 0.5 ? 'rgba(60, 40, 50, 0.14)' : 'rgba(255, 250, 240, 0.2)',
        rand() * w,
        rand() * h,
        3,
        3,
      );
  };
}

/** Lastre di metallo con fughe e viti. */
const panels: Paint = (ctx, w, h) => {
  fill(ctx, '#77727e', 0, 0, w, h);
  for (let r = 0; r < 2; r++)
    for (let c = 0; c < 3; c++) {
      const x = (c * w) / 3 + 3;
      const y = (r * h) / 2 + 3;
      const tone = 224 + ((c + r * 2) % 3) * 9;
      fill(ctx, `rgb(${tone}, ${tone}, ${tone + 4})`, x, y, w / 3 - 6, h / 2 - 6);
      fill(ctx, '#ffffff', x, y, w / 3 - 6, 2);
      for (const dx of [8, w / 3 - 15])
        for (const dy of [8, h / 2 - 15]) disc(ctx, '#6c6874', x + dx, y + dy, 2.5);
    }
};

/** Foglie fitte su fondo trasparente. */
function leaves(tall: boolean): Paint {
  return (ctx, w, h, rand) => {
    const count = tall ? 700 : 520;
    for (let i = 0; i < count; i++) {
      const lift = rand();
      // Cespuglio a cupola oppure cipresso a punta.
      const half = tall ? (1 - lift * 0.85) * w * 0.4 : Math.sqrt(1 - lift * lift * 0.85) * w * 0.44;
      const x = w / 2 + (rand() * 2 - 1) * half;
      const y = h - 12 - lift * (h - 28);
      const light = 14 + lift * 26 + rand() * 14;
      disc(ctx, `hsl(${92 + rand() * 40}, 32%, ${light}%)`, x, y, 11, 5, rand() * 3.14);
    }
    if (tall) return;
    for (let i = 0; i < 14; i++)
      disc(ctx, rand() < 0.5 ? '#f4efe4' : '#b09ae0', 30 + rand() * (w - 60), 40 + rand() * (h - 90), 5);
  };
}

/* ------------------------------------------------------------------ foglio */

export interface Atlas {
  texture: CanvasTexture;
  white: Tile;
  rooms: Tile[];
  darks: Tile[];
  offices: Tile[];
  shops: Tile[];
  doors: Tile[];
  signs: Tile[];
  blades: Tile[];
  stone: Tile;
  brick: Tile;
  panel: Tile;
  paving: Tile;
  bush: Tile;
  cypress: Tile;
}

export function paintAtlas(): Atlas {
  const jobs: [x: number, y: number, w: number, h: number, paint: Paint][] = [];
  let x = GUTTER;
  let y = GUTTER;
  let shelf = 0;
  // A ripiani: da sinistra a destra, poi si scende.
  const tile = (w: number, h: number, paint: Paint): Tile => {
    if (x + w + GUTTER > SIZE) {
      x = GUTTER;
      y += shelf + GUTTER * 2;
      shelf = 0;
    }
    jobs.push([x, y, w, h, paint]);
    const at: Tile = [x / SIZE, 1 - (y + h) / HIGH, (x + w) / SIZE, 1 - y / HIGH];
    x += w + GUTTER * 2;
    shelf = Math.max(shelf, h);
    return at;
  };
  const several = <T>(list: readonly T[], make: (item: T, i: number) => Tile) => list.map(make);

  const solid = tile(16, 16, (ctx, w, h) => fill(ctx, '#ffffff', 0, 0, w, h));
  const centre = [(solid[0] + solid[2]) / 2, (solid[1] + solid[3]) / 2] as const;
  const atlas = {
    white: [...centre, ...centre] as Tile,
    rooms: several([0, 1, 2, 3, 4, 5, 6, 7], (i) => tile(192, 192, room(i))),
    darks: several([0, 1, 2], (i) => tile(192, 192, dark(i))),
    offices: several([0, 1], (i) => tile(384, 192, office(i))),
    shops: several([0, 1, 2, 3, 4], (i) => tile(320, 256, shop(i))),
    doors: several([0, 1], (i) => tile(256, 320, door(i))),
    signs: several(SIGNS, (text, i) => tile(480, 96, sign(text, i))),
    blades: several(BLADES, (text, i) => tile(96, 384, blade(text, i))),
    stone: tile(256, 256, courses(2, 4, 5, 34)),
    brick: tile(256, 256, courses(6, 16, 3, 60)),
    panel: tile(256, 256, panels),
    paving: tile(256, 256, courses(4, 6, 5, 56)),
    bush: tile(256, 192, leaves(false)),
    cypress: tile(128, 256, leaves(true)),
  };

  const texture = canvasTexture(SIZE, HIGH, (ctx) => {
    jobs.forEach(([left, top, w, h, paint], i) => {
      ctx.save();
      ctx.translate(left, top);
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.clip();
      paint(ctx, w, h, random(101 + i * 977));
      ctx.restore();
      // Il bordo si allunga fuori dalla tessera: da lontano non si mescola con la vicina.
      const g = GUTTER;
      const { canvas } = ctx;
      ctx.drawImage(canvas, left, top, 1, h, left - g, top, g, h);
      ctx.drawImage(canvas, left + w - 1, top, 1, h, left + w, top, g, h);
      ctx.drawImage(canvas, left - g, top, w + g * 2, 1, left - g, top - g, w + g * 2, g);
      ctx.drawImage(canvas, left - g, top + h - 1, w + g * 2, 1, left - g, top + h, w + g * 2, g);
    });
  });
  return { texture, ...atlas };
}
