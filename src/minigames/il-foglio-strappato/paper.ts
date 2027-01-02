// La carta: tutti i fogli dipinti su una sola tela (davanti, dietro, l'altro foglio), così ogni pezzo costa
// un disegno solo.

import type { TextKey } from '../../contracts';
import { seeded } from '../shell/random';
import type { Sheet } from './logic';

/** Pixel della tela per ogni unità della scena. */
const K = 230;
/** Fasce della tela, dall'alto: davanti, dietro, altro foglio davanti e dietro. */
export const PAGES = 4;

export interface Atlas {
  canvas: HTMLCanvasElement;
  /** Coordinate di tessitura del punto (x, y) del foglio, misurato dal centro, nella fascia `page`. */
  uv(page: number, x: number, y: number): [number, number];
}

export function paintPaper(sheet: Sheet, t: (key: TextKey) => string): Atlas {
  const width = sheet.rules.cols * sheet.w;
  const { height } = sheet;
  const short = height < 1.4;
  /** Le righe di scritta, dal bordo di sopra; quella a metà al livello 6 è tagliata in due. */
  const rows = short ? [0.4, height / 2, 0.8] : [0.47, height / 2, 1.08, 1.36];
  const head = short ? 0.15 : 0.18;
  const wide = Math.ceil(width * K);
  const band = Math.ceil(height * K) + 8;
  const canvas = document.createElement('canvas');
  canvas.width = wide;
  // In fondo una striscia di carta nuda, per lo spessore.
  canvas.height = band * PAGES + 16;
  const c = canvas.getContext('2d')!;
  const random = seeded(sheet.doc + 7);

  /** Scritta distesa da `from` a `to`: le parole si allargano finché toccano il bordo. */
  function spread(text: string, from: number, to: number, y: number): void {
    const words = text.split(' ');
    const room = (to - from) * K;
    const long = c.measureText(text).width;
    const squeeze = Math.min(1, room / long);
    const gap = c.measureText(' ').width + Math.max(0, room - long) / Math.max(1, words.length - 1);
    let x = 0;
    c.save();
    c.translate(from * K, y * K);
    c.scale(squeeze, 1);
    for (const word of words) {
      c.fillText(word, x, 0);
      x += c.measureText(word).width + gap;
    }
    c.restore();
  }

  function wave(from: number, to: number, y: number, color: string): void {
    c.strokeStyle = color;
    c.lineWidth = 0.016 * K;
    c.beginPath();
    for (let x = from; x <= to; x += 0.04) c.lineTo(x * K, (y + Math.sin(x * 6.3) * 0.018) * K);
    c.stroke();
  }

  function paper(color: string): void {
    c.fillStyle = color;
    c.fillRect(0, 0, wide, band);
    for (let i = 0; i < wide * 3; i++) {
      c.fillStyle = i % 3 ? 'rgba(125,104,70,0.1)' : 'rgba(255,255,255,0.55)';
      c.fillRect(random() * wide, random() * band, 2 + random() * 3, 1.5);
    }
  }

  /** L'alone del caffè: due giri di tazza e qualche goccia. */
  function stain(x: number, y: number, strength: number): void {
    c.save();
    c.globalAlpha = strength;
    // La tazza è in scala col foglio.
    c.translate(x * K, y * K);
    c.scale(height / 1.6, height / 1.6);
    c.translate(-x * K, -y * K);
    const at = c.createRadialGradient(x * K, y * K, 0.2 * K, x * K, y * K, 0.52 * K);
    at.addColorStop(0, 'rgba(160,100,45,0.14)');
    at.addColorStop(0.82, 'rgba(150,90,35,0.3)');
    at.addColorStop(1, 'rgba(150,90,35,0)');
    c.fillStyle = at;
    c.fillRect((x - 0.6) * K, (y - 0.6) * K, 1.2 * K, 1.2 * K);
    c.strokeStyle = 'rgba(112,62,22,0.55)';
    for (const [radius, thick, from, to] of [
      [0.47, 0.022, 0, 5.6],
      [0.44, 0.012, 2.4, 7.4],
    ] as const) {
      c.lineWidth = thick * K;
      c.beginPath();
      c.arc(x * K, y * K, radius * K, from, to);
      c.stroke();
    }
    c.fillStyle = 'rgba(112,62,22,0.5)';
    for (let i = 0; i < 7; i++) {
      c.beginPath();
      c.arc(
        (x + 0.5 + random() * 0.18) * K,
        (y - 0.3 + random() * 0.5) * K,
        (0.008 + random() * 0.02) * K,
        0,
        7,
      );
      c.fill();
    }
    c.restore();
  }

  /** Una pagina scritta: titolo, righe fino al bordo e due segni a penna. */
  function write(text: string, left: number, right: number, ink: string, marks: boolean): void {
    const [title, ...all] = text.split('|');
    const lines = all.slice(0, rows.length);
    c.fillStyle = ink;
    c.textBaseline = 'middle';
    let size = 0.17;
    const set = () => (c.font = `600 ${size * K}px "Segoe Print", "Comic Sans MS", system-ui, sans-serif`);
    set();
    const longest = Math.max(...lines.map((line) => c.measureText(line).width));
    size *= Math.min(1, ((width - left - right) * K) / longest);
    set();
    lines.forEach((line, i) => spread(line, left, width - right, rows[i]!));
    c.font = `800 ${0.18 * K}px system-ui, sans-serif`;
    spread(title!.toUpperCase(), left, width - right, head);
    wave(left, width - right, head + 0.11, ink);
    if (!marks) return;
    wave(left, width - right, height - (short ? 0.09 : 0.1), '#b13a2c');
    // Un cerchio a penna rossa, a cavallo di più strisce e della metà del foglio.
    c.strokeStyle = '#b13a2c';
    c.lineWidth = 0.018 * K;
    c.beginPath();
    c.ellipse(width * 0.66 * K, height * 0.58 * K, 0.62 * K, height * 0.23 * K, -0.12, 0.3, 6.5);
    c.stroke();
  }

  const spot = [width * (0.32 + random() * 0.3), height * (0.42 + random() * 0.18)] as const;
  const names = ['lista', 'turni', 'ricetta'];
  const name = names[sheet.doc]!;
  for (let page = 0; page < PAGES; page++) {
    c.save();
    c.translate(0, page * band + 4);
    c.beginPath();
    c.rect(0, -4, wide, band);
    c.clip();
    paper(page < 2 ? '#eee7d3' : '#e9e8df');
    if (page === 0) {
      write(t(`mg-foglio.${name}`), 0.3, 0.07, '#1c2c66', true);
      if (sheet.rules.stain) stain(spot[0], spot[1], 1);
    } else if (page === 1) {
      // Il retro si legge voltando: il margine sta a destra.
      if (sheet.rules.twoSides) {
        write(t(`mg-foglio.${name}.retro`), 0.07, 0.3, '#24513a', false);
        stain(width - spot[0], spot[1], 0.4);
      }
    } else {
      c.fillStyle = 'rgba(60,110,190,0.45)';
      for (let y = 0.14; y < height; y += 0.165) c.fillRect(0, y * K, wide, 0.012 * K);
      if (page === 2 || sheet.rules.twoSides) write(t('mg-foglio.altro'), 0.16, 0.08, '#2c2a2a', false);
    }
    c.restore();
  }
  // Lo spessore a sinistra, la sfilacciatura chiara a destra.
  c.fillStyle = '#cbc1a6';
  c.fillRect(0, band * PAGES, wide / 2, 16);
  c.fillStyle = '#fffdf2';
  c.fillRect(wide / 2, band * PAGES, wide / 2, 16);

  return {
    canvas,
    uv: (page, x, y) => [
      (x + width / 2) / width,
      1 - (y < -9 ? band * PAGES + 8 : page * band + 4 + (y + height / 2) * K) / canvas.height,
    ],
  };
}
