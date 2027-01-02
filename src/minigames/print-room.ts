// La stanza Stampa 3D dietro ai suoi giochi, fuori fuoco: dipinta qui, non pesa niente.

import { painted, scatter } from './shell/stage';

/** Parete di legno chiaro, mensole di rotoli colorati, due stampanti accese. */
export const printRoom = () =>
  painted(1024, 576, (c) => {
    const wall = c.createLinearGradient(0, 0, 0, 576);
    wall.addColorStop(0, '#3a332c');
    wall.addColorStop(0.5, '#6a5b49');
    wall.addColorStop(1, '#2c2722');
    c.fillStyle = wall;
    c.fillRect(0, 0, 1024, 576);
    const glow = (x: number, y: number, r: number, color: string, alpha: number) => {
      const soft = c.createRadialGradient(x, y, 0, x, y, r);
      soft.addColorStop(0, `rgba(${color},${alpha})`);
      soft.addColorStop(0.5, `rgba(${color},${alpha * 0.4})`);
      soft.addColorStop(1, `rgba(${color},0)`);
      c.fillStyle = soft;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    };
    c.filter = 'blur(7px)';
    const reels = ['#d9722b', '#2f7f8a', '#e9e0cc', '#c8412f', '#d9a52e', '#5f6a70', '#7f9f3a'];
    for (const y of [96, 226]) {
      for (let i = 0; i < 17; i++) {
        if (scatter(i + y) < 0.14) continue;
        const x = 24 + i * 62;
        c.fillStyle = '#17130f';
        c.beginPath();
        c.ellipse(x, y, 29, 45, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = reels[Math.floor(scatter(i * 3 + y) * reels.length)]!;
        c.beginPath();
        c.ellipse(x, y, 23, 37, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#17130f';
        c.beginPath();
        c.ellipse(x, y, 7, 12, 0, 0, Math.PI * 2);
        c.fill();
      }
      c.fillStyle = '#8f7350';
      c.fillRect(0, y + 46, 1024, 11);
      c.fillStyle = 'rgba(0,0,0,0.4)';
      c.fillRect(0, y + 57, 1024, 9);
    }
    // Le stampanti: la camera accesa e il pezzo che cresce.
    for (const x of [96, 800]) {
      c.fillStyle = '#14171a';
      c.fillRect(x, 318, 168, 190);
      c.fillStyle = '#cfe3e6';
      c.fillRect(x + 18, 336, 132, 118);
      c.fillStyle = '#d9722b';
      c.fillRect(x + 58, 404, 52, 48);
      c.fillStyle = '#22282c';
      c.fillRect(x + 18, 366, 132, 9);
      c.fillRect(x + 70, 366, 24, 24);
    }
    c.filter = 'none';
    for (const x of [180, 884]) glow(x, 390, 220, '206,232,236', 0.32);
    glow(512, 40, 460, '255,214,150', 0.28);
    const shade = c.createLinearGradient(0, 0, 0, 576);
    shade.addColorStop(0, 'rgba(10,8,6,0.55)');
    shade.addColorStop(0.35, 'rgba(10,8,6,0.1)');
    shade.addColorStop(1, 'rgba(10,8,6,0.6)');
    c.fillStyle = shade;
    c.fillRect(0, 0, 1024, 576);
  });
