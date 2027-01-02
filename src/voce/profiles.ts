// La voce di ogni personaggio: dati e funzioni pure, si provano senza browser.

export interface VoiceProfile {
  /** Tono: fra 0,85 e 1,25. */
  pitch: number;
  /** Velocità: fra 0,9 e 1,1. */
  rate: number;
}

export const NEUTRAL: VoiceProfile = { pitch: 1, rate: 1 };

/**
 * La voce che ogni persona preferisce, fra quelle italiane del computer (nomi come li dà il sistema).
 * Si sceglie la prima che c'è; se nessuna, resta la voce di base con il tono di `PROFILES`.
 */
export const VOICE_CHOICES: Readonly<Record<string, readonly string[]>> = {
  // Campus
  pixel: ['Federica'],
  nives: ['Grandma'],
  tullio: ['Grandpa'],
  miro: ['Reed'],
  amal: ['Sandy'],
  // Garage
  byte: ['Eddy'],
  ada: ['Shelley'],
  rocco: ['Rocko'],
  'amal-studio': ['Sandy'],
  'miro-rete': ['Reed'],
  lina: ['Flo'],
  teo: ['Luca'],
  'tullio-droni': ['Grandpa'],
};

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

type VoiceLike = { name: string; lang: string; localService: boolean; default?: boolean };

/** Solo voci italiane che stanno sul computer: mai quelle che chiedono la rete. */
export function italianVoices<V extends VoiceLike>(voices: readonly V[]): V[] {
  const local = voices.filter((voice) => voice.localService === true && /^it/i.test(voice.lang));
  const italy = local.filter((voice) => /^it[-_]it$/i.test(voice.lang));
  return italy.length > 0 ? italy : local;
}

/** La voce di base: quella predefinita del computer, o la prima. */
export function pickItalianVoice<V extends VoiceLike>(voices: readonly V[]): V | null {
  const pool = italianVoices(voices);
  return pool.find((voice) => voice.default) ?? pool[0] ?? null;
}

/** Il nome di una voce senza la variante: «Eddy (Italiano)» dà «Eddy». */
const shortName = (name: string): string => name.split(/[\s(]/)[0]!.toLowerCase();

/**
 * La voce e il tono di una persona. Con la sua voce preferita il tono è quello naturale;
 * senza, si ripiega sulla voce di base con il tono di `PROFILES`.
 */
export function chooseVoice<V extends VoiceLike>(
  npcId: string,
  pool: readonly V[],
): { voice: V; tone: VoiceProfile } | null {
  for (const name of VOICE_CHOICES[npcId] ?? []) {
    const own = pool.find((voice) => shortName(voice.name) === name.toLowerCase());
    if (own) return { voice: own, tone: NEUTRAL };
  }
  const base = pool.find((voice) => voice.default) ?? pool[0];
  return base ? { voice: base, tone: profileFor(npcId) } : null;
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
