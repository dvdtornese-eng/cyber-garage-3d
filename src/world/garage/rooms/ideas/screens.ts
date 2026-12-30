// Figure della lavagna luminosa e degli schermi.

import type { CanvasTexture } from 'three';
import { canvasTexture, seeded } from '../../kit';

const FONT = '"Archivo Narrow", "Arial Narrow", Arial, sans-serif';
const INKS = ['#fa9f0b', '#38d0ff', '#8fdc14', '#7fb2ff', '#fa9f0b', '#38d0ff'];

function backdrop(c: CanvasRenderingContext2D, w: number, h: number): void {
  const fill = c.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, w * 0.6);
  fill.addColorStop(0, '#12385c');
  fill.addColorStop(1, '#081522');
  c.fillStyle = fill;
  c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(130,200,255,0.16)';
  for (let x = 24; x < w; x += 32) for (let y = 24; y < h; y += 32) c.fillRect(x - 1, y - 1, 3, 3);
}

/** Mappa concettuale: riquadri accesi e collegamenti con la freccia. */
export function mapTexture(center: string, labels: readonly string[]): CanvasTexture {
  return canvasTexture(1536, 576, (c) => {
    backdrop(c, 1536, 576);
    const spots = labels.map((label, i) => {
      const angle = (i / labels.length) * Math.PI * 2 - 0.52;
      return { label, x: 768 + Math.cos(angle) * 545, y: 288 + Math.sin(angle) * 200, ink: INKS[i % 6]! };
    });
    c.lineCap = 'round';
    c.shadowBlur = 18;
    for (const { x, y, ink } of spots) {
      c.strokeStyle = c.shadowColor = ink;
      c.lineWidth = 6;
      c.beginPath();
      c.moveTo(768, 288);
      c.quadraticCurveTo((768 + x) / 2, y, x, y);
      c.stroke();
    }
    const card = (label: string, x: number, y: number, w: number, h: number, ink: string, size: number) => {
      c.shadowBlur = 22;
      c.shadowColor = c.strokeStyle = ink;
      c.fillStyle = '#0a1a2a';
      c.lineWidth = 6;
      c.beginPath();
      c.roundRect(x - w / 2, y - h / 2, w, h, 20);
      c.fill();
      c.stroke();
      c.shadowBlur = 0;
      c.fillStyle = '#f2f9ff';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `700 ${size}px ${FONT}`;
      c.fillText(label, x, y + 2, w - 28);
    };
    for (const { label, x, y, ink } of spots) card(label, x, y, 310, 96, ink, 50);
    card(center, 768, 288, 400, 136, '#fa9f0b', 68);
  });
}

/** Schermo del vibe coding: a sinistra la richiesta, in mezzo il codice, a destra il risultato. */
export function editorTexture(): CanvasTexture {
  return canvasTexture(1024, 436, (c) => {
    const random = seeded(9);
    c.fillStyle = '#0a1624';
    c.fillRect(0, 0, 1024, 436);
    c.fillStyle = '#12283f';
    c.fillRect(0, 0, 1024, 30);
    ['#fa9f0b', '#8fdc14', '#38d0ff'].forEach((ink, i) => {
      c.fillStyle = ink;
      c.beginPath();
      c.arc(20 + i * 22, 15, 6, 0, Math.PI * 2);
      c.fill();
    });
    const bars = (x: number, y: number, widths: readonly number[], ink: string, step = 17) => {
      c.fillStyle = ink;
      widths.forEach((width, i) => c.fillRect(x, y + i * step, width, 7));
    };
    const bubble = (x: number, y: number, w: number, h: number, fill: string) => {
      c.fillStyle = fill;
      c.beginPath();
      c.roundRect(x, y, w, h, 12);
      c.fill();
    };
    bubble(54, 50, 210, 74, '#fa9f0b');
    bars(70, 66, [170, 178, 96], '#3a2200');
    bubble(18, 142, 200, 58, '#1c3c5c');
    bars(34, 158, [150, 118], '#bfe4ff');
    bubble(54, 218, 210, 58, '#fa9f0b');
    bars(70, 234, [164, 120], '#3a2200');
    bubble(18, 294, 200, 58, '#1c3c5c');
    bars(34, 310, [140, 160], '#bfe4ff');
    bubble(18, 380, 246, 34, '#12283f');
    bars(34, 394, [70], '#6f93b3');
    // Righe di codice.
    for (let y = 52; y < 420; y += 18) {
      c.fillStyle = '#35536f';
      c.fillRect(296, y, 12, 7);
      let x = 322 + Math.floor(random() * 4) * 18;
      for (let i = 0; i < 4 && x < 590; i++) {
        const width = Math.min(18 + random() * 56, 640 - x);
        c.fillStyle = ['#5ee8ff', '#a6f04a', '#ffc45c', '#9bb8ff'][Math.floor(random() * 4)]!;
        c.fillRect(x, y, width, 7);
        x += width + 9;
        if (random() > 0.72) break;
      }
    }
    // Il cartello che il codice disegna.
    c.fillStyle = '#eef4f8';
    c.beginPath();
    c.roundRect(674, 50, 330, 364, 12);
    c.fill();
    c.fillStyle = '#143c66';
    c.fillRect(674, 74, 330, 150);
    c.fillStyle = '#fa9f0b';
    c.beginPath();
    c.arc(839, 149, 46, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#0a1624';
    c.beginPath();
    c.moveTo(824, 124);
    c.lineTo(868, 149);
    c.lineTo(824, 174);
    c.fill();
    bars(704, 248, [270, 230, 250], '#8aa0b4', 20);
    bubble(704, 330, 130, 44, '#6fb80c');
    bubble(850, 330, 124, 44, '#38a8e0');
  });
}

/** Secondo schermo: schizzo di un progetto con i suoi pezzi. */
export function sketchTexture(): CanvasTexture {
  return canvasTexture(1024, 436, (c) => {
    backdrop(c, 1024, 436);
    c.lineWidth = 4;
    c.shadowBlur = 12;
    const box = (x: number, y: number, w: number, h: number, ink: string) => {
      c.strokeStyle = c.shadowColor = ink;
      c.strokeRect(x, y, w, h);
      c.fillStyle = ink;
      c.globalAlpha = 0.14;
      c.fillRect(x, y, w, h);
      c.globalAlpha = 1;
    };
    // Un robot visto di fronte e di lato, con le quote.
    for (const [x, w] of [
      [250, 190],
      [610, 130],
    ] as const) {
      box(x, 150, w, 130, '#38d0ff');
      box(x + w / 2 - 45, 78, 90, 62, '#fa9f0b');
      box(x + 6, 290, 46, 60, '#8fdc14');
      box(x + w - 52, 290, 46, 60, '#8fdc14');
      c.strokeStyle = c.shadowColor = '#cfe8ff';
      c.beginPath();
      c.moveTo(x, 384);
      c.lineTo(x + w, 384);
      c.moveTo(x, 374);
      c.lineTo(x, 394);
      c.moveTo(x + w, 374);
      c.lineTo(x + w, 394);
      c.stroke();
    }
    c.shadowBlur = 0;
    c.fillStyle = 'rgba(8,21,34,0.85)';
    c.fillRect(0, 0, 150, 436);
    c.fillRect(850, 0, 174, 436);
    INKS.forEach((ink, i) => {
      c.fillStyle = ink;
      c.fillRect(28, 34 + i * 62, 40, 40);
      c.fillStyle = '#7f9db8';
      c.fillRect(80, 50 + i * 62, 48, 7);
      c.fillRect(874, 44 + i * 60, 120, 7);
      c.fillStyle = '#38566f';
      c.fillRect(874, 60 + i * 60, 84, 7);
    });
  });
}
