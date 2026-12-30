// Rifà gli effetti del gioco e le loro schede. Serve solo per cambiare i suoni. Le musiche le fa musica.py.
//
// Occorrono ffmpeg e una copia dei pacchetti audio CC0 di Kenney, per esempio:
//   git clone https://github.com/Mcamento8/open-game-sfx-index /tmp/sfx
//
//   node scripts/audio/generate.mjs --kenney /tmp/sfx/audio [--reel ascolto.mp3]
//   npx prettier --write src/content/sounds
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const { values: args } = parseArgs({
  options: {
    kenney: { type: 'string' },
    reel: { type: 'string' },
  },
});
if (!args.kenney) throw new Error('Manca --kenney <cartella audio>');

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const work = mkdtempSync(join(tmpdir(), 'cg-audio-'));
const RATE = 44100;

const ffmpeg = (...options) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...options]);
const rawInput = (file, channels) => ['-f', 'f32le', '-ar', `${RATE}`, '-ac', `${channels}`, '-i', file];

/** Campioni in virgola mobile, canali alternati. */
function decode(file, channels, filter) {
  const bytes = execFileSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-i',
      file,
      ...(filter ? ['-af', filter] : []),
      '-f',
      'f32le',
      '-ac',
      `${channels}`,
      '-ar',
      `${RATE}`,
      '-',
    ],
    { maxBuffer: 1 << 29 },
  );
  return new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
}

let count = 0;
function raw(samples) {
  const file = join(work, `${count++}.f32`);
  writeFileSync(file, Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength));
  return file;
}

function concat(parts) {
  const out = new Float32Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

const assets = join(root, 'src/assets/audio');
mkdirSync(assets, { recursive: true });

function encode(name, samples, channels, bitrate) {
  const file = join(assets, `${name}.mp3`);
  ffmpeg(
    ...rawInput(raw(samples), channels),
    '-c:a',
    'libmp3lame',
    '-b:a',
    bitrate,
    '-map_metadata',
    '-1',
    file,
  );
  console.log(`${name}.mp3: ${(statSync(file).size / 1024).toFixed(0)} KB`);
}

// ---------------------------------------------------------------------------------------------- effetti
const kenney = (file, filter) => decode(join(args.kenney, file), 1, filter);

const peak = (samples) => samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0);

/** Sovrappone strati [campioni, ritardo in secondi, volume]. */
function mix(...layers) {
  const out = new Float32Array(Math.max(...layers.map(([s, at]) => s.length + Math.round(at * RATE))));
  for (const [samples, at, level = 1] of layers) {
    const scale = level / peak(samples);
    const offset = Math.round(at * RATE);
    samples.forEach((v, i) => (out[offset + i] += v * scale));
  }
  return out;
}

/** Toglie il silenzio ai capi, sfuma la fine e porta il picco a -3 dB. */
function finish(samples) {
  const scale = 0.708 / peak(samples);
  const audible = (v) => Math.abs(v * scale) > 0.003;
  const from = Math.max(0, samples.findIndex(audible) - 64);
  const to = Math.min(samples.length, samples.findLastIndex(audible) + 1);
  const out = samples.slice(from, to).map((v) => v * scale);
  const fade = Math.min(out.length, Math.round(RATE * 0.012));
  for (let i = 0; i < fade; i++) out[out.length - 1 - i] *= i / fade;
  return out;
}

const pitched = (file, ratio) => kenney(file, `asetrate=${Math.round(RATE * ratio)},aresample=${RATE}`);
const plate = 'impact-sounds/impactPlate_light_00';
const tin = 'impact-sounds/impactGeneric_light_00';

const CC0 = (pack) => ({ author: 'Kenney', license: 'CC0-1.0', source: `https://kenney.nl/assets/${pack}` });

/** nome -> [campioni, volume nel gioco, provenienza]. */
const effects = {
  'ui-open': [kenney('interface-sounds/open_001.ogg'), 0.45, CC0('interface-sounds')],
  'ui-close': [kenney('interface-sounds/close_001.ogg'), 0.45, CC0('interface-sounds')],
  'ui-select': [kenney('interface-sounds/select_001.ogg'), 0.35, CC0('interface-sounds')],
  'prompt-near': [kenney('interface-sounds/confirmation_001.ogg'), 0.3, CC0('interface-sounds')],
  ...Object.fromEntries(
    [0, 1, 2, 3].map((n) => [
      `footstep-${n + 1}`,
      [kenney(`impact-sounds/footstep_concrete_00${n}.ogg`), 0.28, CC0('impact-sounds')],
    ]),
  ),
  'part-pick': [kenney('rpg-audio/metalClick.ogg'), 0.6, CC0('rpg-audio')],
  'part-place': [
    mix([kenney(`${plate}0.ogg`), 0, 0.8], [kenney('ui-audio/switch14.ogg'), 0, 0.5]),
    0.6,
    CC0('impact-sounds'),
  ],
  // Le parti si allontanano: colpetti veri sempre più radi e più acuti.
  explode: [
    mix(
      [kenney('rpg-audio/metalLatch.ogg'), 0, 0.7],
      ...[0.1, 0.16, 0.24, 0.34, 0.47].map((at, i) => [
        pitched(`${i % 2 ? tin : plate}${i % 3}.ogg`, 1 + i * 0.09),
        at,
        0.75 - i * 0.1,
      ]),
    ),
    0.6,
    CC0('impact-sounds'),
  ],
  // Tornano al posto: colpetti sempre più fitti e più gravi, poi lo scatto.
  reassemble: [
    mix(
      ...[0, 0.15, 0.27, 0.36, 0.43].map((at, i) => [
        pitched(`${i % 2 ? tin : plate}${i % 3}.ogg`, 1.36 - i * 0.09),
        at,
        0.35 + i * 0.1,
      ]),
      [kenney('rpg-audio/metalLatch.ogg'), 0.5, 1],
    ),
    0.6,
    CC0('impact-sounds'),
  ],
  success: [kenney('interface-sounds/confirmation_002.ogg'), 0.47, CC0('interface-sounds')],
  'try-again': [kenney('interface-sounds/question_004.ogg'), 0.28, CC0('interface-sounds')],
  // Lo scatto di un interruttore, poi un bagliore.
  'led-on': [
    mix(
      [kenney('ui-audio/switch1.ogg'), 0, 1],
      [kenney('interface-sounds/confirmation_004.ogg'), 0.07, 0.45],
    ),
    0.6,
    CC0('interface-sounds'),
  ],
  'dialogue-line': [kenney('interface-sounds/bong_001.ogg'), 0.45, CC0('interface-sounds')],
  door: [kenney('rpg-audio/doorOpen_1.ogg'), 0.7, CC0('rpg-audio')],
};

for (const [name, entry] of Object.entries(effects)) {
  entry[0] = finish(entry[0]);
  encode(name, entry[0], 1, '96k');
}

// ---------------------------------------------------------------------------------------------- schede
const camel = (name) => name.replace(/-(\w)/g, (_, c) => c.toUpperCase());
const quote = (text) => `'${text.replace(/'/g, "\\'")}'`;

function sheet(file, entries) {
  const imports = entries.map((e) => `import ${camel(e.id)} from '../../assets/audio/${e.id}.mp3?url';`);
  const items = entries.map(
    ({ id, channel, gain, credit }) =>
      `{ id: '${id}', channel: '${channel}', url: ${camel(id)}, gain: ${gain}, ` +
      `credit: { author: ${quote(credit.author)}, license: '${credit.license}', source: '${credit.source}' } },`,
  );
  mkdirSync(join(root, 'src/content/sounds'), { recursive: true });
  writeFileSync(
    join(root, 'src/content/sounds', file),
    `// Scritto da scripts/audio/generate.mjs: si modifica lì.\nimport type { SoundDefinition } from '../../contracts';\n${imports.join('\n')}\n\nexport default [\n${items.join('\n')}\n] satisfies SoundDefinition[];\n`,
  );
}

sheet(
  'effects.ts',
  Object.entries(effects).map(([id, [, gain, credit]]) => ({ id, channel: 'effects', gain, credit })),
);

// ---------------------------------------------------------------------------------------------- ascolto
if (args.reel) {
  const gap = (seconds) => new Float32Array(Math.round(seconds * RATE) * 2);
  const parts = [];
  for (const [samples, gain] of Object.values(effects)) {
    const stereo = new Float32Array(samples.length * 2);
    samples.forEach((v, i) => (stereo[2 * i] = stereo[2 * i + 1] = v * gain));
    parts.push(stereo, gap(0.7));
  }
  mkdirSync(dirname(resolve(args.reel)), { recursive: true });
  ffmpeg(...rawInput(raw(concat(parts)), 2), '-c:a', 'libmp3lame', '-b:a', '160k', resolve(args.reel));
  console.log(`ascolto: ${args.reel}`);
}

rmSync(work, { recursive: true, force: true });
