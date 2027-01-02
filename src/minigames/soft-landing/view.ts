// Ciò che si vede sullo schermo del portatile: la piazza di notte, in arancione e lime.

import './view.css';
import {
  descent,
  FIELD,
  padAt,
  step,
  TREE,
  windAt,
  type Attempt,
  type Descent,
  type Flight,
  type LandingLevel,
} from './logic';

const K = 10;
export const GROUND = 520;
export const W = FIELD.width * K;
export const H = 560;
const LIME = '#b6ff3a';
const ORANGE = '#fa9f0b';
export const px = (x: number) => x * K;
export const py = (y: number) => GROUND - y * 8.6;
/** La luce del drone, in rosso verde blu: verde va bene, arancione quasi, rossa troppo forte. */
const LAMP: Readonly<Record<Descent, string>> = { soft: '182 255 58', near: '250 159 11', hard: '255 70 56' };

function layer(shift: number, every: number, draw: (x: number, i: number) => void): void {
  for (let i = -1; i * every < W + every; i++) draw(i * every - (shift % every), i);
}

/** Un valore fisso fra 0 e 1 per ogni numero: stelle sparse, sempre le stesse. */
const scatter = (i: number) => (((Math.sin(i * 12.9898) * 43758.5453) % 1) + 1) % 1;

function scenery(c: CanvasRenderingContext2D, shift: number): void {
  const sky = c.createLinearGradient(0, 0, 0, GROUND);
  sky.addColorStop(0, '#101830');
  sky.addColorStop(0.65, '#3a2a38');
  sky.addColorStop(1, '#a05a1c');
  c.fillStyle = sky;
  c.fillRect(0, 0, W, H);
  c.fillStyle = 'rgb(255 246 226 / 0.7)';
  for (let i = 0; i < 60; i++) c.fillRect(scatter(i) * W, scatter(i + 99) * 260, 2, 2);
  // Lontano: i palazzi, con qualche finestra accesa.
  layer(shift * 0.15, 130, (x, i) => {
    const h = 130 + (((i + 7) * 53) % 130);
    c.fillStyle = '#2d2318';
    c.fillRect(x, GROUND - h, 100, h);
    c.fillStyle = '#ffc04a';
    for (let row = 0; row < 3; row++)
      for (let col = 0; col < 3; col++)
        if ((i + 9 + row * 3 + col * 5) % 4 === 0)
          c.fillRect(x + 14 + col * 28, GROUND - h + 14 + row * 24, 10, 12);
  });
  // A mezza via: le pergole.
  c.strokeStyle = '#7a5214';
  c.lineWidth = 7;
  layer(shift * 0.35, 340, (x) => {
    c.beginPath();
    for (const post of [0, 55, 110]) {
      c.moveTo(x + post, GROUND);
      c.lineTo(x + post, GROUND - 78);
    }
    c.moveTo(x - 14, GROUND - 80);
    c.lineTo(x + 124, GROUND - 80);
    c.stroke();
  });
  // Vicino: cespugli.
  c.fillStyle = '#1c1608';
  layer(shift * 0.7, 90, (x, i) => {
    c.beginPath();
    c.arc(x, GROUND + 4, 22 + ((i + 3) % 3) * 7, Math.PI, 0);
    c.fill();
  });
  c.fillStyle = '#080603';
  c.fillRect(0, GROUND, W, H - GROUND);
  c.fillStyle = LIME;
  c.fillRect(0, GROUND, W, 2);
}

function tree(c: CanvasRenderingContext2D, sway: number): void {
  const x = px((TREE.from + TREE.to) / 2);
  const top = py(TREE.height);
  c.fillStyle = '#6b4308';
  c.fillRect(x - 7, top + 50, 14, GROUND - top - 50);
  c.strokeStyle = ORANGE;
  c.lineWidth = 2;
  c.fillStyle = '#2a1a04';
  for (const [dx, dy, r] of [
    [0, 26, 27],
    [-14, 60, 20],
    [15, 62, 19],
    [0, 92, 22],
  ] as const) {
    c.beginPath();
    c.arc(x + dx + sway, top + dy, r, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }
}

function pad(c: CanvasRenderingContext2D, x: number, half: number, time: number): void {
  const w = half * K;
  c.fillStyle = '#1d1a16';
  c.fillRect(x - w, GROUND - 7, w * 2, 9);
  c.fillStyle = ORANGE;
  for (let s = -w; s < w - 6; s += 18) {
    c.beginPath();
    c.moveTo(x + s, GROUND + 2);
    c.lineTo(x + s + 8, GROUND - 7);
    c.lineTo(x + s + 15, GROUND - 7);
    c.lineTo(x + s + 7, GROUND + 2);
    c.fill();
  }
  // Due luci ai bordi e il centro.
  const glow = 0.6 + 0.4 * Math.sin(time * 5);
  for (const side of [-w, 0, w]) {
    c.fillStyle = `rgb(182 255 58 / ${side === 0 ? 1 : glow})`;
    c.beginPath();
    c.arc(x + side, GROUND - 10, side === 0 ? 5 : 4, 0, Math.PI * 2);
    c.fill();
  }
}

/** La freccia che indica la piazzola. */
function arrow(c: CanvasRenderingContext2D, x: number, lift: number): void {
  const tip = GROUND - 34 - lift;
  c.fillStyle = LIME;
  c.strokeStyle = '#0a0c08';
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(x, tip);
  c.lineTo(x - 22, tip - 26);
  c.lineTo(x - 9, tip - 26);
  c.lineTo(x - 9, tip - 54);
  c.lineTo(x + 9, tip - 54);
  c.lineTo(x + 9, tip - 26);
  c.lineTo(x + 22, tip - 26);
  c.closePath();
  c.stroke();
  c.fill();
}

/** `ground`: quanto è più in basso la terra, nelle misure del drone; `lamp`: il colore della luce. */
function drone(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  thrusting: boolean,
  spin: number,
  ground: number,
  lamp: string,
): void {
  const floor = y + ground;
  // La luce che scende a terra.
  const beam = c.createLinearGradient(0, y, 0, floor);
  beam.addColorStop(0, `rgb(${lamp} / 0.55)`);
  beam.addColorStop(1, `rgb(${lamp} / 0.08)`);
  c.fillStyle = beam;
  c.beginPath();
  c.moveTo(x - 4, y - 4);
  c.lineTo(x + 4, y - 4);
  c.lineTo(x + 26, floor);
  c.lineTo(x - 26, floor);
  c.fill();
  c.fillStyle = 'rgb(0 0 0 / 0.6)';
  c.beginPath();
  c.ellipse(x, floor - 6, 24, 4, 0, 0, Math.PI * 2);
  c.fill();
  // L'alone intorno: il colore si vede anche da lontano.
  c.fillStyle = `rgb(${lamp} / 0.3)`;
  c.beginPath();
  c.ellipse(x, y - 14, 46, 30, 0, 0, Math.PI * 2);
  c.fill();
  // Quattro eliche: due davanti, due dietro più piccole.
  const rotor = (dx: number, dy: number, size: number, turn: number, tint: string) => {
    c.strokeStyle = tint;
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(x + dx, y + dy + 7);
    c.lineTo(x + dx * 0.3, y - 13);
    c.stroke();
    const blade = Math.abs(Math.cos(spin + turn)) * size + 4;
    c.beginPath();
    c.moveTo(x + dx - blade, y + dy);
    c.lineTo(x + dx + blade, y + dy);
    c.stroke();
    c.fillStyle = 'rgb(255 246 226 / 0.14)';
    c.beginPath();
    c.ellipse(x + dx, y + dy, size + 3, 3, 0, 0, Math.PI * 2);
    c.fill();
  };
  rotor(-18, -30, 11, 0.8, '#8a6a2a');
  rotor(18, -30, 11, 2.1, '#8a6a2a');
  rotor(-32, -23, 17, 0, '#fff6e2');
  rotor(32, -23, 17, 1.4, '#fff6e2');
  c.fillStyle = ORANGE;
  c.beginPath();
  c.roundRect(x - 17, y - 21, 34, 15, 7);
  c.fill();
  c.fillStyle = '#1d1a16';
  c.fillRect(x - 9, y - 18, 18, 4);
  c.fillStyle = `rgb(${lamp})`;
  c.beginPath();
  c.arc(x, y - 7, 7, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = '#fff6e2';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(x - 12, y - 7);
  c.lineTo(x - 17, y);
  c.moveTo(x + 12, y - 7);
  c.lineTo(x + 17, y);
  c.stroke();
  if (thrusting) {
    c.strokeStyle = 'rgb(255 246 226 / 0.4)';
    c.beginPath();
    for (const dx of [-36, -28, 28, 36]) {
      c.moveTo(x + dx, y - 16);
      c.lineTo(x + dx, y - 5);
    }
    c.stroke();
  }
}

/** La pila: una barra che scende, senza numeri. */
function battery(c: CanvasRenderingContext2D, x: number, label: string, part: number): void {
  const top = 70;
  const height = 200;
  c.fillStyle = 'rgb(0 0 0 / 0.7)';
  c.fillRect(x - 6, top - 6, 24, height + 12);
  const full = Math.max(0, Math.min(1, part));
  c.fillStyle = full > 0.5 ? LIME : full > 0.25 ? ORANGE : '#ff4638';
  c.fillRect(x, top + height * (1 - full), 12, height * full);
  c.fillStyle = '#fff6e2';
  c.textAlign = 'center';
  c.font = '16px "CG Share Tech Mono", monospace';
  c.fillText(label, x + 6, top - 14);
}

export function createScreen() {
  // La tela non sta nella pagina: la mostra lo schermo del portatile nella scena.
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d');
  // Il punto della strada tratteggiata, riusato a ogni disegno.
  const ghost: Flight = { x: 0, y: 0, vy: 0, time: 0, fuel: 0 };

  return {
    canvas,
    draw(
      flight: Flight,
      level: LandingLevel,
      attempt: Attempt,
      view: { thrusting: boolean; spin: number; forecast: boolean; bob: number; battery: string },
    ): void {
      if (!c) return;
      scenery(c, flight.x * K);
      const wind = windAt(level, attempt, flight.time);
      if (level.tree) tree(c, wind);
      if (level.wind) {
        // Foglie e scie nel verso del vento.
        c.strokeStyle = 'rgb(255 246 226 / 0.25)';
        c.lineWidth = 2;
        c.beginPath();
        for (let i = 0; i < 9; i++) {
          const x = (((i * 137 + flight.time * wind * 30) % W) + W) % W;
          const y = 120 + ((i * 71) % 300);
          c.moveTo(x, y);
          c.lineTo(x + wind * 9, y + 2);
        }
        c.stroke();
      }
      const target = px(padAt(level, attempt, flight.time));
      pad(c, target, level.half, flight.time);
      arrow(c, target, Math.abs(Math.sin(view.bob * 3)) * 12);
      if (view.forecast && flight.time > 0) {
        Object.assign(ghost, flight);
        c.setLineDash([6, 8]);
        c.strokeStyle = LIME;
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(px(ghost.x), py(ghost.y));
        for (let i = 0; i < 400; i++) {
          const outcome = step(ghost, level, attempt, false);
          if (i % 6 === 0 || outcome !== 'flying') c.lineTo(px(ghost.x), py(ghost.y));
          if (outcome !== 'flying') break;
        }
        c.stroke();
        c.setLineDash([]);
      }
      // Disegnato una volta e mezzo, con le zampe sempre alla stessa quota.
      c.save();
      c.translate(px(flight.x), py(flight.y));
      c.scale(2, 2);
      const lamp = LAMP[descent(level, flight.vy)];
      drone(c, 0, 0, view.thrusting, view.spin, (GROUND - py(flight.y)) / 2, lamp);
      c.restore();
      // La barra sta a destra: a sinistra il drone parte.
      if (level.battery) battery(c, W - 40, view.battery, flight.fuel / level.battery);
    },
  };
}
