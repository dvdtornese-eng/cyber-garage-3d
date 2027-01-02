// Il laboratorio di Nives dietro ai suoi giochi, fuori fuoco: dipinto qui, non pesa niente.

import { painted, scatter } from './shell/stage';

/** La stanza dietro, fuori fuoco: assi scure, la parete delle batterie accesa e la luce che scende dall'alto. */
export const energyRoom = () =>
  painted(1024, 576, (c) => {
    const wall = c.createLinearGradient(0, 0, 0, 576);
    wall.addColorStop(0, '#3d3226');
    wall.addColorStop(0.62, '#5a4630');
    wall.addColorStop(1, '#2a2019');
    c.fillStyle = wall;
    c.fillRect(0, 0, 1024, 576);
    for (let i = 0; i < 26; i++) {
      const plank = c.createLinearGradient(i * 40, 0, i * 40 + 40, 0);
      const dark = 0.1 + scatter(i) * 0.14;
      plank.addColorStop(0, `rgba(20,12,6,${dark + 0.16})`);
      plank.addColorStop(0.3, `rgba(20,12,6,${dark * 0.4})`);
      plank.addColorStop(1, `rgba(20,12,6,${dark})`);
      c.fillStyle = plank;
      c.fillRect(i * 40, 0, 40, 576);
    }
    const spot = (x: number, y: number, r: number, color: string, alpha: number, tall = 1) => {
      c.save();
      c.translate(x, y);
      c.scale(1, tall);
      const light = c.createRadialGradient(0, 0, 0, 0, 0, r);
      light.addColorStop(0, `rgba(${color},${alpha})`);
      light.addColorStop(0.45, `rgba(${color},${alpha * 0.45})`);
      light.addColorStop(1, `rgba(${color},0)`);
      c.fillStyle = light;
      c.fillRect(-r, -r, r * 2, r * 2);
      c.restore();
    };
    // Le batterie: cilindri di vetro con dentro la luce, sempre meno piene.
    for (let i = 0; i < 9; i++) {
      const x = 96 + i * 58;
      spot(x, 300, 46, '255,168,60', 0.5 - i * 0.025, 3.1);
      spot(x, 360 + i * 6, 20, '255,226,150', 0.75, 3.6);
      c.fillStyle = 'rgba(24,18,12,0.5)';
      c.fillRect(x + 24, 150, 10, 300);
    }
    // Il camino di luce e le piante sotto.
    const shaft = c.createLinearGradient(760, 0, 980, 0);
    shaft.addColorStop(0, 'rgba(255,236,190,0)');
    shaft.addColorStop(0.5, 'rgba(255,236,190,0.62)');
    shaft.addColorStop(1, 'rgba(255,236,190,0)');
    c.fillStyle = shaft;
    c.beginPath();
    c.moveTo(800, 0);
    c.lineTo(930, 0);
    c.lineTo(1010, 576);
    c.lineTo(730, 576);
    c.fill();
    for (let i = 0; i < 46; i++)
      spot(
        770 + scatter(i) * 210,
        380 + scatter(i + 60) * 130,
        16 + scatter(i + 120) * 26,
        i % 3 ? '66,104,44' : '150,176,74',
        0.55,
      );
    spot(870, 40, 260, '255,240,205', 0.5);
    const floor = c.createLinearGradient(0, 470, 0, 576);
    floor.addColorStop(0, 'rgba(22,15,10,0)');
    floor.addColorStop(1, 'rgba(22,15,10,0.85)');
    c.fillStyle = floor;
    c.fillRect(0, 470, 1024, 106);
  });
