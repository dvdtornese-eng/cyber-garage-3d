import type { Id } from './common';

export const AUDIO_CHANNELS = ['music', 'effects', 'ambience'] as const;
export type AudioChannel = (typeof AUDIO_CHANNELS)[number];

/** Suono o brano. Il file sta in src/assets/audio/ e si importa con '?url'. */
export interface SoundDefinition {
  id: Id;
  channel: AudioChannel;
  url: string;
  loop?: boolean;
  /** 0..1, per pareggiare i suoni fra loro. */
  gain?: number;
  credit: AssetCredit;
}

/** Provenienza e licenza, obbligatorie per ogni file non scritto in codice. */
export interface AssetCredit {
  /** Autore da citare, oppure 'original' se creato per il gioco. */
  author: string;
  license: 'original' | 'CC0-1.0' | 'CC-BY-4.0' | 'MIT' | 'OFL-1.1';
  /** Pagina di origine. Obbligatoria se non è originale. */
  source?: string;
}

/** Effetti che i moduli possono chiedere: il modulo audio decide quale suono usare. */
export const SOUND_CUES = [
  'ui-open',
  'ui-close',
  'ui-select',
  'prompt-near',
  'footstep',
  'part-pick',
  'part-place',
  'explode',
  'reassemble',
  'success',
  'try-again',
  'led-on',
  'dialogue-line',
  'door',
] as const;
export type SoundCue = (typeof SOUND_CUES)[number];
