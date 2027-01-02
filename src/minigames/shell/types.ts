// Il contratto dei giochi sta in src/contracts/minigame.ts. Qui solo ciò che il guscio presta in più a chi
// suona o ha una scena 3D. Un gioco è `src/minigames/<id>/index.ts` (`export default` della sua funzione)
// con i dati in `src/content/minigames/<id>.ts`: il guscio trova entrambi da solo.

import type { Texture, Vector3 } from 'three';
import type {
  EnvironmentName,
  MinigameContext,
  MinigameInstance,
  QualityProfile,
  Vec3,
} from '../../contracts';
import type { Gesture } from '../../content/howto';
import type { Spot } from '../../explorer/briefing';

export interface ShellContext extends MinigameContext {
  /** Una nota breve sintetizzata, col volume degli effetti. */
  tone(hz: number, seconds: number): void;
  /** Fruscio continuo, 0..1 (0 = spento). Si spegne da solo a fine livello. */
  noise(amount: number): void;
  /** Il volume scelto per la musica, 0..1: serve a chi suona un brano suo. */
  musicVolume(): number;
  /** L'esito comune `feedback:<kind>`: suono, scintille e camera li mette chi ascolta. */
  feedback(kind: 'touch' | 'success' | 'error', strength: number, at?: Vec3): void;
  /** Per le scene 3D: la tela del gioco (per i raggi del mouse), la qualità e i riflessi. */
  canvas: HTMLCanvasElement;
  /** Il riquadro libero sulla tela (niente barre né scritte del guscio), in pixel dall'angolo della tela. */
  free(): Readonly<{ left: number; top: number; right: number; bottom: number }>;
  quality: QualityProfile;
  environment(name: EnvironmentName): Texture;
}

/**
 * `after`: animazioni che continuano sotto l'esito, a partita finita. `spot`: durante la prova guidata, il
 * punto esatto da toccare per il gesto che si aspetta: un elemento, un punto della scena 3D del gioco, o un punto del
 * riquadro in pixel.
 */
export type ShellFactory = (context: ShellContext) => MinigameInstance & {
  after?(delta: number): void;
  spot?(gesture: Gesture): Spot | Vector3;
};
