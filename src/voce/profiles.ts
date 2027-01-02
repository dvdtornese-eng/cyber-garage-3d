// Le voci di Cyber Garage: una per persona, sempre la stessa, prese dal motore Babble (src/voce/babble).
// Nessuna lingua: solo suoni inventati. Dati puri, si provano senza browser.

export type Style = 'sim' | 'droid' | 'bark';

export interface VoiceChoice {
  readonly style: Style;
  readonly voice: string;
}

/** Quanto lontano si sente una voce, in metri. Oltre, la battuta non parte nemmeno. */
export const HEARING_RANGE = 16;

/** Una voce per persona di base. Le varianti (amal-studio, miro-rete, tullio-droni) prendono quella della base. */
export const VOICES: Readonly<Record<string, VoiceChoice>> = {
  byte: { style: 'droid', voice: 'beebo' },
  pixel: { style: 'droid', voice: 'mini' },
  nives: { style: 'sim', voice: 'whisper' },
  tullio: { style: 'bark', voice: 'elder' },
  amal: { style: 'sim', voice: 'lottie' },
  miro: { style: 'sim', voice: 'bubs' },
  ada: { style: 'sim', voice: 'hank' },
  rocco: { style: 'bark', voice: 'brute' },
};

const FALLBACK: VoiceChoice = { style: 'sim', voice: 'kiki' };

/** La voce di chi parla: la sua, o quella della persona di base, o la riserva. */
export function voiceFor(npcId: string): VoiceChoice {
  if (Object.hasOwn(VOICES, npcId)) return VOICES[npcId]!;
  const base = npcId.split('-')[0]!;
  return Object.hasOwn(VOICES, base) ? VOICES[base]! : FALLBACK;
}
