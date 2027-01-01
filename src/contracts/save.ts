import type { HelpMode } from './activity';
import { DEFAULT_AVATAR, type AvatarAppearance } from './avatar';
import type { AudioChannel } from './audio';
import type { Id, Json, Vec3 } from './common';
import type { MinigameProgress } from './minigame';

export const SAVE_VERSION = 3;

/** Tutto resta nel browser. Nessun dato personale. */
export interface SaveState {
  version: typeof SAVE_VERSION;
  /** Millisecondi, orologio del dispositivo. */
  savedAt: number;
  avatar: AvatarAppearance;
  settings: Settings;
  activities: Record<Id, ActivityProgress>;
  exploredObjects: Id[];
  /** Quando si è trovata ogni scoperta, in millisecondi. */
  discoveries: Record<Id, number>;
  minigames: Record<Id, MinigameProgress>;
  /** Favori accettati, anche già fatti. */
  favours: Id[];
  /** Corso scelto nel Libretto: vedi `followedCourse`. */
  course: Id | null;
  /** Aree e stanze già visitate: '<area>' oppure '<area>/<stanza>'. */
  visited: string[];
  /** Ultima posizione sicura; null finché non si entra nel campus. */
  location: { areaId: Id; position: Vec3; heading: number } | null;
  world: { flags: Record<Id, boolean>; npcs: Record<Id, Json> };
}

export interface ActivityProgress {
  activityVersion: number;
  simulationVersion: number;
  completed: boolean;
  /** Volte che si è arrivati in fondo. */
  times: number;
  /** Prima e ultima volta, in millisecondi; null se è finita prima che il gioco lo ricordasse. */
  firstAt: number | null;
  lastAt: number | null;
  completedModules: Id[];
  /** Come è stato completato ogni passo, chiave '<modulo>/<passo>'. Solo locale, mai un giudizio. */
  completionMode: Record<string, HelpMode>;
  /** Passo da cui riprendere; null se l'attività è finita. */
  current: { moduleId: Id; stepId: Id } | null;
  /** Stato della simulazione all'inizio del passo corrente: da qui si riprende sempre pulito. */
  checkpoint: Json;
}

export type QualitySetting = 'auto' | 'low' | 'medium' | 'high';

export interface Settings {
  quality: QualitySetting;
  /** 'system' segue la preferenza del computer. */
  reducedMotion: 'system' | 'on' | 'off';
  /** 1 = normale. */
  uiScale: number;
  highContrast: boolean;
  muted: boolean;
  /** «Senza fretta», la casella dei minigiochi. */
  calm: boolean;
  /** Le voci dei personaggi nei dialoghi. */
  voice: boolean;
  /** I segni sopra ciò con cui si può giocare. */
  signs: boolean;
  /** 0..1 per canale. */
  volumes: Record<AudioChannel, number>;
}

export const newSave = (): SaveState => ({
  version: SAVE_VERSION,
  savedAt: 0,
  avatar: structuredClone(DEFAULT_AVATAR),
  settings: {
    quality: 'auto',
    reducedMotion: 'system',
    uiScale: 1,
    highContrast: false,
    muted: false,
    calm: false,
    voice: true,
    signs: true,
    volumes: { music: 0.5, effects: 0.8, ambience: 0.5 },
  },
  activities: {},
  exploredObjects: [],
  discoveries: {},
  minigames: {},
  favours: [],
  course: null,
  visited: [],
  location: null,
  world: { flags: {}, npcs: {} },
});
