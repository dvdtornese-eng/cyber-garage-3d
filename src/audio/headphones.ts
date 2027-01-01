// Il brano delle cuffie dello Studio: si sente solo lì, una chitarra pizzicata in stereo scritta nota
// per nota. Si calcola quando si indossano le cuffie, così non pesa sul gioco.

export const HEADPHONES_DISCOVERY = 'le-cuffie-dello-studio';

/** Basta per delle corde, e si calcola in un attimo anche su un computer modesto. */
export const HEADPHONES_RATE = 24000;
const BEAT = 60 / 104;
/** Otto battute, più il tempo perché l'ultimo accordo si spenga. */
export const HEADPHONES_SECONDS = 32 * BEAT + 2.4;

const pitch = (note: number) => 440 * 2 ** ((note - 69) / 12);

/** Re, Si minore, Sol, La, Re, Fa diesis minore, Sol, La: basso e tre corde. */
const CHORDS: readonly (readonly number[])[] = [
  [50, 62, 66, 69],
  [47, 59, 62, 66],
  [43, 59, 62, 67],
  [45, 61, 64, 69],
  [50, 62, 66, 69],
  [42, 61, 66, 69],
  [43, 62, 67, 71],
  [45, 61, 64, 69],
];
/** L'arpeggio di una battuta: quale corda dell'accordo a ogni mezzo battito. */
const PICKING = [0, 2, 1, 3, 0, 2, 3, 1] as const;
/** La melodia: [battito, nota, durata in battiti]. */
const TUNE: readonly (readonly [number, number, number])[] = [
  [2, 78, 1],
  [3, 81, 1],
  [4, 78, 2],
  [7, 76, 0.5],
  [7.5, 78, 0.5],
  [8, 79, 1.5],
  [9.5, 78, 0.5],
  [10, 76, 2],
  [12, 73, 1],
  [13, 76, 1],
  [14, 81, 2],
  [16, 78, 1],
  [17, 81, 0.5],
  [17.5, 83, 0.5],
  [18, 86, 2],
  [20, 85, 1.5],
  [21.5, 81, 0.5],
  [22, 78, 2],
  [24, 79, 1],
  [25, 83, 1],
  [26, 81, 1],
  [27, 79, 1],
  [28, 76, 1],
  [29, 73, 1],
  [30, 74, 2],
];

/** Numeri a caso sempre uguali, fra -1 e 1. */
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state / 2147483647) * 2 - 1;
  };
}

/** Le due orecchie, sinistra e destra, al ritmo di campionamento chiesto. */
export function renderHeadphones(rate: number): [Float32Array, Float32Array] {
  const length = Math.ceil(HEADPHONES_SECONDS * rate);
  const left = new Float32Array(length);
  const right = new Float32Array(length);
  const noise = random(29);

  /** Mette un suono al suo battito; `pan` va da -1 (sinistra) a 1 (destra). */
  const place = (beat: number, samples: Float32Array, level: number, pan: number) => {
    const from = Math.round(beat * BEAT * rate);
    const count = Math.min(samples.length, length - from);
    for (let i = 0; i < count; i++) {
      left[from + i]! += samples[i]! * level * Math.min(1, 1 - pan);
      right[from + i]! += samples[i]! * level * Math.min(1, 1 + pan);
    }
  };

  /** Una corda pizzicata: un soffio di rumore che gira e si addolcisce da solo. */
  const string = (note: number, seconds: number, soft: number): Float32Array => {
    const period = Math.max(2, Math.round(rate / pitch(note) - 0.5));
    const out = new Float32Array(Math.round(seconds * rate));
    let previous = 0;
    for (let i = 0; i < period; i++) {
      previous += (noise() - previous) * soft;
      out[i] = previous;
    }
    for (let i = period; i < out.length; i++)
      out[i] = 0.4985 * (out[i - period]! + (i > period ? out[i - period - 1]! : 0));
    // Un attacco di pochi millisecondi: il pizzico si sente, lo schiocco no.
    const start = Math.round(0.003 * rate);
    for (let i = 0; i < start; i++) out[i]! *= i / start;
    const end = Math.round(0.08 * rate);
    for (let i = 0; i < end; i++) out[out.length - 1 - i]! *= i / end;
    return out;
  };

  CHORDS.forEach((chord, bar) => {
    PICKING.forEach((which, step) => {
      // Un poco in ritardo sui mezzi battiti: dondola, non marcia.
      const beat = bar * 4 + step / 2 + (step % 2 ? 0.06 : 0);
      place(beat, string(chord[which]!, 1.4, 0.5), which === 0 ? 0.42 : 0.3, -0.45);
    });
    place(bar * 4, string(chord[0]! - 12, 1.5, 0.22), 0.5, 0);
    place(bar * 4 + 2, string(chord[0]! - 5, 1.2, 0.22), 0.4, 0);
  });
  for (const [beat, note, beats] of TUNE) place(beat, string(note, beats * BEAT + 0.5, 0.8), 0.34, 0.4);
  // La fine: l'accordo di Re, una corda dopo l'altra.
  [38, 50, 57, 62, 66, 74].forEach((note, i) => place(32 + i * 0.09, string(note, 2, 0.6), 0.3, i / 6 - 0.4));

  // Un granello di ritmo sul secondo e sul quarto battito, a destra.
  const shake = new Float32Array(Math.round(0.09 * rate));
  let last = 0;
  for (let i = 0; i < shake.length; i++) {
    const value = noise();
    shake[i] = (value - last) * Math.exp((-i / rate) * 45);
    last = value;
  }
  for (let beat = 1; beat < 32; beat += 2) place(beat, shake, 0.07, 0.6);

  let peak = 0;
  for (const side of [left, right]) for (const value of side) peak = Math.max(peak, Math.abs(value));
  const scale = 0.6 / peak;
  for (const side of [left, right]) for (let i = 0; i < length; i++) side[i]! *= scale;
  return [left, right];
}
