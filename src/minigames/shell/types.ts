// Il contratto fra il guscio comune e i giochi (schede in progetto, «il pezzo che ogni gioco consegna»).
// Un gioco è una cartella `src/minigames/<id>/` con `logic.ts` (regole pure), `index.ts` (export default di un
// `Minigame`) e i testi in `src/content/texts/it/minigame-<id>.ts`. Il guscio lo trova da solo.

import type { PerspectiveCamera, Scene } from 'three';
import type { EnvironmentName, Id, ModelScope, QualityProfile, SoundCue, TextKey } from '../../contracts';
import type { Texture } from 'three';

export interface MinigameContext {
  /** 0..5 */
  level: number;
  /** «Senza fretta». */
  calm: boolean;
  reducedMotion: boolean;
  /** Stesso seme, stessa partita. */
  seed: number;
  /** Vuota, grande quanto il riquadro: ci si disegna se non c'è una scena, e lì si ascoltano mouse e tasti. */
  host: HTMLElement;
  models: ModelScope;
  t(key: TextKey, values?: Record<string, string | number>): string;
  sound(cue: SoundCue): void;
  /** Riga in basso, letta anche dai lettori di schermo. */
  hint(text: string): void;
  /** Chiude il livello: conta solo la prima volta. `score` 0 = niente record; `line` già tradotta. */
  finish(result: { won: boolean; score: number; line: string }): void;

  /** Una nota breve sintetizzata, col volume degli effetti. */
  tone(hz: number, seconds: number): void;
  /** Fruscio continuo, 0..1 (0 = spento). Si spegne da solo a fine livello. */
  noise(amount: number): void;
  /** Per le scene 3D: la tela del gioco (per i raggi del mouse), la qualità e i riflessi. */
  canvas: HTMLCanvasElement;
  quality: QualityProfile;
  environment(name: EnvironmentName): Texture;
}

export interface MinigameInstance {
  /** Scena propria, disegnata dal gioco al posto del mondo. Il gioco la libera in `dispose`. */
  view?: { scene: Scene; camera: PerspectiveCamera; contact?: number };
  /** Niente oggetti nuovi qui dentro. */
  update(delta: number): void;
  dispose(): void;
}

export type MinigameFactory = (context: MinigameContext) => MinigameInstance;

export interface Minigame {
  titleKey: TextKey;
  ruleKey: TextKey;
  /** Dove si trova, per il Libretto. */
  placeKey: TextKey;
  /** Testo del record, con `{score}`. */
  recordKey: TextKey;
  /** Quale punteggio è il migliore. */
  better: 'high' | 'low';
  create: MinigameFactory;
}

export type MinigameId = Id;
