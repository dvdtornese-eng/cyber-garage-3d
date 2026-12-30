// Rifà tutti i file audio del gioco, le loro schede e i punti di ripetizione. Serve solo per cambiare i suoni.
//
// Occorrono fluidsynth, ffmpeg, il soundfont MuseScore General Lite (MIT; Debian: musescore-general-soundfont-small)
// e una copia dei pacchetti audio CC0 di Kenney, per esempio:
//   git clone https://github.com/Mcamento8/open-game-sfx-index /tmp/sfx
//
//   node scripts/audio/generate.mjs --kenney /tmp/sfx/audio [--soundfont file.sf3] [--reel ascolto.mp3]
//   npx prettier --write src/content/sounds src/audio/loops.ts
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { CHIMES, MUSIC } from './compositions.mjs';

const { values: args } = parseArgs({
  options: {
    kenney: { type: 'string' },
    soundfont: { type: 'string', default: '/usr/share/sounds/sf3/MuseScore_General_Lite.sf3' },
    reel: { type: 'string' },
  },
});
if (!args.kenney) throw new Error('Manca --kenney <cartella audio>');

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const work = mkdtempSync(join(tmpdir(), 'cg-audio-'));
const RATE = 44100;
/** Margine ripetuto prima e dopo il giro nell'MP3: assorbe il riempimento aggiunto da codificatore e decodificatore. */
const PAD_SECONDS = 0.5;
const LOUDNESS = 'I=-18:TP=-1.5:LRA=11';
const TICKS = 480;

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

/** File MIDI a una traccia: eventi [tick, ...byte]. */
function midiFile(microsPerBeat, events) {
  const length = (value) => {
    const bytes = [value & 0x7f];
    while ((value >>= 7)) bytes.unshift((value & 0x7f) | 0x80);
    return bytes;
  };
  const track = [
    0,
    0xff,
    0x51,
    3,
    (microsPerBeat >> 16) & 255,
    (microsPerBeat >> 8) & 255,
    microsPerBeat & 255,
  ];
  let last = 0;
  // A parità di tempo prima si spengono le note, poi si accendono.
  for (const [tick, ...bytes] of [...events].sort((a, b) => a[0] - b[0] || (a[1] & 0xf0) - (b[1] & 0xf0))) {
    track.push(...length(tick - last), ...bytes);
    last = tick;
  }
  track.push(...length(TICKS * 2), 0xff, 0x2f, 0);
  const header = Buffer.from([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, TICKS >> 8, TICKS & 255]);
  const chunk = Buffer.alloc(8);
  chunk.write('MTrk');
  chunk.writeUInt32BE(track.length, 4);
  return Buffer.concat([header, chunk, Buffer.from(track)]);
}

function synthesize(midi, channels) {
  const base = join(work, `${count++}`);
  writeFileSync(`${base}.mid`, midi);
  execFileSync('fluidsynth', [
    ...['-n', '-i', '-q', '-F', `${base}.wav`, '-T', 'wav', '-O', 'float', '-r', `${RATE}`, '-g', '0.5'],
    ...['-C', '0', '-R', '1', '-o', 'synth.reverb.room-size=0.72', '-o', 'synth.reverb.damp=0.35'],
    ...['-o', 'synth.reverb.level=0.75', '-o', 'synth.reverb.width=0.8'],
    args.soundfont,
    `${base}.mid`,
  ]);
  return decode(`${base}.wav`, channels, 'highpass=f=35');
}

/** Numeri ripetibili fra 0 e 1: piccole differenze di tocco, uguali a ogni rigenerazione. */
function seeded(seed) {
  return () => (seed = (seed * 48271) % 2147483647) / 2147483647;
}

const CHANNEL = { pad: 0, arpeggio: 1, melody: 2, bass: 3, drums: 9 };

/** Le note di un giro, in tick dall'inizio. */
function barEvents(track) {
  const random = seeded(7);
  const events = [];
  const note = (part, beat, beats, midi, velocity) => {
    const channel = CHANNEL[part];
    const start = Math.round(beat * TICKS + random() * 6);
    const end = Math.round((beat + beats) * TICKS) - 4;
    const force = Math.max(1, Math.min(127, Math.round(velocity + (random() - 0.5) * 8)));
    events.push([start, 0x90 | channel, midi, force], [end, 0x80 | channel, midi, 0]);
  };
  track.chords.forEach((chord, bar) => {
    const at = bar * 4;
    chord.notes.forEach((midi) => note('pad', at, 4, midi, 46));
    note('bass', at, 1.9, chord.bass, 72);
    note('bass', at + 2, 1.9, chord.bass, 58);
    const step = 4 / track.arpeggio.length;
    track.arpeggio.forEach((n, i) => note('arpeggio', at + i * step, step, chord.notes[n] + 12, i ? 46 : 56));
    for (const [beat, beats, midi] of track.melody[bar]) note('melody', at + beat, beats, midi, 70);
    if (!track.drums) return;
    for (const beat of [0, 2.5]) note('drums', at + beat, 0.25, 36, beat ? 40 : 54);
    for (const beat of [0.5, 1.5, 2.5, 3.5]) note('drums', at + beat, 0.2, 42, 32);
    note('drums', at + 2, 0.25, 37, 30);
  });
  return events;
}

/** Un giro che si richiude senza stacco: si suona tre volte e si tiene quello di mezzo, con le code del primo. */
function renderLoop(track) {
  const bars = track.chords.length;
  // Lunghezza a multipli di 10 ms: intera sia a 44,1 sia a 48 kHz.
  const length = Math.round((bars * 4 * 60 * 100) / track.bpm) * (RATE / 100);
  const microsPerBeat = Math.round((length / RATE / (bars * 4)) * 1e6);
  const events = Object.entries(track.parts).flatMap(([name, part]) => {
    const channel = CHANNEL[name];
    return [
      [0, 0xc0 | channel, part.program],
      [0, 0xb0 | channel, 7, part.volume],
      [0, 0xb0 | channel, 10, part.pan],
      [0, 0xb0 | channel, 91, part.reverb],
    ];
  });
  const once = barEvents(track);
  for (let pass = 0; pass < 3; pass++)
    for (const [tick, ...bytes] of once) events.push([tick + pass * bars * 4 * TICKS, ...bytes]);
  const audio = synthesize(midiFile(microsPerBeat, events), 2);
  const loop = audio.slice(length * 2, length * 4);
  const fade = Math.round(RATE * 0.08);
  for (let i = 0; i < fade; i++) {
    const w = (i + 1) / fade;
    for (let c = 0; c < 2; c++) {
      const at = (length - fade + i) * 2 + c;
      loop[at] = loop[at] * (1 - w) + audio[(length - fade + i) * 2 + c] * w;
    }
  }
  return loop;
}

/** loudnorm in due passate, solo guadagno fisso. Si lavora su tre giri e si ritaglia quello di mezzo. */
function normalize(loop) {
  const measure = (input, filter, output) => {
    const run = spawnSync('ffmpeg', ['-y', '-nostats', ...rawInput(input, 2), '-af', filter, ...output], {
      encoding: 'utf8',
    });
    if (run.status !== 0) throw new Error(run.stderr);
    return JSON.parse(run.stderr.slice(run.stderr.lastIndexOf('{'), run.stderr.lastIndexOf('}') + 1));
  };
  const analyse = (samples) => {
    const file = raw(concat([samples, samples, samples]));
    return [file, measure(file, `loudnorm=${LOUDNESS}:print_format=json`, ['-f', 'null', '-'])];
  };
  let [file, first] = analyse(loop);
  // Se col guadagno fisso i picchi sforassero, li si arrotonda prima: campione per campione, il giro resta chiuso.
  const gain = 10 ** ((-18 - first.input_i) / 20);
  if (+first.input_tp + 20 * Math.log10(gain) > -1.8) {
    const ceiling = 10 ** (-2.5 / 20);
    const knee = ceiling * 0.6;
    loop = loop.map((v) => {
      const level = Math.abs(v) * gain;
      if (level <= knee) return v;
      return (Math.sign(v) * (knee + (ceiling - knee) * Math.tanh((level - knee) / (ceiling - knee)))) / gain;
    });
    [file, first] = analyse(loop);
  }
  const out = join(work, `${count++}.f32`);
  const second = measure(
    file,
    `loudnorm=${LOUDNESS}:linear=true:measured_I=${first.input_i}:measured_TP=${first.input_tp}` +
      `:measured_LRA=${first.input_lra}:measured_thresh=${first.input_thresh}:offset=${first.target_offset}` +
      ':print_format=json',
    ['-f', 'f32le', '-ar', `${RATE}`, '-ac', '2', out],
  );
  if (second.normalization_type !== 'linear')
    throw new Error(`loudnorm non lineare: ${JSON.stringify(second)}`);
  const bytes = readFileSync(out);
  const all = new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  console.log(`  ${first.input_i} LUFS -> ${second.output_i} LUFS, picco ${second.output_tp} dBTP`);
  return all.slice(loop.length, loop.length * 2);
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

// ---------------------------------------------------------------------------------------------- musica
const loops = {};
for (const [id, track] of Object.entries(MUSIC)) {
  console.log(id);
  const loop = normalize(renderLoop(track));
  const pad = PAD_SECONDS * RATE * 2;
  encode(id, concat([loop.slice(-pad), loop, loop.slice(0, pad)]), 2, '80k');
  const bar = Number((240 / track.bpm).toFixed(6));
  loops[id] = { start: PAD_SECONDS, length: loop.length / 2 / RATE, bar, samples: loop };
}

// ---------------------------------------------------------------------------------------------- effetti
const kenney = (file, filter) => decode(join(args.kenney, file), 1, filter);

function chime(name) {
  const { program, notes } = CHIMES[name];
  const events = [
    [0, 0xc0, program],
    [0, 0xb0, 7, 100],
    [0, 0xb0, 91, 45],
  ];
  // 1 movimento = 1 secondo.
  for (const [at, length, midi, force] of notes)
    events.push(
      [Math.round(at * TICKS), 0x90, midi, force],
      [Math.round((at + length) * TICKS), 0x80, midi, 0],
    );
  return synthesize(midiFile(1_000_000, events), 1);
}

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
const SOUNDFONT = {
  author: 'Musica originale; strumenti: MuseScore General di S. Christian Collins',
  license: 'MIT',
  source: 'https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/',
};

/** nome -> [campioni, volume nel gioco, provenienza]. */
const effects = {
  'ui-open': [kenney('interface-sounds/open_001.ogg'), 0.45, CC0('interface-sounds')],
  'ui-close': [kenney('interface-sounds/close_001.ogg'), 0.45, CC0('interface-sounds')],
  'ui-select': [kenney('interface-sounds/select_001.ogg'), 0.35, CC0('interface-sounds')],
  'prompt-near': [chime('prompt-near'), 0.35, SOUNDFONT],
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
  success: [chime('success'), 0.65, SOUNDFONT],
  'try-again': [chime('try-again'), 0.5, SOUNDFONT],
  'led-on': [
    mix([kenney('ui-audio/switch1.ogg'), 0, 1], [chime('led-glow'), 0.07, 0.45]),
    0.75,
    { ...SOUNDFONT, author: 'Interruttore: Kenney (CC0). Bagliore originale con MuseScore General' },
  ],
  'dialogue-line': [chime('dialogue-line'), 0.25, SOUNDFONT],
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
    ({ id, channel, loop, gain, credit }) =>
      `{ id: '${id}', channel: '${channel}', url: ${camel(id)}, ${loop ? 'loop: true, ' : ''}gain: ${gain}, ` +
      `credit: { author: ${quote(credit.author)}, license: '${credit.license}', source: '${credit.source}' } },`,
  );
  mkdirSync(join(root, 'src/content/sounds'), { recursive: true });
  writeFileSync(
    join(root, 'src/content/sounds', file),
    `// Scritto da scripts/audio/generate.mjs: si modifica lì.\nimport type { SoundDefinition } from '../../contracts';\n${imports.join('\n')}\n\nexport default [\n${items.join('\n')}\n] satisfies SoundDefinition[];\n`,
  );
}

sheet(
  'music.ts',
  Object.keys(MUSIC).map((id) => ({ id, channel: 'music', loop: true, gain: 1, credit: SOUNDFONT })),
);
sheet(
  'effects.ts',
  Object.entries(effects).map(([id, [, gain, credit]]) => ({ id, channel: 'effects', gain, credit })),
);

writeFileSync(
  join(root, 'src/audio/loops.ts'),
  `// Scritto da scripts/audio/generate.mjs: si modifica lì.
/** Punto di inizio, durata del giro dentro ogni MP3 e durata di una battuta, in secondi. */
export const LOOPS: Readonly<Record<string, { start: number; length: number; bar?: number }>> = {
${Object.entries(loops)
  .map(([id, { start, length, bar }]) => `'${id}': { start: ${start}, length: ${length}, bar: ${bar} },`)
  .join('\n')}
};
`,
);

// ---------------------------------------------------------------------------------------------- ascolto
if (args.reel) {
  const gap = (seconds) => new Float32Array(Math.round(seconds * RATE) * 2);
  const parts = [];
  for (const { samples } of Object.values(loops)) {
    const excerpt = samples.slice(0, 24 * RATE * 2);
    const fade = 2 * RATE;
    for (let i = 0; i < fade; i++)
      for (let c = 0; c < 2; c++) excerpt[excerpt.length - 2 * i - 2 + c] *= i / fade;
    parts.push(excerpt, gap(1.2));
  }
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
