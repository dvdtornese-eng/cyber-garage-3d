// Scritto da scripts/audio/generate.mjs: si modifica lì.
/** Punto di inizio e durata del giro dentro ogni MP3, in secondi. */
export const LOOPS: Readonly<Record<string, { start: number; length: number }>> = {
  'music-campus': { start: 0.5, length: 45.71 },
  'music-garage': { start: 0.5, length: 41.74 },
  'music-activity': { start: 0.5, length: 42.35 },
};
