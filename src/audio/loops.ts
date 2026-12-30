// Scritto da scripts/audio/generate.mjs: si modifica lì.
/** Punto di inizio, durata del giro dentro ogni MP3 e durata di una battuta, in secondi. */
export const LOOPS: Readonly<Record<string, { start: number; length: number; bar?: number }>> = {
  'music-campus': { start: 0.5, length: 45.71, bar: 2.857143 },
  'music-garage': { start: 0.5, length: 41.74, bar: 2.608696 },
  'music-activity': { start: 0.5, length: 42.35, bar: 3.529412 },
};
