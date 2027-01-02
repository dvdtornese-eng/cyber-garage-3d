// La stanza di Elettronica dietro ai suoi giochi, fuori fuoco: dipinta qui, non pesa niente.

import { painted, scatter } from './shell/stage';

/** Pannello forato con gli attrezzi, cassettine dei componenti e due lampade da banco. */
export const benchRoom = () =>
  painted(1024, 576, (c) => {
    const wall = c.createLinearGradient(0, 0, 0, 576);
    wall.addColorStop(0, '#2b2420');
    wall.addColorStop(0.55, '#6b4a2e');
    wall.addColorStop(1, '#2a1f18');
    c.fillStyle = wall;
    c.fillRect(0, 0, 1024, 576);
    c.filter = 'blur(7px)';
    c.fillStyle = '#8a5c34';
    c.fillRect(300, 20, 430, 250);
    c.fillStyle = '#4c3019';
    for (let y = 40; y < 262; y += 26) for (let x = 316; x < 720; x += 26) c.fillRect(x, y, 6, 6);
    // Le pinze, i cacciaviti e i rotoli di filo appesi.
    for (let i = 0; i < 9; i++) {
      const x = 338 + i * 44;
      c.fillStyle = ['#e07a2a', '#c8412f', '#2f7f8a', '#d9a52e'][i % 4]!;
      c.fillRect(x, 70 + scatter(i) * 20, 13, 66);
      c.fillStyle = '#b9c0c2';
      c.fillRect(x + 4, 136 + scatter(i) * 20, 5, 54);
    }
    // Le cassettine: qualcuna aperta, qualcuna con la luce accesa dentro.
    for (const from of [0, 764])
      for (let row = 0; row < 7; row++)
        for (let i = 0; i < 5; i++) {
          const n = from + row * 5 + i;
          c.fillStyle = '#1b1613';
          c.fillRect(from + 10 + i * 51, 24 + row * 42, 46, 37);
          c.fillStyle = ['#2f6a74', '#9a5426', '#3d474c', '#93702a', '#5d6a70'][Math.floor(scatter(n) * 5)]!;
          c.fillRect(from + 13 + i * 51, 28 + row * 42, 40, 29);
          c.fillStyle = '#e9dfc9';
          c.fillRect(from + 24 + i * 51, 36 + row * 42, 18, 7);
        }
    c.fillStyle = '#9a744a';
    c.fillRect(0, 330, 1024, 14);
    c.fillStyle = '#12100e';
    c.fillRect(0, 344, 1024, 232);
    c.filter = 'none';
    const glow = (x: number, y: number, r: number, color: string, alpha: number) => {
      const soft = c.createRadialGradient(x, y, 0, x, y, r);
      soft.addColorStop(0, `rgba(${color},${alpha})`);
      soft.addColorStop(0.5, `rgba(${color},${alpha * 0.4})`);
      soft.addColorStop(1, `rgba(${color},0)`);
      c.fillStyle = soft;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    };
    glow(250, 120, 330, '255,196,120', 0.4);
    glow(790, 150, 320, '255,206,140', 0.34);
    for (let i = 0; i < 9; i++)
      glow(80 + scatter(i) * 860, 300 + scatter(i + 9) * 50, 22, i % 3 ? '184,255,58' : '255,120,60', 0.7);
    const shade = c.createLinearGradient(0, 0, 0, 576);
    shade.addColorStop(0, 'rgba(8,6,5,0.5)');
    shade.addColorStop(0.35, 'rgba(8,6,5,0.08)');
    shade.addColorStop(1, 'rgba(8,6,5,0.6)');
    c.fillStyle = shade;
    c.fillRect(0, 0, 1024, 576);
  });
