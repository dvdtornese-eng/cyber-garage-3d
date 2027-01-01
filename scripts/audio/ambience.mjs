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

/**
 * Il brano della radio di Tullio, scritto qui nota per nota: otto battute allegre, poi da capo.
 * Passa da un altoparlante piccolo e vecchio: pochi bassi, pochi acuti, qualche scoppiettio.
 */
function radio() {
  const beat = 60 / 112;
  const out = new Float32Array(Math.round(32 * beat * RATE));
  const pitch = (note) => 440 * 2 ** ((note - 69) / 12);
  // Le code delle note rientrano dall'inizio: il giro non ha stacchi.
  const add = (start, seconds, voice) => {
    const from = Math.round(start * beat * RATE);
    const length = Math.round(seconds * RATE);
    for (let i = 0; i < length; i++) {
      const t = i / RATE;
      const envelope = Math.min(1, t / 0.012) * Math.min(1, (seconds - t) / 0.06);
      out[(from + i) % out.length] += voice(t) * envelope;
    }
  };
  const sine = (hz, t) => Math.sin(2 * Math.PI * hz * t);
  // Do, La minore, Fa, Sol: due volte. Basso sui tempi forti, accordi in levare.
  const chords = [
    [48, 64, 67, 72],
    [45, 64, 69, 72],
    [41, 65, 69, 72],
    [43, 62, 67, 71],
  ];
  for (let bar = 0; bar < 8; bar++) {
    const [root, ...chord] = chords[bar % 4];
    for (const [at, note] of [
      [0, root],
      [2, root + 7],
    ])
      add(bar * 4 + at, beat * 1.4, (t) => 0.5 * sine(pitch(note), t) * Math.exp(-t * 2));
    for (const at of [1.5, 3.5])
      for (const note of chord)
        add(bar * 4 + at, 0.22, (t) => 0.09 * sine(pitch(note), t) * Math.exp(-t * 9));
  }
  // La melodia: [battito, nota, durata in battiti].
  const tune = [
    [0, 76, 1],
    [1, 79, 0.5],
    [1.5, 76, 0.5],
    [2, 74, 1],
    [3, 72, 1],
    [4, 69, 1.5],
    [5.5, 72, 0.5],
    [6, 76, 2],
    [8, 77, 1],
    [9, 76, 0.5],
    [9.5, 74, 0.5],
    [10, 72, 1],
    [11, 69, 1],
    [12, 71, 1],
    [13, 74, 1],
    [14, 79, 1.5],
    [16, 76, 0.5],
    [16.5, 77, 0.5],
    [17, 79, 1],
    [18, 84, 1.5],
    [19.5, 79, 0.5],
    [20, 81, 1],
    [21, 76, 1],
    [22, 72, 2],
    [24, 74, 0.5],
    [24.5, 76, 0.5],
    [25, 77, 1],
    [26, 81, 1],
    [27, 77, 1],
    [28, 74, 1],
    [29, 71, 1],
    [30, 72, 2],
  ];
  for (const [at, note, length] of tune)
    add(at, length * beat * 0.95, (t) => {
      const hz = pitch(note);
      const wobble = 0.004 * sine(5.5, t) * Math.min(1, t * 3);
      const phase = hz * t + (hz * wobble) / (2 * Math.PI * 5.5);
      const body = Math.sin(2 * Math.PI * phase) + 0.3 * Math.sin(6 * Math.PI * phase);
      return 0.28 * body * (0.6 + 0.4 * Math.exp(-t * 4));
    });
  // Spazzole sul secondo e quarto battito.
  const noise = random(11);
  for (let at = 1; at < 32; at += 2) add(at, 0.16, (t) => 0.07 * noise() * Math.exp(-t * 22));
  // L'altoparlante: due filtri a un polo per lato, passati due volte perché il giro resti continuo.
  const low = 1 - Math.exp((-2 * Math.PI * 3200) / RATE);
  const high = 1 - Math.exp((-2 * Math.PI * 320) / RATE);
  const state = [0, 0, 0, 0];
  const speaker = new Float32Array(out.length);
  for (let pass = 0; pass < 2; pass++)
    for (let i = 0; i < out.length; i++) {
      state[0] += (out[i] - state[0]) * low;
      state[1] += (state[0] - state[1]) * low;
      state[2] += (state[1] - state[2]) * high;
      const first = state[1] - state[2];
      state[3] += (first - state[3]) * high;
      speaker[i] = first - state[3];
    }
  const crackle = random(23);
  return speaker.map((v) => v + 0.004 * crackle() + (crackle() > 0.9997 ? 0.05 * crackle() : 0));
}

function level(samples, decibels = LEVEL) {
  const rms = Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length);
  const peak = samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
  const scale = Math.min(10 ** (decibels / 20) / rms, 0.7 / peak);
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

/** nome -> [campioni, provenienza, volume medio se diverso]. */
const beds = {
  'ambience-birds': [seamless(recorded('forest-1.mp3'), 1), OGA('isaiah658', 'ambient-bird-sounds')],
  'ambience-water': [seamless(recorded('water_flow-2.mp3'), 0.8), OGA('rubberduck', '100-cc0-sfx-2')],
  'ambience-room': [room(12), OWN],
  'ambience-radio': [radio(), OWN, -24],
};

const loops = {};
for (const [name, [samples, , decibels]] of Object.entries(beds)) {
  const loop = level(samples, decibels);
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
