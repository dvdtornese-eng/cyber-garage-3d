import type { HelpMode } from './activity';
import { DEFAULT_AVATAR, type AvatarAppearance } from './avatar';
import type { AudioChannel } from './audio';
import type { Id, Json, Vec3 } from './common';

export const SAVE_VERSION = 2;

/** Tutto resta nel browser. Nessun dato personale. */
export interface SaveState {
  version: typeof SAVE_VERSION;
  /** Millisecondi, orologio del dispositivo. */
  savedAt: number;
  avatar: AvatarAppearance;
  settings: Settings;
  activities: Record<Id, ActivityProgress>;
  exploredObjects: Id[];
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
    volumes: { music: 0.5, effects: 0.8, ambience: 0.5 },
  },
  activities: {},
  exploredObjects: [],
  visited: [],
  location: null,
  world: { flags: {}, npcs: {} },
});
