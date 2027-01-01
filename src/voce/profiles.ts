// La voce di ogni personaggio: dati e funzioni pure, si provano senza browser.

export interface VoiceProfile {
  /** Tono: fra 0,85 e 1,25. */
  pitch: number;
  /** Velocità: fra 0,9 e 1,1. */
  rate: number;
}

export const NEUTRAL: VoiceProfile = { pitch: 1, rate: 1 };

export const PROFILES: Readonly<Record<string, VoiceProfile>> = {
  // Campus
  pixel: { pitch: 1.25, rate: 1.08 },
  nives: { pitch: 1.1, rate: 0.93 },
  tullio: { pitch: 0.9, rate: 0.96 },
  miro: { pitch: 0.95, rate: 1.04 },
  amal: { pitch: 1.15, rate: 1 },
  // Garage
  byte: { pitch: 1.22, rate: 1.1 },
  ada: { pitch: 1.12, rate: 0.98 },
  rocco: { pitch: 0.85, rate: 0.94 },
  'amal-studio': { pitch: 1.15, rate: 1 },
  'miro-rete': { pitch: 0.95, rate: 1.04 },
  lina: { pitch: 1.2, rate: 1.03 },
  teo: { pitch: 1.02, rate: 1.07 },
  'tullio-droni': { pitch: 0.9, rate: 0.96 },
};

export const profileFor = (npcId: string): VoiceProfile =>
  Object.hasOwn(PROFILES, npcId) ? PROFILES[npcId]! : NEUTRAL;

/** Solo voci italiane che stanno sul computer: mai quelle che chiedono la rete. */
export function pickItalianVoice<V extends { lang: string; localService: boolean; default?: boolean }>(
  voices: readonly V[],
): V | null {
  const local = voices.filter((voice) => voice.localService === true && /^it/i.test(voice.lang));
  const italy = local.filter((voice) => /^it[-_]it$/i.test(voice.lang));
  const pool = italy.length > 0 ? italy : local;
  return pool.find((voice) => voice.default) ?? pool[0] ?? null;
}

/** Copia di BUBBLE_RANGE (src/ui/place.ts): oltre, chi parla non si sente. */
export const HEARING_RANGE = 8.5;
const FULL_VOLUME_RANGE = 2;

/** Da 1 (entro 2 m) a 0,5 (a 8,5 m); 0 oltre. */
export function audibleVolume(distance: number): number {
  if (!(distance <= HEARING_RANGE)) return 0;
  const far = Math.max(0, distance - FULL_VOLUME_RANGE) / (HEARING_RANGE - FULL_VOLUME_RANGE);
  return 1 - far * 0.5;
}

/** Durata stimata di una battuta: circa 65 ms a carattere a velocità 1. */
export const speechSeconds = (text: string, rate = 1): number => (text.length * 0.065) / rate;
