// Scritto da scripts/audio/ambience.mjs: si modifica lì.
/** Punto di inizio e durata del giro dentro ogni MP3, in secondi. */
export const AMBIENCE_LOOPS: Readonly<Record<string, { start: number; length: number }>> = {
  'ambience-birds': { start: 0.5, length: 14 },
  'ambience-water': { start: 0.5, length: 7.934 },
  'ambience-room': { start: 0.5, length: 12 },
  'ambience-radio': { start: 0.5, length: 17.143 },
};
