import type { Id, Json, TextKey } from './common';
import type { Condition } from './conditions';
import type { Subject } from './courses';
import type { SimAction } from './simulation';

/**
 * guided: insegna; case: una situazione da risolvere, un solo modulo; trial: chiude un corso;
 * favour: fatta apposta per un favore; cross: serve ciò che si sa di due materie.
 */
export type ActivityKind = 'guided' | 'case' | 'trial' | 'favour' | 'cross';

/** Attività: moduli in ordine, ogni modulo fatto di passi. */
export interface ActivityDefinition {
  id: Id;
  version: number;
  /** Assente: guidata. */
  kind?: ActivityKind;
  subject?: Subject;
  titleKey: TextKey;
  summaryKey: TextKey;
  level: 'intro' | 'basic' | 'intermediate';
  minutes?: number;
  simulationId: Id;
  /** Situazione di partenza: le sole voci dello stato iniziale della simulazione che cambiano. */
  setup?: { readonly [key: string]: Json };
  /**
   * Postazione dove si svolge. Basta questa riga perché il banco la proponga (`activitiesAt`) e il Libretto ci porti:
   * le stanze non si toccano.
   */
  stationId?: Id;
  /** Competenze che insegna o che usa. */
  skills?: readonly Id[];
  /** Le frasi del finale: «adesso sai che…». */
  learnedKeys?: readonly TextKey[];
  /** Oggetto mostrato al centro della scena, se c'è. */
  objectId?: Id;
  requires?: readonly Condition[];
  modules: readonly ActivityModule[];
  safetyKeys?: readonly TextKey[];
}

export interface ActivityModule {
  id: Id;
  titleKey: TextKey;
  objectiveKey: TextKey;
  steps: readonly ActivityStep[];
}

/**
 * Le tre modalità partono dallo stato all'inizio del passo e arrivano allo stesso obiettivo:
 * - 'self': il giocatore invia azioni finché l'obiettivo è raggiunto;
 * - 'demo': si riproduce `demo`, con pausa, ripetizione e rallentamento;
 * - 'assisted': si applicano subito le azioni di `demo`, poi si spiega cosa è stato fatto.
 * Tutte sbloccano il passo successivo, senza penalità.
 */
export interface ActivityStep {
  id: Id;
  instructionKey: TextKey;
  hintKeys: readonly TextKey[];
  /** Obiettivo della simulazione. */
  goalId: Id;
  /** Parametri dell'obiettivo, letti da `check` della simulazione. */
  goalParams?: Json;
  /** Tipi di azione offerti al giocatore in questo passo. */
  actionTypes: readonly string[];
  /** Soluzione verificata dai test: le sue azioni raggiungono `goalId`. */
  demo: readonly DemoBeat[];
  successKey: TextKey;
}

export type DemoBeat =
  | { kind: 'say'; textKey: TextKey }
  | { kind: 'focus'; partId: Id }
  | { kind: 'wait'; ms: number }
  | { kind: 'action'; action: SimAction };

export const HELP_MODES = ['self', 'demo', 'assisted'] as const;
export type HelpMode = (typeof HELP_MODES)[number];

/** Le azioni contenute in una dimostrazione, in ordine. */
export const demoActions = (demo: readonly DemoBeat[]): SimAction[] =>
  demo.flatMap((beat) => (beat.kind === 'action' ? [beat.action] : []));
