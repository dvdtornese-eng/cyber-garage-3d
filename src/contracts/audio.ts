import type { Id, Vec3 } from './common';

export const AUDIO_CHANNELS = ['music', 'effects', 'ambience', 'voices'] as const;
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

/** Un suono di `src/content/sounds`, oppure campioni creati dal gioco: mono, al volume di una voce normale. */
export type WorldSource = { soundId: Id } | { samples: Float32Array<ArrayBuffer>; rate: number };

/**
 * Un suono che nasce in un punto del mondo: una voce, una porta, un router. Il modulo audio lo mette a destra o a
 * sinistra, lo abbassa con la distanza e lo smorza dietro un muro (`AreaDefinition.colliders` con `wall`).
 */
export type WorldSound = WorldSource & {
  /** Un punto fermo, oppure dove si trova adesso ciò che suona. Null: resta dov'era. */
  at: Vec3 | (() => Vec3 | null);
  /** Metri oltre i quali non si sente più. Assente: quanto una voce normale. */
  reach?: number;
  /** Sta suonando davvero: da qui si seguono le labbra e si può smettere. */
  started?(playback: Playback): void;
  /** Una volta sola e sempre. `heard` falso: muto, file assente o troppo lontano, quindi basta il testo. */
  ended?(heard: boolean): void;
};

export interface Playback {
  /** Secondi dall'inizio del suono. */
  readonly time: number;
  readonly duration: number;
  stop(): void;
}
