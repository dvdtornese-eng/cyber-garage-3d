// Figure degli schermi: la mappa della rete e i tre monitor della plancia.

import type { CanvasTexture } from 'three';
import { canvasTexture, seeded } from '../../kit';

const [CYAN, BLUE, LIME, AMBER, WHITE] = ['#38d0ff', '#2f7fd6', '#8fdc14', '#fa9f0b', '#eaf7ff'];

function backdrop(c: CanvasRenderingContext2D, x: number, w: number, h: number): void {
  const fill = c.createLinearGradient(0, 0, 0, h);
  fill.addColorStop(0, '#0b2544');
  fill.addColorStop(1, '#061322');
  c.fillStyle = fill;
  c.fillRect(x, 0, w, h);
}

function ink(c: CanvasRenderingContext2D, color: string, blur = 0): void {
  c.strokeStyle = c.fillStyle = c.shadowColor = color;
  c.shadowBlur = blur;
}

/** Lucchetto chiuso o aperto, centrato. */
function lock(c: CanvasRenderingContext2D, x: number, y: number, size: number, open = false): void {
  c.lineWidth = size * 0.16;
  c.beginPath();
  c.arc(x, y - size * (open ? 0.42 : 0.2), size * 0.3, Math.PI, open ? Math.PI * 1.9 : Math.PI * 2);
  c.moveTo(x - size * 0.3, y - size * (open ? 0.42 : 0.2));
  c.lineTo(x - size * 0.3, y);
  c.stroke();
  c.beginPath();
  c.roundRect(x - size * 0.5, y - size * 0.1, size, size * 0.72, size * 0.12);
  c.fill();
}

/** Schermo grande: i nodi della rete attorno allo scudo; uno chiede attenzione. */
export function mapTexture(): CanvasTexture {
  return canvasTexture(1280, 480, (c) => {
    backdrop(c, 0, 1280, 480);
    c.fillStyle = 'rgba(110,190,255,0.2)';
    for (let x = 20; x < 1280; x += 28) for (let y = 20; y < 480; y += 28) c.fillRect(x, y, 2, 2);
    const random = seeded(77);
    const nodes = Array.from({ length: 14 }, (_, i) => {
      const angle = (i / 14) * Math.PI * 2 + 0.2;
      const far = 0.72 + random() * 0.28;
      return { x: 640 + Math.cos(angle) * 540 * far, y: 240 + Math.sin(angle) * 185 * far };
    });
    c.lineCap = 'round';
    nodes.forEach(({ x, y }, i) => {
      const next = nodes[(i + 1) % nodes.length]!;
      ink(c, 'rgba(56,140,220,0.5)');
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(next.x, next.y);
      c.stroke();
      ink(c, i === 4 ? AMBER! : i % 3 ? BLUE! : CYAN!, 10);
      c.lineWidth = 4;
      c.setLineDash(i % 3 ? [] : [12, 12]);
      c.beginPath();
      c.moveTo(640, 240);
      c.lineTo(x, y);
      c.stroke();
      c.setLineDash([]);
    });
    nodes.forEach(({ x, y }, i) => {
      const alert = i === 4;
      c.shadowBlur = 0;
      c.fillStyle = '#081a2e';
      c.beginPath();
      c.arc(x, y, 30, 0, Math.PI * 2);
      c.fill();
      ink(c, alert ? AMBER! : LIME!, 14);
      c.lineWidth = 4;
      c.stroke();
      lock(c, x, y - 2, 26, alert);
    });
    // Lo scudo al centro.
    const shield = (size: number) => {
      c.beginPath();
      c.moveTo(640, 240 - size);
      c.bezierCurveTo(
        640 + size * 0.4,
        240 - size * 0.72,
        640 + size * 0.7,
        240 - size * 0.7,
        640 + size * 0.84,
        240 - size * 0.68,
      );
      c.bezierCurveTo(
        640 + size * 0.86,
        240 + size * 0.2,
        640 + size * 0.5,
        240 + size * 0.8,
        640,
        240 + size * 1.05,
      );
      c.bezierCurveTo(
        640 - size * 0.5,
        240 + size * 0.8,
        640 - size * 0.86,
        240 + size * 0.2,
        640 - size * 0.84,
        240 - size * 0.68,
      );
      c.bezierCurveTo(
        640 - size * 0.7,
        240 - size * 0.7,
        640 - size * 0.4,
        240 - size * 0.72,
        640,
        240 - size,
      );
      c.closePath();
    };
    shield(130);
    c.shadowBlur = 0;
    c.fillStyle = '#0a2a4c';
    c.fill();
    ink(c, CYAN!, 26);
    c.lineWidth = 8;
    c.stroke();
    ink(c, WHITE!, 16);
    lock(c, 640, 240, 92);
  });
}

/** Tre monitor in fila nella stessa immagine: traffico, dispositivi, avvisi. */
export function deskTexture(): CanvasTexture {
  return canvasTexture(1152, 164, (c) => {
    const random = seeded(31);
    for (let i = 0; i < 3; i++) backdrop(c, i * 384, 384, 164);
    // Traffico: due onde e le colonne.
    for (let i = 0; i < 30; i++) {
      const h = 14 + random() * 54;
      ink(c, i % 7 === 3 ? AMBER! : BLUE!);
      c.fillRect(18 + i * 11.8, 148 - h, 7, h);
    }
    [CYAN!, LIME!].forEach((color, k) => {
      ink(c, color, 6);
      c.lineWidth = 3;
      c.beginPath();
      for (let x = 0; x <= 348; x += 6)
        c.lineTo(18 + x, 48 + k * 14 + Math.sin(x * (0.035 + k * 0.02)) * 18 + Math.sin(x * 0.11) * 5);
      c.stroke();
    });
    // Dispositivi: ognuno con il suo stato.
    for (let i = 0; i < 12; i++) {
      const [x, y] = [402 + (i % 4) * 90, 14 + Math.floor(i / 4) * 48];
      c.shadowBlur = 0;
      c.fillStyle = '#123558';
      c.beginPath();
      c.roundRect(x, y, 78, 38, 7);
      c.fill();
      ink(c, i === 6 ? AMBER! : LIME!, 5);
      lock(c, x + 20, y + 19, 20, i === 6);
      c.shadowBlur = 0;
      c.fillStyle = '#7fb2e6';
      c.fillRect(x + 40, y + 12, 28, 5);
      c.fillRect(x + 40, y + 23, 18, 5);
    }
    // Avvisi: righe e un quadrante.
    for (let i = 0; i < 6; i++) {
      ink(c, i === 2 ? AMBER! : LIME!, 4);
      c.beginPath();
      c.arc(794, 22 + i * 24, 5, 0, Math.PI * 2);
      c.fill();
      c.shadowBlur = 0;
      c.fillStyle = i === 2 ? '#ffd58c' : '#7fb2e6';
      c.fillRect(812, 18 + i * 24, 70 + random() * 80, 7);
    }
    c.lineWidth = 15;
    c.shadowBlur = 0;
    c.strokeStyle = '#16395c';
    c.beginPath();
    c.arc(1070, 82, 48, 0, Math.PI * 2);
    c.stroke();
    ink(c, CYAN!, 8);
    c.beginPath();
    c.arc(1070, 82, 48, -Math.PI / 2, 2.9);
    c.stroke();
    ink(c, WHITE!, 4);
    lock(c, 1070, 80, 38);
  });
}
