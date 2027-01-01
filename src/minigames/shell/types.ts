// Il contratto dei giochi sta in src/contracts/minigame.ts. Qui solo ciò che il guscio presta in più a chi
// suona o ha una scena 3D. Un gioco è `src/minigames/<id>/index.ts` (`export default` della sua funzione)
// con i dati in `src/content/minigames/<id>.ts`: il guscio trova entrambi da solo.

import type { Texture } from 'three';
import type { EnvironmentName, MinigameContext, MinigameInstance, QualityProfile } from '../../contracts';

export interface ShellContext extends MinigameContext {
  /** Una nota breve sintetizzata, col volume degli effetti. */
  tone(hz: number, seconds: number): void;
  /** Fruscio continuo, 0..1 (0 = spento). Si spegne da solo a fine livello. */
  noise(amount: number): void;
  /** Per le scene 3D: la tela del gioco (per i raggi del mouse), la qualità e i riflessi. */
  canvas: HTMLCanvasElement;
  quality: QualityProfile;
  environment(name: EnvironmentName): Texture;
}

/** `after`: animazioni che continuano sotto l'esito, a partita finita. */
export type ShellFactory = (context: ShellContext) => MinigameInstance & { after?(delta: number): void };
