// Figure della parete video.

import { RepeatWrapping, type CanvasTexture } from 'three';
import { canvasTexture, seeded } from '../../kit';

/** Nome del gioco in mezzo alle piste di un circuito. */
export function titleTexture(title: string): CanvasTexture {
  return canvasTexture(2048, 988, (c) => {
    const [w, h] = [2048, 988];
    const back = c.createRadialGradient(w / 2, h * 0.42, 60, w / 2, h * 0.42, w * 0.62);
    back.addColorStop(0, '#0f4a86');
    back.addColorStop(0.55, '#0a2748');
    back.addColorStop(1, '#050d1a');
    c.fillStyle = back;
    c.fillRect(0, 0, w, h);
    // Punti di una griglia.
    c.fillStyle = 'rgba(120,200,255,0.16)';
    for (let x = 26; x < w; x += 52) for (let y = 26; y < h; y += 52) c.fillRect(x - 1.5, y - 1.5, 3, 3);
    // Piste che entrano dai lati e si fermano prima del titolo.
    const random = seeded(31);
    for (let i = 0; i < 34; i++) {
      const left = i % 2 === 0;
      const x = (value: number) => (left ? value : w - value);
      const y = 40 + (Math.floor(i / 2) / 16) * (h - 80);
      const toCenter = (y < h / 2 ? 1 : -1) * 52 * Math.floor(random() * 3);
      const first = 60 + random() * 150;
      const last = first + Math.abs(toCenter) + 40 + random() * 130;
      c.strokeStyle = c.fillStyle = i % 7 === 3 ? '#fa9f0b' : i % 5 === 2 ? '#8fdc14' : '#38b6ff';
      c.globalAlpha = 0.45 + random() * 0.5;
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(x(0), y);
      c.lineTo(x(first), y);
      c.lineTo(x(first + Math.abs(toCenter)), y + toCenter);
      c.lineTo(x(last), y + toCenter);
      c.stroke();
      c.beginPath();
      c.arc(x(last), y + toCenter, 11, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const words = title.toUpperCase().split(' ');
    words.forEach((word, i) => {
      const y = h * 0.4 + (i - (words.length - 1) / 2) * 250;
      c.font = '700 270px "Archivo Narrow", "Arial Narrow", Arial, sans-serif';
      c.shadowColor = '#2aa7ff';
      c.shadowBlur = 60;
      c.fillStyle = '#eaf7ff';
      c.fillText(word, w / 2, y, w * 0.6);
      c.shadowBlur = 0;
    });
  });
}

/** Targa accesa sopra l'ascensore: la scritta e una freccia in giù. */
export function liftTexture(label: string): CanvasTexture {
  return canvasTexture(1024, 160, (c) => {
    c.fillStyle = '#0d0d0f';
    c.fillRect(0, 0, 1024, 160);
    c.strokeStyle = c.fillStyle = '#ffab2e';
    c.lineWidth = 6;
    c.strokeRect(12, 12, 1000, 136);
    c.shadowColor = '#ff9100';
    c.shadowBlur = 16;
    c.font = '700 96px "CG Archivo Narrow", "Archivo Narrow", "Arial Narrow", Arial, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(label, 452, 84, 780);
    // La freccia in giù.
    c.beginPath();
    for (const [x, y] of [
      [905, 38],
      [943, 38],
      [943, 82],
      [970, 82],
      [924, 128],
      [878, 82],
      [905, 82],
    ] as const)
      c.lineTo(x, y);
    c.fill();
  });
}

/** Forma d'onda che scorre sotto il titolo. */
export function waveTexture(): CanvasTexture {
  const texture = canvasTexture(1024, 96, (c) => {
    c.fillStyle = '#000';
    c.fillRect(0, 0, 1024, 96);
    for (const [size, turns, tint] of [
      [36, 6, '#1f8bff'],
      [24, 10, '#38d0ff'],
    ] as const) {
      c.strokeStyle = tint;
      c.lineWidth = 3;
      c.beginPath();
      for (let x = 0; x <= 1024; x += 4) {
        const t = (x / 1024) * Math.PI * 2;
        c.lineTo(x, 48 + Math.sin(t * turns) * size * (0.4 + 0.6 * Math.abs(Math.sin(t))));
      }
      c.stroke();
    }
  });
  texture.wrapS = RepeatWrapping;
  return texture;
}
