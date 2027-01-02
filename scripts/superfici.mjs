// Prepara src/assets/textures/superfici.webp: una riga per superficie, quattro colonne di grigi
// (dettaglio, ruvidità, normale x, normale y). Il colore lo mettono i vertici.
//
// Uso: node scripts/superfici.mjs CARTELLA_ORIGINALI
// Gli originali 1k di Poly Haven (CC0) si scaricano da https://polyhaven.com con i nomi qui sotto,
// come NOME_col.jpg, NOME_rough.jpg, NOME_nor.jpg e NOME_ao.jpg.

import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const SIZE = 512;
// Stesso ordine di SURFACES in src/rendering/surfaces.ts. `flatten` toglie le macchie larghe che tradiscono la ripetizione.
const LAYERS = [
  { kind: 'paint', source: 'concrete_floor_worn_001', flatten: 0.9 },
  { kind: 'plaster', source: 'painted_plaster_wall', flatten: 0.7 },
  { kind: 'concrete', source: 'garage_floor', flatten: 0.35 },
  { kind: 'paving', source: 'rectangular_paving', flatten: 0.2 },
  { kind: 'stone', source: 'granular_concrete', flatten: 0.8 },
  { kind: 'wood', source: 'oak_veneer_01', flatten: 0.4 },
  { kind: 'metal' },
  { kind: 'fabric', source: 'poly_wool_herringbone', flatten: 0.8 },
  { kind: 'grass', source: 'leafy_grass', flatten: 0.6 },
  { kind: 'bark', source: 'bark_willow', flatten: 0.4 },
  { kind: 'brick', source: 'painted_brick', flatten: 0.3 },
];

const folder = process.argv[2];
if (!folder) throw new Error('Manca la cartella degli originali');
const layers = await Promise.all(
  LAYERS.map(async (layer) => ({
    ...layer,
    images:
      layer.source &&
      (await Promise.all(
        ['col', 'rough', 'nor', 'ao'].map(async (map) =>
          (await readFile(join(folder, `${layer.source}_${map}.jpg`))).toString('base64'),
        ),
      )),
  })),
);

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
const { data, report } = await page.evaluate(
  async ({ layers, SIZE }) => {
    const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
    const pixels = async (base64) => {
      const image = new Image();
      image.src = `data:image/jpeg;base64,${base64}`;
      await image.decode();
      const context = canvas(SIZE, SIZE).getContext('2d');
      context.imageSmoothingQuality = 'high';
      context.drawImage(image, 0, 0, SIZE, SIZE);
      return context.getImageData(0, 0, SIZE, SIZE).data;
    };
    /** Media mobile che si richiude sui bordi, in orizzontale (step 1) o verticale (step SIZE). */
    const smear = (values, radius, vertical) => {
      const out = new Float32Array(values.length);
      for (let line = 0; line < SIZE; line++) {
        const at = (i) => (vertical ? ((i + SIZE) % SIZE) * SIZE + line : line * SIZE + ((i + SIZE) % SIZE));
        let sum = 0;
        for (let i = -radius; i <= radius; i++) sum += values[at(i)];
        for (let i = 0; i < SIZE; i++) {
          out[at(i)] = sum / (radius * 2 + 1);
          sum += values[at(i + radius + 1)] - values[at(i - radius)];
        }
      }
      return out;
    };
    const mean = (values) => values.reduce((a, b) => a + b, 0) / values.length;
    const spread = (values) => {
      const m = mean(values);
      return Math.sqrt(mean(values.map((v) => (v - m) ** 2)));
    };

    const photo = async ({ images, flatten }) => {
      const [col, rough, nor, ao] = await Promise.all(images.map(pixels));
      const linear = (v) => (v / 255) ** 2.2;
      const light = Float32Array.from(
        { length: SIZE * SIZE },
        (_, i) =>
          (linear(col[i * 4]) * 0.2126 + linear(col[i * 4 + 1]) * 0.7152 + linear(col[i * 4 + 2]) * 0.0722) *
          (0.4 + (0.6 * ao[i * 4]) / 255),
      );
      const wide = smear(smear(light, SIZE / 8, false), SIZE / 8, true);
      const channel = (source, c) =>
        Float32Array.from({ length: SIZE * SIZE }, (_, i) => source[i * 4 + c] / 255);
      return [
        light.map((v, i) => v / Math.max(wide[i], 1e-3) ** flatten),
        channel(rough, 0),
        channel(nor, 0),
        channel(nor, 1),
      ];
    };
    /** Metallo spazzolato: righe lunghe lungo v. */
    const brushed = () => {
      let seed = 7;
      const noise = Float32Array.from(
        { length: SIZE * SIZE },
        () => (seed = (seed * 16807) % 2147483647) / 2147483647,
      );
      const lines = smear(smear(noise, 60, true), 40, true);
      const m = mean(lines);
      const s = spread(lines);
      const unit = lines.map((v) => (v - m) / s);
      return [
        unit.map((v) => Math.exp(v * 0.06)),
        unit.map((v) => 0.5 + v * 0.07),
        unit.map((_, i) => 0.5 + (unit[i - (i % SIZE) + ((i + 1) % SIZE)] - unit[i]) * 0.04),
        unit.map(() => 0.5),
      ];
    };

    const sheet = canvas(SIZE * 4, SIZE * layers.length);
    const context = sheet.getContext('2d');
    const report = [];
    for (const [row, layer] of layers.entries()) {
      const maps = layer.images ? await photo(layer) : brushed();
      const m = mean(maps[0]);
      maps[0] = maps[0].map((v) => v / m);
      report.push(
        `${layer.kind}: dettaglio ±${spread(maps[0]).toFixed(2)}, ruvidità ${mean(maps[1]).toFixed(2)} ±${spread(maps[1]).toFixed(2)}`,
      );
      // Il dettaglio vale 1 in media: da 0 a 4, con la radice per dare più passi agli scuri.
      maps[0] = maps[0].map((v) => Math.sqrt(Math.min(v, 4) / 4));
      maps.forEach((values, column) => {
        const tile = context.createImageData(SIZE, SIZE);
        values.forEach((v, i) => tile.data.set([v * 255, v * 255, v * 255, 255], i * 4));
        context.putImageData(tile, column * SIZE, row * SIZE);
      });
    }
    return { data: sheet.toDataURL('image/webp', 0.62), report };
  },
  { layers, SIZE },
);
await browser.close();
const bytes = Buffer.from(data.slice(data.indexOf(',') + 1), 'base64');
await writeFile(new URL('../src/assets/textures/superfici.webp', import.meta.url), bytes);
console.log(report.join('\n'));
console.log(`superfici.webp: ${Math.round(bytes.length / 1024)} KB`);
