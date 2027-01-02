// La stanza dei Droni dietro ai suoi giochi, fuori fuoco: la gabbia di volo, i droni appesi e le luci di pista.

import { painted, scatter } from './shell/stage';

export const droneRoom = () =>
  painted(1024, 576, (c) => {
    const wall = c.createLinearGradient(0, 0, 0, 576);
    wall.addColorStop(0, '#15242b');
    wall.addColorStop(0.5, '#33525a');
    wall.addColorStop(0.72, '#6a5a44');
    wall.addColorStop(1, '#1b1814');
    c.fillStyle = wall;
    c.fillRect(0, 0, 1024, 576);
    c.filter = 'blur(6px)';
    // La rete della gabbia, con i montanti gialli.
    c.strokeStyle = 'rgba(190,215,215,0.28)';
    c.lineWidth = 3;
    for (let i = -14; i < 34; i++) {
      c.beginPath();
      c.moveTo(i * 44, 0);
      c.lineTo(i * 44 + 330, 340);
      c.moveTo(i * 44 + 330, 0);
      c.lineTo(i * 44, 340);
      c.stroke();
    }
    c.fillStyle = '#d98a1e';
    for (const x of [110, 390, 660, 930]) c.fillRect(x, 0, 16, 345);
    c.fillRect(0, 332, 1024, 15);
    // I droni appesi alla parete.
    for (let i = 0; i < 4; i++) {
      const [x, y] = [215 + i * 205, 120 + scatter(i) * 90];
      c.fillStyle = ['#e9e2d0', '#e0632a', '#2f7f8a', '#e9e2d0'][i]!;
      c.fillRect(x - 24, y - 11, 48, 24);
      c.fillStyle = '#14181a';
      c.fillRect(x - 70, y - 4, 140, 6);
      for (const side of [-1, 1]) c.fillRect(x + side * 70 - 30, y - 15, 60, 6);
    }
    c.filter = 'none';
    const glow = (x: number, y: number, r: number, color: string, alpha: number) => {
      const soft = c.createRadialGradient(x, y, 0, x, y, r);
      soft.addColorStop(0, `rgba(${color},${alpha})`);
      soft.addColorStop(0.5, `rgba(${color},${alpha * 0.4})`);
      soft.addColorStop(1, `rgba(${color},0)`);
      c.fillStyle = soft;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    };
    glow(200, 40, 340, '255,214,160', 0.34);
    glow(820, 60, 360, '150,225,235', 0.26);
    for (let i = 0; i < 12; i++) glow(40 + i * 88, 352, 26, i % 2 ? '184,255,58' : '255,150,50', 0.75);
    const shade = c.createLinearGradient(0, 0, 0, 576);
    shade.addColorStop(0, 'rgba(6,8,9,0.5)');
    shade.addColorStop(0.4, 'rgba(6,8,9,0.08)');
    shade.addColorStop(1, 'rgba(6,8,9,0.6)');
    c.fillStyle = shade;
    c.fillRect(0, 0, 1024, 576);
  });
