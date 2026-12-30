// Schermo del pilota: la rotta vista da sopra e, sotto, l'altezza lungo il giro.

import type { CanvasTexture } from 'three';
import { CAGE } from '../../../../content/rooms/garage-drones';
import { canvasTexture } from '../../kit';
import { HOOP_RADIUS, HOOPS, route } from './flight';

const TINTS = ['#fa9f0b', '#8fdc14', '#38d0ff', '#e3b413'];

export function routeTexture(): CanvasTexture {
  return canvasTexture(1024, 440, (c) => {
    const fill = c.createLinearGradient(0, 0, 0, 440);
    fill.addColorStop(0, '#0b2544');
    fill.addColorStop(1, '#061322');
    c.fillStyle = fill;
    c.fillRect(0, 0, 1024, 440);
    c.fillStyle = 'rgba(110,190,255,0.2)';
    for (let x = 18; x < 1024; x += 26) for (let y = 18; y < 440; y += 26) c.fillRect(x, y, 2, 2);

    const scale = 52;
    const [left, top] = [60, 32];
    const px = (x: number) => left + (x - CAGE.min[0]) * scale;
    const py = (z: number) => top + (z - CAGE.min[1]) * scale;
    c.strokeStyle = '#2f7fd6';
    c.lineWidth = 3;
    c.strokeRect(left, top, (CAGE.max[0] - CAGE.min[0]) * scale, (CAGE.max[1] - CAGE.min[1]) * scale);
    const points = route.getSpacedPoints(120);
    c.lineJoin = 'round';
    c.strokeStyle = '#38d0ff';
    c.lineWidth = 5;
    c.setLineDash([16, 10]);
    c.beginPath();
    for (const { x, z } of points) c.lineTo(px(x), py(z));
    c.stroke();
    c.setLineDash([]);
    HOOPS.forEach(({ at: [x, , z], turn }, i) => {
      const [dx, dz] = [Math.sin(turn) * HOOP_RADIUS, Math.cos(turn) * HOOP_RADIUS];
      c.strokeStyle = TINTS[i]!;
      c.lineWidth = 11;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(px(x - dx), py(z - dz));
      c.lineTo(px(x + dx), py(z + dz));
      c.stroke();
    });

    // Altezza lungo il giro.
    const [from, wide, floor] = [470, 490, 300];
    c.strokeStyle = 'rgba(110,190,255,0.35)';
    c.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.moveTo(from, floor - i * 72);
      c.lineTo(from + wide, floor - i * 72);
      c.stroke();
    }
    c.beginPath();
    points.forEach(({ y }, i) => c.lineTo(from + (i / 120) * wide, floor - y * 72));
    c.strokeStyle = '#8fdc14';
    c.lineWidth = 6;
    c.stroke();
    c.lineTo(from + wide, floor);
    c.lineTo(from, floor);
    c.fillStyle = 'rgba(143,220,20,0.16)';
    c.fill();
    // Quattro motori, quattro barre.
    [0.72, 0.64, 0.7, 0.66].forEach((value, i) => {
      const y = 336 + i * 20;
      c.fillStyle = 'rgba(56,208,255,0.18)';
      c.fillRect(from, y, wide, 11);
      c.fillStyle = TINTS[i]!;
      c.fillRect(from, y, wide * value, 11);
    });
  });
}
