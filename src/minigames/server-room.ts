// La sala di Irene dietro ai suoi giochi, fuori fuoco: dipinta qui, non pesa niente.

import { painted, scatter } from './shell/stage';

/** Il corridoio fra gli armadi: file scure in fuga, spie lontane, la luce fredda che sale dal pavimento. */
export const serverRoom = () =>
  painted(1024, 576, (c) => {
    const air = c.createLinearGradient(0, 0, 0, 576);
    air.addColorStop(0, '#0b131b');
    air.addColorStop(0.55, '#16303d');
    air.addColorStop(1, '#0c1a22');
    c.fillStyle = air;
    c.fillRect(0, 0, 1024, 576);
    const glow = (x: number, y: number, r: number, color: string, alpha: number) => {
      const soft = c.createRadialGradient(x, y, 0, x, y, r);
      soft.addColorStop(0, `rgba(${color},${alpha})`);
      soft.addColorStop(0.5, `rgba(${color},${alpha * 0.45})`);
      soft.addColorStop(1, `rgba(${color},0)`);
      c.fillStyle = soft;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    };
    // In fondo la porta accesa.
    glow(512, 250, 330, '120,206,224', 0.5);
    glow(512, 250, 120, '214,246,250', 0.55);
    // Gli armadi: sette per lato, sempre più piccoli verso il fondo.
    for (const side of [-1, 1])
      for (let i = 0; i < 7; i++) {
        const near = 1 / (1 + i * 0.55);
        const far = 1 / (1 + (i + 1) * 0.55);
        const x = (d: number) => 512 + side * (64 + 620 * d);
        const edge = (d: number, up: number) => 262 + up * (60 + 400 * d);
        const front = c.createLinearGradient(x(near), 0, x(far), 0);
        front.addColorStop(0, '#0a0f14');
        front.addColorStop(1, '#1d3440');
        c.fillStyle = front;
        c.beginPath();
        c.moveTo(x(near), edge(near, -1));
        c.lineTo(x(far), edge(far, -1));
        c.lineTo(x(far), edge(far, 1));
        c.lineTo(x(near), edge(near, 1));
        c.fill();
        for (let k = 0; k < 34; k++) {
          const seed = k + i * 50 + (side > 0 ? 900 : 0);
          const d = far + (near - far) * (0.12 + scatter(seed) * 0.76);
          const y = edge(d, (Math.floor(scatter(seed + 300) * 17) - 8) / 9.5);
          // Solo spie fredde e fioche: il verde e l'ambra che contano sono quelli dell'armadio davanti.
          const color = scatter(seed + 40) > 0.3 ? '96,190,214' : '150,214,190';
          glow(x(d), y, 4 + d * 11, color, 0.34);
        }
      }
    // Il pavimento forato, con la luce sotto.
    for (let i = 0; i < 9; i++) glow(512, 420 + i * 22, 70 + i * 48, '120,220,240', 0.17);
    const shade = c.createLinearGradient(0, 0, 0, 576);
    shade.addColorStop(0, 'rgba(4,8,12,0.7)');
    shade.addColorStop(0.3, 'rgba(4,8,12,0)');
    shade.addColorStop(0.8, 'rgba(4,8,12,0)');
    shade.addColorStop(1, 'rgba(4,8,12,0.75)');
    c.fillStyle = shade;
    c.fillRect(0, 0, 1024, 576);
  });
