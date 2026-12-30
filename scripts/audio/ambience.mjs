// Rifà i suoni d'ambiente (canale «ambience»), le loro schede e i punti di ripetizione.
//
// Occorrono ffmpeg e npm: le registrazioni CC0 arrivano dal pacchetto game-sound-effects, che le
// raccoglie da OpenGameArt. Il fondo delle stanze è calcolato qui, quindi è originale.
//
//   node scripts/audio/ambience.mjs
//   npx prettier --write src/content/sounds/ambience.ts src/audio/ambience-loops.ts
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PACKAGE = 'game-sound-effects@0.2.6';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const work = mkdtempSync(join(tmpdir(), 'cg-ambience-'));
const RATE = 44100;
/** Margine ripetuto prima e dopo il giro nell'MP3: assorbe il riempimento aggiunto da codificatore e decodificatore. */
const PAD = RATE / 2;
/** Volume medio di ogni fondo, in dBFS: poi si regola nel gioco. */
const LEVEL = -30;

const [archive] = execFileSync('npm', ['pack', PACKAGE, '--silent'], { cwd: work, encoding: 'utf8' })
  .trim()
  .split('\n')
  .slice(-1);
execFileSync('tar', ['xzf', archive], { cwd: work });

function decode(file) {
  const bytes = execFileSync(
    'ffmpeg',
    ['-v', 'error', '-i', file, '-f', 'f32le', '-ac', '1', '-ar', `${RATE}`, '-'],
    { maxBuffer: 1 << 28 },
  );
  return new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
}

const recorded = (name) => decode(join(work, 'package/public/sounds/opengameart', name));

/** Chiude il giro su se stesso: la coda sfuma dentro l'inizio, a potenza costante. */
function seamless(samples, seconds) {
  const fade = Math.round(seconds * RATE);
  const out = samples.slice(0, samples.length - fade);
  for (let i = 0; i < fade; i++) {
    const t = ((i / fade) * Math.PI) / 2;
    out[i] = samples[i] * Math.sin(t) + samples[out.length + i] * Math.cos(t);
  }
  return out;
}

/** Numeri casuali sempre uguali, per rifare lo stesso file. */
function random(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 31 - 1;
  };
}

/** Il fondo di un'officina: aria che si muove, un brontolio basso, un filo di corrente. */
function room(seconds) {
  const noise = random(7);
  const fade = 2;
  const raw = new Float32Array(Math.round((seconds + fade) * RATE));
  let low = 0;
  let air = 0;
  let slow = 0;
  for (let i = 0; i < raw.length; i++) {
    low = low * 0.985 + noise() * 0.015;
    air += (noise() - air) * 0.3;
    slow += (air - slow) * 0.08;
    raw[i] = low * 1.6 + (air - slow) * 0.035;
  }
  const loop = seamless(raw, fade);
  // Frequenze con un numero intero di onde nel giro: il ronzio non scatta.
  return loop.map((v, i) => {
    const t = i / RATE;
    const swell = 1 + 0.12 * Math.sin((4 * Math.PI * i) / loop.length);
    return v * swell + 0.006 * Math.sin(2 * Math.PI * 100 * t) + 0.002 * Math.sin(2 * Math.PI * 200 * t);
  });
}

function level(samples) {
  const rms = Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length);
  const peak = samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
  const scale = Math.min(10 ** (LEVEL / 20) / rms, 0.7 / peak);
  return samples.map((v) => v * scale);
}

const OGA = (author, page) => ({
  author,
  license: 'CC0-1.0',
  source: `https://opengameart.org/content/${page}`,
});
const OWN = {
  author: 'original',
  license: 'original',
  source: 'https://github.com/dvdtornese-eng/cyber-garage-3d/blob/main/scripts/audio/ambience.mjs',
};

/** nome -> [campioni, provenienza]. */
const beds = {
  'ambience-birds': [seamless(recorded('forest-1.mp3'), 1), OGA('isaiah658', 'ambient-bird-sounds')],
  'ambience-water': [seamless(recorded('water_flow-2.mp3'), 0.8), OGA('rubberduck', '100-cc0-sfx-2')],
  'ambience-room': [room(12), OWN],
};

const loops = {};
for (const [name, [samples]] of Object.entries(beds)) {
  const loop = level(samples);
  const padded = new Float32Array(loop.length + PAD * 2);
  padded.set(loop.subarray(loop.length - PAD));
  padded.set(loop, PAD);
  padded.set(loop.subarray(0, PAD), PAD + loop.length);
  const raw = join(work, `${name}.raw`);
  writeFileSync(raw, padded);
  const file = join(root, `src/assets/audio/${name}.mp3`);
  execFileSync('ffmpeg', [
    ...['-v', 'error', '-y', '-f', 'f32le', '-ar', `${RATE}`, '-ac', '1', '-i', raw],
    ...['-codec:a', 'libmp3lame', '-b:a', '64k', file],
  ]);
  loops[name] = { start: PAD / RATE, length: Number((loop.length / RATE).toFixed(3)) };
  console.log(`${name}.mp3: ${(statSync(file).size / 1024).toFixed(0)} KB`);
}

const variable = (name) => name.replace(/-(\w)/g, (_, c) => c.toUpperCase());
writeFileSync(
  join(root, 'src/content/sounds/ambience.ts'),
  `// Scritto da scripts/audio/ambience.mjs: si modifica lì.
import type { SoundDefinition } from '../../contracts';
${Object.keys(beds)
  .map((name) => `import ${variable(name)} from '../../assets/audio/${name}.mp3?url';`)
  .join('\n')}

export default [
${Object.entries(beds)
  .map(
    ([name, [, credit]]) =>
      `{ id: '${name}', channel: 'ambience', url: ${variable(name)}, loop: true, credit: ${JSON.stringify(credit)} },`,
  )
  .join('\n')}
] satisfies SoundDefinition[];
`,
);
writeFileSync(
  join(root, 'src/audio/ambience-loops.ts'),
  `// Scritto da scripts/audio/ambience.mjs: si modifica lì.
/** Punto di inizio e durata del giro dentro ogni MP3, in secondi. */
export const AMBIENCE_LOOPS: Readonly<Record<string, { start: number; length: number }>> = {
${Object.entries(loops)
  .map(([name, { start, length }]) => `'${name}': { start: ${start}, length: ${length} },`)
  .join('\n')}
};
`,
);
rmSync(work, { recursive: true, force: true });
