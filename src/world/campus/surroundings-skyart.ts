// Il cielo dipinto al tramonto: sfumatura, nubi a strisce illuminate da sotto e, in fondo, il profilo
// sfumato di città e alberi. Si dipinge una volta sola in una tela che avvolge tutto l'orizzonte.

import { Color } from 'three';
import { canvasTexture, random } from './kit';

/** Foschia all'orizzonte: è anche il colore della nebbia. */
export const HAZE = '#9f8295';
/** Quota più bassa dipinta, in gradi: sotto c'è il prato. */
export const LOWEST = -6;

/** Azimut del sole in gradi: 0 è verso il garage (−Z), 90 verso +X. */
const SUN_AZIMUTH = 112;

/** Colori per quota, in gradi. */
const GRADIENT: [number, string][] = [
  [LOWEST, HAZE],
  [0, '#b0878f'],
  [2.5, '#d29173'],
  [5, '#b77e7f'],
  [8.5, '#846b91'],
  [13, '#60679b'],
  [22, '#3f5a96'],
  [42, '#28457f'],
  [90, '#132652'],
];

/** Riga della tela (0 in basso, 1 in cima): la radice dà più punti vicino all'orizzonte. */
export const rowOf = (degrees: number) => Math.sqrt((degrees - LOWEST) / (90 - LOWEST));
export const degreesOf = (row: number) => LOWEST + row * row * (90 - LOWEST);

const smooth = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Rumore che si richiude dopo `period` caselle in orizzontale. */
function noise(seed: number): (x: number, y: number, period: number) => number {
  const rand = random(seed);
  const table = Float32Array.from({ length: 4096 }, () => rand());
  const at = (x: number, y: number) => table[(x + y * 67) & 4095]!;
  return (x, y, period) => {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = smooth(0, 1, x - x0);
    const fy = smooth(0, 1, y - y0);
    const a = ((x0 % period) + period) % period;
    const b = (a + 1) % period;
    const low = at(a, y0) + (at(b, y0) - at(a, y0)) * fx;
    const high = at(a, y0 + 1) + (at(b, y0 + 1) - at(a, y0 + 1)) * fx;
    return low + (high - low) * fy;
  };
}

/** Sfumatura e nubi, punto per punto: a bassa risoluzione, sono forme morbide. */
function weather(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(width, height);
  const value = noise(17);
  const cloud = (turn: number, level: number) => {
    let sum = 0;
    let weight = 0.55;
    for (let octave = 0, cells = 14; octave < 4; octave++, cells *= 2) {
      sum += value(turn * cells, level * (cells / 14) + octave * 19, cells) * weight;
      weight *= 0.52;
    }
    return sum;
  };
  // Le tinte restano in sRGB: si sfumano come le stenderebbe un pittore.
  const rgb = (hex: string) => {
    const value = Number.parseInt(hex.slice(1), 16);
    return [value >> 16, (value >> 8) & 255, value & 255];
  };
  const stops = GRADIENT.map(([at, hex]) => [at, rgb(hex)] as const);
  const [glow, lowBody, highBody, lowLit, highLit] = [
    '#ff9e55',
    '#7c5c80',
    '#343f6e',
    '#ffc08a',
    '#c57f98',
  ].map(rgb) as [number[], number[], number[], number[], number[]];
  const pixel = [0, 0, 0];
  const toward = (to: number[], amount: number) => {
    for (let c = 0; c < 3; c++) pixel[c]! += (to[c]! - pixel[c]!) * amount;
  };

  for (let y = 0; y < height; y++) {
    const degrees = degreesOf(1 - (y + 0.5) / height);
    let k = 1;
    while (k < stops.length - 1 && stops[k]![0] < degrees) k++;
    const [a, from] = stops[k - 1]!;
    const [b, to] = stops[k]!;
    const mix = Math.min(1, Math.max(0, (degrees - a) / (b - a)));
    const low = Math.exp(-(((degrees - 3) / 7) ** 2));
    const high = smooth(7, 26, degrees);
    // Vicino all'orizzonte le strisce si schiacciano.
    const level = Math.log(Math.max(0.5, degrees + 5)) * 6.5;
    const sky = smooth(1.2, 4, degrees) * (1 - smooth(30, 55, degrees));
    for (let x = 0; x < width; x++) {
      const turn = x / width;
      for (let c = 0; c < 3; c++) pixel[c] = from[c]! + (to[c]! - from[c]!) * mix;
      const away = ((((turn - 0.5) * 360 - SUN_AZIMUTH + 540) % 360) - 180) / 75;
      const sun = Math.exp(-away * away);
      toward(glow!, low * sun * 0.65);
      if (sky > 0) {
        const bend = cloud(turn, level * 0.3 + 40) - 0.5;
        const at = level + bend * 2.4;
        const density = cloud(turn, at);
        const cover = smooth(0.52, 0.66, density) * sky;
        if (cover > 0) {
          // Dove sotto c'è meno nube si vede la pancia accesa dal sole.
          const belly = smooth(0.015, 0.13, density - cloud(turn, at - 0.42));
          const body = lowBody!.map((v, c) => v + (highBody![c]! - v) * high);
          const lit = lowLit!.map((v, c) => v + (highLit![c]! - v) * high);
          toward(body, cover * 0.9);
          toward(lit, cover * belly * (0.7 + 0.3 * sun));
        }
      }
      const i = (y * width + x) * 4;
      image.data[i] = pixel[0]!;
      image.data[i + 1] = pixel[1]!;
      image.data[i + 2] = pixel[2]!;
      image.data[i + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

/** Profilo di città e alberi: due quinte, la lontana nella foschia e la vicina più scura. */
function skyline(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const x = (azimuth: number) => (azimuth / 360 + 0.5) * width;
  const y = (degrees: number) => (1 - rowOf(degrees)) * height;
  const fade = (top: string, at: number) => {
    const gradient = ctx.createLinearGradient(0, y(at), 0, y(-4.5));
    gradient.addColorStop(0, top);
    gradient.addColorStop(0.55, top);
    gradient.addColorStop(1, HAZE);
    return gradient;
  };
  const rect = (from: number, wide: number, top: number, bottom = LOWEST) =>
    ctx.fillRect(x(from), y(top), (wide / 360) * width, y(bottom) - y(top));
  const rand = random(53);

  const city = (color: string, tallest: number, lamps: number) => {
    for (let azimuth = -180; azimuth < 180;) {
      const wide = 1.4 + rand() * 4;
      const top = 0.8 + rand() * rand() * tallest;
      ctx.fillStyle = fade(color, tallest * 0.8);
      rect(azimuth, wide - 0.15, top);
      const shape = rand();
      if (shape < 0.3) rect(azimuth + wide * 0.2, wide * 0.5, top + 0.55, top - 0.1);
      else if (shape < 0.45) rect(azimuth + wide * 0.45, 0.14, top + 1.5, top - 0.1);
      else if (shape < 0.55) {
        ctx.beginPath();
        ctx.moveTo(x(azimuth), y(top - 0.05));
        ctx.lineTo(x(azimuth + wide - 0.15), y(top + 0.9));
        ctx.lineTo(x(azimuth + wide - 0.15), y(top - 0.05));
        ctx.fill();
      }
      // Finestre lontane: puntini caldi.
      ctx.fillStyle = 'rgba(255, 206, 148, 0.75)';
      for (let i = 0; i < lamps; i++)
        if (rand() < 0.5) rect(azimuth + rand() * (wide - 0.5), 0.22, 0.5 + rand() * (top - 0.6), 0.34);
      azimuth += wide + (rand() < 0.2 ? rand() * 2.5 : 0);
    }
  };
  const canopy = (color: string, low: number, size: number) => {
    ctx.fillStyle = fade(color, low + size * 2);
    rect(-180, 360, low - size * 0.6);
    for (let azimuth = -180; azimuth < 180; azimuth += 0.45 + rand() * 0.8) {
      const radius = size * (0.5 + rand() * rand() * 1.3);
      const at = low + Math.sin(azimuth * 0.17) * size * 0.5 + rand() * size * 0.5 - size * 0.6;
      const rx = (radius / 360) * width;
      const ry = (y(at - radius) - y(at + radius)) / 2;
      for (let lobe = 0; lobe < 3; lobe++) {
        ctx.beginPath();
        ctx.ellipse(
          x(azimuth) + (rand() - 0.5) * rx * 1.6,
          y(at) - rand() * ry * 0.8,
          rx * 0.75,
          ry * 0.75,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
  };

  city('#80698f', 5.2, 4);
  canopy('#6b5d80', 0.6, 0.55);
  city('#56506f', 2.6, 3);
  canopy('#3f4258', 0.25, 0.6);
}

/** La tela intera: `width` punti per il giro completo. */
export function paintSky(width: number) {
  const height = width / 4;
  return canvasTexture(width, height, (ctx) => {
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(weather(Math.min(1536, width), Math.min(384, height)), 0, 0, width, height);
    // Il profilo si disegna a metà misura e si ingrandisce: viene sfumato senza filtri, che su una
    // tela così grande costano minuti a chi disegna senza scheda grafica.
    const far = document.createElement('canvas');
    far.width = width / 2;
    far.height = height / 2;
    skyline(far.getContext('2d')!, far.width, far.height);
    ctx.drawImage(far, 0, 0, width, height);
  });
}

export const haze = new Color(HAZE);
