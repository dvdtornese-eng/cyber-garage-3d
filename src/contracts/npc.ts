import type { Id, Pose, TextKey, Vec3 } from './common';
import type { Condition } from './conditions';

export interface NpcDefinition {
  id: Id;
  nameKey: TextKey;
  /** Mestiere o passione, mostrato sotto il nome. */
  roleKey?: TextKey;
  modelId: Id;
  /** Colori dei materiali del modello, vedi AVATAR_MATERIALS. */
  colors?: Readonly<Record<string, string>>;
  start: Pose;
  /** Ripetuta all'infinito. Vuota: resta fermo. */
  routine: readonly RoutineStep[];
  dialogueId?: Id;
}

export type RoutineStep =
  | { kind: 'walk'; to: Vec3 }
  | { kind: 'stay'; seconds: number; animation: CharacterAnimation; heading?: number };

/** Nomi delle animazioni nei GLB dei personaggi. 'idle' e 'walk' sono obbligatorie. */
export const CHARACTER_ANIMATIONS = ['idle', 'walk', 'talk', 'wave', 'work', 'sit'] as const;
export type CharacterAnimation = (typeof CHARACTER_ANIMATIONS)[number];

export interface DialogueDefinition {
  id: Id;
  /** Si parte dalla prima voce con le condizioni soddisfatte: l'ultima deve essere senza condizioni. */
  entries: readonly { nodeId: Id; when?: readonly Condition[] }[];
  nodes: readonly DialogueNode[];
}

export interface DialogueNode {
  id: Id;
  /** Chi parla: un personaggio oppure il giocatore. */
  speaker: Id | 'player';
  textKey: TextKey;
  animation?: CharacterAnimation;
  /** Effetti applicati quando la battuta appare. */
  effects?: readonly DialogueEffect[];
  /** Risposte possibili. Assente: si va a `next`, oppure il dialogo finisce. */
  choices?: readonly DialogueChoice[];
  next?: Id;
}

export interface DialogueChoice {
  textKey: TextKey;
  /** null chiude il dialogo. */
  next: Id | null;
  when?: readonly Condition[];
}

export type DialogueEffect =
  | { kind: 'set-flag'; flag: Id; value: boolean }
  /** Il favore entra nel Libretto: si mette sulla battuta che segue il sì. */
  | { kind: 'offer'; favourId: Id }
  | { kind: 'discover'; discoveryId: Id }
  /** Si apre a dialogo finito. */
  | { kind: 'play'; minigameId: Id }
  | { kind: 'activity'; activityId: Id };
