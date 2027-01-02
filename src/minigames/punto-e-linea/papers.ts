// Le due carte di «Punto e linea»: il cartello delle lettere e la striscia dove restano i segni.

import { CanvasTexture, SRGBColorSpace } from 'three';
import type { TextKey } from '../../contracts';
import { MORSE } from './logic';

type Draw = CanvasRenderingContext2D;
type Text = (key: TextKey) => string;

export interface Paper {
  word: string;
  /** La lettera a cui si è (da 0); oltre l'ultima: parola finita. */
  at: number;
  signs: string;
  /** I segni sono quelli della lampada, non i propri. */
  lamp: boolean;
  /** Dopo un errore: le due strisce una sopra l'altra. */
  compare?: { expected: string; given: string; at: number } | undefined;
}

export function sheet(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return {
    texture,
    redraw(draw: (c: Draw) => void): void {
      const c = canvas.getContext('2d');
      if (!c) return;
      c.clearRect(0, 0, width, height);
      draw(c);
      texture.needsUpdate = true;
    },
  };
}

const INK = '#17212f';
const LAMP = '#1d57a8';
const RED = '#c8261b';

function write(c: Draw, text: string, x: number, y: number, size: number, color = INK, wide?: number): void {
  c.font = `800 ${size}px system-ui, sans-serif`;
  c.fillStyle = color;
  c.fillText(text, x, y, wide);
}

/** Punti tondi e linee lunghe. Torna il centro di ogni segno. */
function marks(c: Draw, signs: string, x: number, y: number, dot: number, color = INK): number[] {
  c.fillStyle = color;
  return [...signs].map((sign) => {
    const long = sign === '.' ? dot : dot * 2.4;
    c.beginPath();
    c.roundRect(x, y - dot / 2, long, dot, dot / 2);
    c.fill();
    const centre = x + long / 2;
    x += long + dot * 0.6;
    return centre;
  });
}

export function drawChart(c: Draw, t: Text, lit: string): void {
  c.fillStyle = '#f1e8d2';
  c.fillRect(0, 0, 848, 672);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  write(c, t('mg-morse.chart'), 424, 52, 58);
  Object.keys(MORSE).forEach((letter, i) => {
    const x = 12 + Math.floor(i / 4) * 278;
    const y = 104 + (i % 4) * 110;
    if (letter === lit) {
      c.fillStyle = '#ffc94d';
      c.fillRect(x, y, 268, 102);
      c.strokeStyle = INK;
      c.lineWidth = 7;
      c.strokeRect(x, y, 268, 102);
    }
    write(c, letter, x + 38, y + 54, 78);
    // 21: la O, la lettera più lunga, sta nella sua colonna.
    marks(c, MORSE[letter]!, x + 80, y + 52, 21);
  });
  write(c, t('mg-morse.times1'), 424, 580, 42, '#5a4a33', 820);
  write(c, t('mg-morse.times2'), 424, 635, 42, '#5a4a33', 820);
}

export function drawStrip(c: Draw, t: Text, paper: Paper): void {
  c.fillStyle = '#f7f0dc';
  c.fillRect(0, 0, 1180, 360);
  c.fillStyle = '#cfc3a4';
  for (let x = 20; x < 1180; x += 44) {
    c.fillRect(x, 8, 12, 6);
    c.fillRect(x, 346, 12, 6);
  }
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const { compare } = paper;
  if (compare) {
    const row = (label: string, signs: string, y: number, color: string) => {
      write(c, label, 130, y, 58, color, 230);
      const centre = marks(c, signs, 280, y, 70, color)[compare.at];
      if (centre === undefined) return;
      // Il segno che non torna è cerchiato: non conta solo il colore.
      c.strokeStyle = RED;
      c.lineWidth = 10;
      c.beginPath();
      c.ellipse(centre, y, signs[compare.at] === '.' ? 62 : 112, 66, 0, 0, Math.PI * 2);
      c.stroke();
    };
    row(t('mg-morse.want'), compare.expected, 100, '#1f6b34');
    row(t('mg-morse.got'), compare.given, 258, INK);
    return;
  }
  const letters = [...paper.word];
  letters.forEach((letter, i) => {
    const x = 590 + (i - (letters.length - 1) / 2) * 140;
    if (i === paper.at) {
      c.fillStyle = '#ffc94d';
      c.fillRect(x - 62, 22, 124, 150);
    }
    write(c, letter, x, 102, 128, i > paper.at ? '#a39a87' : INK);
    if (i < paper.at) {
      c.fillStyle = '#1f6b34';
      c.fillRect(x - 46, 165, 92, 10);
    }
  });
  const color = paper.lamp ? LAMP : INK;
  write(c, t(paper.lamp ? 'mg-morse.lamp' : 'mg-morse.you'), 130, 262, 52, color, 230);
  marks(c, paper.signs, 280, 262, 80, color);
}
