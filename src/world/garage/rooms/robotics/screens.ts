// Figure degli schermi della robotica: il percorso della pinza e il programma a blocchi.

import type { CanvasTexture } from 'three';
import { canvasTexture } from '../../kit';

function backdrop(c: CanvasRenderingContext2D, w: number, h: number): void {
  const fill = c.createLinearGradient(0, 0, 0, h);
  fill.addColorStop(0, '#0b2038');
  fill.addColorStop(1, '#071320');
  c.fillStyle = fill;
  c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(90,170,240,0.16)';
  for (let x = 32; x < w; x += 32) c.fillRect(x, 0, 1, h);
  for (let y = 32; y < h; y += 32) c.fillRect(0, y, w, 1);
}

/** Schermo grande: il braccio di fianco, l'arco che percorre e gli angoli dei giunti. */
export function pathTexture(): CanvasTexture {
  return canvasTexture(1024, 412, (c) => {
    backdrop(c, 1024, 412);
    c.lineCap = c.lineJoin = 'round';
    const glow = (ink: string, blur: number) => {
      c.strokeStyle = c.fillStyle = c.shadowColor = ink;
      c.shadowBlur = blur;
    };
    // Percorso fra le due posizioni di carico.
    glow('#38d0ff', 14);
    c.lineWidth = 5;
    c.setLineDash([14, 14]);
    c.beginPath();
    c.moveTo(150, 330);
    c.lineTo(150, 190);
    c.bezierCurveTo(150, 60, 610, 60, 610, 190);
    c.lineTo(610, 330);
    c.stroke();
    c.setLineDash([]);
    for (const x of [150, 610]) {
      c.strokeRect(x - 34, 332, 68, 44);
      c.beginPath();
      c.arc(x, 190, 9, 0, Math.PI * 2);
      c.fill();
    }
    // Il braccio schematico.
    glow('#fa9f0b', 16);
    c.lineWidth = 20;
    c.beginPath();
    c.moveTo(380, 372);
    c.lineTo(380, 290);
    c.lineTo(430, 140);
    c.lineTo(566, 108);
    c.stroke();
    c.lineWidth = 7;
    c.beginPath();
    c.moveTo(566, 108);
    c.lineTo(566, 150);
    c.stroke();
    glow('#eaf7ff', 10);
    for (const [x, y] of [
      [380, 290],
      [430, 140],
      [566, 108],
    ] as const) {
      c.beginPath();
      c.arc(x, y, 10, 0, Math.PI * 2);
      c.fill();
    }
    c.shadowBlur = 0;
    // Un quadrante per giunto e una curva di velocità.
    ['#fa9f0b', '#38d0ff', '#8fdc14'].forEach((ink, i) => {
      const x = 746 + i * 98;
      c.lineWidth = 12;
      c.strokeStyle = '#1b3a58';
      c.beginPath();
      c.arc(x, 110, 34, 0, Math.PI * 2);
      c.stroke();
      c.strokeStyle = ink;
      c.beginPath();
      c.arc(x, 110, 34, -Math.PI / 2, -Math.PI / 2 + [4.1, 2.6, 5.2][i]!);
      c.stroke();
    });
    c.lineWidth = 5;
    c.strokeStyle = '#8fdc14';
    c.beginPath();
    for (let i = 0; i <= 90; i++) {
      const lift = Math.sin((i / 90) * Math.PI * 3);
      c.lineTo(706 + i * 3.1, 330 - lift * lift * 110);
    }
    c.stroke();
    c.fillStyle = '#2b567f';
    c.fillRect(706, 342, 280, 4);
  });
}

/** Schermo del banco: i blocchi del programma, uno sotto l'altro. */
export function programTexture(): CanvasTexture {
  return canvasTexture(512, 300, (c) => {
    backdrop(c, 512, 300);
    ['#fa9f0b', '#38a8e0', '#38a8e0', '#8fdc14', '#38a8e0', '#8fdc14'].forEach((ink, i) => {
      const inset = i === 0 ? 0 : 22;
      c.fillStyle = ink;
      c.beginPath();
      c.roundRect(28 + inset, 22 + i * 44, 210 - inset, 36, 8);
      c.fill();
      c.fillStyle = 'rgba(6,18,30,0.75)';
      c.fillRect(44 + inset, 36 + i * 44, 70 + ((i * 37) % 60), 8);
    });
    c.lineCap = 'round';
    c.strokeStyle = '#fa9f0b';
    c.lineWidth = 15;
    c.beginPath();
    c.moveTo(320, 250);
    c.lineTo(330, 130);
    c.lineTo(430, 100);
    c.stroke();
    c.strokeStyle = '#38d0ff';
    c.lineWidth = 4;
    c.setLineDash([8, 9]);
    c.beginPath();
    c.arc(330, 130, 104, -0.3, 1.1);
    c.stroke();
  });
}
