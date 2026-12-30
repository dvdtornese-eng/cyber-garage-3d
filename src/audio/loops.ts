// Scritto da scripts/audio/musica.py: si modifica lì.
/** Punto di inizio, durata del giro dentro ogni MP3 e durata di una battuta, in secondi. */
export const LOOPS: Readonly<Record<string, { start: number; length: number; bar?: number }>> = {
  'music-campus': { start: 0.5, length: 74.667, bar: 2.666679 },
  'music-garage': { start: 0.5, length: 65.829, bar: 2.742875 },
  'music-activity': { start: 0.5, length: 73.091, bar: 2.284094 },
};
