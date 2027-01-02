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
  pixel: ['Alice'],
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
  teo: ['Reed'],
  'tullio-droni': ['Grandpa'],
};

export const PROFILES: Readonly<Record<string, VoiceProfile>> = {
  // Campus
  pixel: { pitch: 1.32, rate: 1.1 },
  nives: { pitch: 1.1, rate: 0.88 },
  tullio: { pitch: 0.8, rate: 0.95 },
  miro: { pitch: 0.9, rate: 1.18 },
  amal: { pitch: 1.2, rate: 0.98 },
  // Garage
  byte: { pitch: 1.28, rate: 1.16 },
  ada: { pitch: 1, rate: 1 },
  rocco: { pitch: 1.12, rate: 0.9 },
  'amal-studio': { pitch: 1.2, rate: 0.98 },
  'miro-rete': { pitch: 0.9, rate: 1.18 },
  lina: { pitch: 0.98, rate: 1.08 },
  teo: { pitch: 1.18, rate: 0.92 },
  'tullio-droni': { pitch: 0.8, rate: 0.95 },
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
 * La voce di una persona: la sua preferita se il computer ce l'ha, altrimenti quella di base.
 * Il tono è sempre quello della persona: così chi condivide la voce (Safari ha solo Alice) si distingue.
 */
export function chooseVoice<V extends VoiceLike>(
  npcId: string,
  pool: readonly V[],
): { voice: V; tone: VoiceProfile } | null {
  const tone = profileFor(npcId);
  for (const name of VOICE_CHOICES[npcId] ?? []) {
    const own = pool.find((voice) => shortName(voice.name) === name.toLowerCase());
    if (own) return { voice: own, tone };
  }
  const base = pool.find((voice) => voice.default) ?? pool[0];
  return base ? { voice: base, tone } : null;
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
