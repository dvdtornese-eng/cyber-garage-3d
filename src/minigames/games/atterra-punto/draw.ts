// Il cortile di prova al tramonto, la piazzola e il drone, dipinti sul riquadro (960 × 540).

import { FIELD, type Flight, type Level } from './logic';

const SCALE = 60;
const GROUND = 486;
const px = (x: number) => x * SCALE;
const py = (y: number) => GROUND - y * SCALE * 0.9;

function ellipse(c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string) {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
}

function box(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  top: string,
  bottom: string,
) {
  const paint = c.createLinearGradient(0, y, 0, y + h);
  paint.addColorStop(0, top);
  paint.addColorStop(1, bottom);
  c.fillStyle = paint;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}

function backdrop(c: CanvasRenderingContext2D): void {
  const width = FIELD.width * SCALE;
  const sky = c.createLinearGradient(0, 0, 0, GROUND);
  sky.addColorStop(0, '#16223c');
  sky.addColorStop(0.65, '#5a4a63');
  sky.addColorStop(1, '#f0955a');
  c.fillStyle = sky;
  c.fillRect(0, 0, width, GROUND);
  // Tetti in controluce, sempre gli stessi.
  c.fillStyle = '#1b1a26';
  for (let i = 0; i < 12; i++) {
    const h = 34 + ((i * 37) % 70);
    c.fillRect(i * 84 - 10, GROUND - h, 78, h);
    ellipse(c, i * 84 + 28, GROUND - h, 22, 8, '#1b1a26');
  }
  c.fillStyle = '#ffd38a';
  for (let i = 0; i < 40; i++) c.fillRect(((i * 173) % 940) + 6, GROUND - 12 - ((i * 29) % 40), 4, 6);
  box(c, 0, GROUND, width, 540 - GROUND, 0, '#4a4540', '#221f1c');
  c.fillStyle = 'rgb(255 255 255 / 0.08)';
  for (let x = 0; x < width; x += 60) c.fillRect(x, GROUND, 2, 540 - GROUND);
}

function landingPad(c: CanvasRenderingContext2D, x: number, half: number): void {
  const w = half * SCALE;
  ellipse(c, x, GROUND + 14, w + 10, 16, 'rgb(0 0 0 / 0.35)');
  ellipse(c, x, GROUND + 9, w, 13, '#1d1a16');
  ellipse(c, x, GROUND + 7, w, 12, '#fa9f0b');
  ellipse(c, x, GROUND + 7, w * 0.72, 8.5, '#1d1a16');
  ellipse(c, x, GROUND + 7, w * 0.44, 5.5, '#b6ff3a');
  ellipse(c, x, GROUND + 7, w * 0.16, 2.5, '#1d1a16');
}

function drone(c: CanvasRenderingContext2D, x: number, y: number, thrusting: boolean, spin: number): void {
  // L'ombra si stringe man mano che si scende.
  const near = Math.max(0, 1 - (GROUND - y) / 380);
  ellipse(c, x, GROUND + 10, 46 - near * 12, 7, `rgb(0 0 0 / ${0.15 + near * 0.35})`);
  const top = y - 40;
  if (thrusting) {
    c.strokeStyle = 'rgb(255 255 255 / 0.35)';
    c.lineWidth = 2;
    for (const side of [-38, 38])
      for (const off of [-9, 0, 9]) {
        c.beginPath();
        c.moveTo(x + side + off, top + 16);
        c.lineTo(x + side + off * 1.6, top + 34);
        c.stroke();
      }
  }
  // Zampe.
  c.strokeStyle = '#2a2722';
  c.lineWidth = 5;
  c.lineCap = 'round';
  for (const side of [-1, 1]) {
    c.beginPath();
    c.moveTo(x + side * 14, y - 20);
    c.lineTo(x + side * 24, y - 2);
    c.lineTo(x + side * 34, y - 2);
    c.stroke();
  }
  // Braccio e motori.
  box(c, x - 46, y - 31, 92, 7, 3, '#5a554c', '#2a2722');
  for (const side of [-1, 1]) {
    const hub = x + side * 42;
    box(c, hub - 8, top + 2, 16, 14, 3, '#77716a', '#2f2b26');
    ellipse(c, hub, top, 27, 4.5, 'rgb(220 235 255 / 0.22)');
    const blade = Math.cos(spin + (side > 0 ? 1.3 : 0)) * 26;
    c.strokeStyle = '#e8e6df';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(hub - blade, top);
    c.lineTo(hub + blade, top);
    c.stroke();
  }
  box(c, x - 24, y - 40, 48, 22, 9, '#ffb21c', '#c97200');
  box(c, x - 16, y - 37, 20, 6, 3, '#fff2cf', '#ffd27a');
  ellipse(c, x + 14, y - 24, 6, 6, '#14210a');
  ellipse(c, x + 14, y - 25, 2.5, 2.5, '#b6ff3a');
}

export function drawFlight(
  c: CanvasRenderingContext2D,
  flight: Flight,
  level: Level,
  thrusting: boolean,
  spin: number,
): void {
  backdrop(c);
  landingPad(c, px(flight.padX), level.pad);
  drone(c, px(flight.x), py(flight.y), thrusting, spin);
  // Barra della velocità: lime finché l'atterraggio sarebbe dolce.
  const fall = Math.max(0, -flight.vy);
  box(c, 20, 20, 16, 160, 8, '#10180a', '#10180a');
  const h = Math.min(1, fall / (level.safe * 2)) * 152;
  c.fillStyle = fall <= level.safe ? '#b6ff3a' : '#ff6a55';
  c.fillRect(24, 24, 8, h);
  c.fillStyle = '#fff';
  c.fillRect(16, 24 + 76, 24, 2);
}
