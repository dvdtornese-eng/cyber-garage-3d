// Carta, schermi e cerchi disegnati per i banchi di «Decidi»: ogni foglio si ridisegna sulla stessa texture.

import * as THREE from 'three';

export const CREAM = '#f3e7c9';
export const INK = '#2a1d12';
export const ORANGE = '#e8740c';
export const LIME = '#b8ff3a';
export const NIGHT = '#0f130b';

export type Pen = CanvasRenderingContext2D;
type Draw = (pen: Pen, width: number, height: number) => void;

export interface Sheet {
  mesh: THREE.Mesh;
  draw(paint: Draw): void;
}

/** `lit`: brilla come uno schermo; se no è carta e prende la luce del banco. */
export function createSheet(width: number, height: number, pixels: number, lit = false): Sheet {
  const canvas = document.createElement('canvas');
  canvas.width = pixels;
  canvas.height = Math.round((pixels * height) / width);
  const pen = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    lit
      ? new THREE.MeshBasicMaterial({ map: texture, toneMapped: false })
      : new THREE.MeshStandardMaterial({
          map: texture,
          roughness: 0.55,
          emissive: 0xffffff,
          emissiveMap: texture,
          emissiveIntensity: 0.32,
        }),
  );
  return {
    mesh,
    draw(paint) {
      pen.save();
      pen.clearRect(0, 0, canvas.width, canvas.height);
      paint(pen, canvas.width, canvas.height);
      pen.restore();
      texture.needsUpdate = true;
    },
  };
}

export const font = (pen: Pen, size: number, weight = 700) => {
  pen.font = `${weight} ${size}px 'CG Barlow', system-ui, sans-serif`;
};

/** Scrive andando a capo, e rimpicciolisce finché sta nelle righe date. Torna l'altezza usata. */
export function write(
  pen: Pen,
  text: string,
  box: { x: number; y: number; width: number; size: number; lines?: number; align?: CanvasTextAlign },
): number {
  const { x, y, width, lines = 3, align = 'left' } = box;
  let { size } = box;
  let rows: string[] = [];
  for (; size > 10; size -= 2) {
    font(pen, size);
    rows = [''];
    for (const word of text.split(' ')) {
      const longer = `${rows.at(-1)} ${word}`.trim();
      if (pen.measureText(longer).width <= width || rows.at(-1) === '') rows[rows.length - 1] = longer;
      else rows.push(word);
    }
    if (rows.length <= lines && rows.every((row) => pen.measureText(row).width <= width)) break;
  }
  pen.textAlign = align;
  pen.textBaseline = 'top';
  const at = align === 'center' ? x + width / 2 : x;
  rows.forEach((row, i) => pen.fillText(row, at, y + i * size * 1.16));
  return rows.length * size * 1.16;
}

export function rounded(pen: Pen, x: number, y: number, w: number, h: number, r: number, fill: string): void {
  pen.fillStyle = fill;
  pen.beginPath();
  pen.roundRect(x, y, w, h, r);
  pen.fill();
}

/** Un anello lime che segna un punto della foto. Nasce nascosto. */
export function createRing(radius: number): THREE.Mesh {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(radius, radius + 0.035, 48),
    new THREE.MeshBasicMaterial({ color: 0xb8ff3a, toneMapped: false, transparent: true }),
  );
  ring.visible = false;
  return ring;
}

/** La spunta o il «non torna», tonda come un timbro. */
export function stamp(pen: Pen, x: number, y: number, r: number, good: boolean): void {
  pen.save();
  pen.translate(x, y);
  pen.rotate(-0.16);
  pen.beginPath();
  pen.arc(0, 0, r, 0, Math.PI * 2);
  pen.fillStyle = good ? LIME : ORANGE;
  pen.fill();
  pen.lineWidth = r * 0.07;
  pen.strokeStyle = NIGHT;
  pen.beginPath();
  pen.arc(0, 0, r * 0.84, 0, Math.PI * 2);
  pen.stroke();
  pen.lineWidth = r * 0.2;
  pen.lineCap = pen.lineJoin = 'round';
  pen.beginPath();
  if (good) {
    pen.moveTo(-r * 0.42, r * 0.02);
    pen.lineTo(-r * 0.1, r * 0.34);
    pen.lineTo(r * 0.46, -r * 0.34);
  } else {
    pen.moveTo(-r * 0.32, -r * 0.32);
    pen.lineTo(r * 0.32, r * 0.32);
    pen.moveTo(r * 0.32, -r * 0.32);
    pen.lineTo(-r * 0.32, r * 0.32);
  }
  pen.stroke();
  pen.restore();
}
