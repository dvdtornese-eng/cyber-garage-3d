// Schermo grande: il pezzo diviso in strati, visto di lato e da sopra.

import type { CanvasTexture } from 'three';
import { canvasTexture } from '../../kit';
import { DONE, vaseRadius } from './vase';

const [CYAN, BLUE, LIME, AMBER] = ['#38d0ff', '#2f7fd6', '#8fdc14', '#fa9f0b'];

export function layersTexture(): CanvasTexture {
  return canvasTexture(1024, 552, (c) => {
    const fill = c.createLinearGradient(0, 0, 0, 552);
    fill.addColorStop(0, '#0b2544');
    fill.addColorStop(1, '#061322');
    c.fillStyle = fill;
    c.fillRect(0, 0, 1024, 552);
    c.fillStyle = 'rgba(110,190,255,0.2)';
    for (let x = 18; x < 1024; x += 26) for (let y = 18; y < 552; y += 26) c.fillRect(x, y, 2, 2);

    // Di lato: arancio ciò che è fatto, tratteggiato ciò che manca.
    const layers = 44;
    for (let i = 0; i < layers; i++) {
      const t = i / (layers - 1);
      const half = vaseRadius(t, 0.25) * 330;
      const y = 482 - t * 410;
      const done = t <= DONE;
      c.strokeStyle = done ? (i % 2 ? AMBER! : '#ffc15a') : CYAN!;
      c.globalAlpha = done ? 1 : 0.65;
      c.lineWidth = done ? 7 : 2;
      c.setLineDash(done ? [] : [9, 7]);
      c.beginPath();
      c.moveTo(250 - half, y);
      c.lineTo(250 + half, y);
      c.stroke();
    }
    c.globalAlpha = 1;
    c.setLineDash([]);
    c.strokeStyle = LIME!;
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(60, 482 - DONE * 410);
    c.lineTo(440, 482 - DONE * 410);
    c.stroke();

    // Da sopra: lo strato di adesso, con il riempimento a nido.
    const outline = (scale: number): void => {
      c.beginPath();
      for (let i = 0; i <= 90; i++) {
        const angle = (i / 90) * Math.PI * 2;
        const radius = vaseRadius(DONE, angle) * scale;
        c.lineTo(655 + radius * Math.cos(angle), 250 - radius * Math.sin(angle));
      }
      c.closePath();
    };
    c.save();
    outline(430);
    c.clip();
    c.strokeStyle = BLUE!;
    c.lineWidth = 3;
    for (let row = -8; row < 9; row++)
      for (let column = -8; column < 9; column++) {
        const x = 655 + column * 39 + (row % 2 ? 19.5 : 0);
        const y = 250 + row * 34;
        c.beginPath();
        for (let k = 0; k < 7; k++) {
          const angle = Math.PI / 6 + (k * Math.PI) / 3;
          c.lineTo(x + 22 * Math.cos(angle), y + 22 * Math.sin(angle));
        }
        c.stroke();
      }
    c.restore();
    for (const [scale, tint, width] of [
      [430, AMBER!, 7],
      [398, '#ffc15a', 4],
    ] as const) {
      outline(scale);
      c.strokeStyle = tint;
      c.lineWidth = width;
      c.stroke();
    }

    // Avanzamento e temperature.
    c.fillStyle = 'rgba(56,208,255,0.18)';
    c.beginPath();
    c.roundRect(490, 474, 474, 22, 11);
    c.fill();
    c.fillStyle = LIME!;
    c.beginPath();
    c.roundRect(490, 474, 474 * DONE, 22, 11);
    c.fill();
    [0.82, 0.46, 0.64].forEach((value, i) => {
      const x = 890 + i * 34;
      c.fillStyle = 'rgba(56,208,255,0.18)';
      c.fillRect(x, 90, 16, 300);
      c.fillStyle = [AMBER!, CYAN!, BLUE!][i]!;
      c.fillRect(x, 390 - 300 * value, 16, 300 * value);
    });
  });
}
