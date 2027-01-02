import type { Id, Vec3 } from './common';

/**
 * Ciò che il corpo del giocatore sa fare su richiesta. `inspect`, `type` e `talk` durano finché non arriva
 * `player:rest`; gli altri si fanno una volta e tornano da soli alla posa di prima.
 */
export const PLAYER_ACTS = ['reach', 'inspect', 'type', 'talk', 'wave', 'cheer', 'surprised'] as const;
export type PlayerAct = (typeof PLAYER_ACTS)[number];

export interface PlayerActRequest {
  act: PlayerAct;
  /** Il punto del mondo da toccare o da guardare: lì vanno la mano e gli occhi. */
  at?: Vec3;
  /**
   * La mano è arrivata: adesso la porta si apre, il pezzo si stacca. Si chiama una volta sola e sempre,
   * anche se il gesto si interrompe o il movimento è ridotto: chi chiede non resta mai in attesa.
   */
  contact?(): void;
}

/** Le forme del viso per parlare, con i nomi che hanno nei modelli. Tutte a zero: bocca chiusa. */
export const MOUTH_SHAPES = ['mouth-open', 'bocca-tonda', 'bocca-stretta', 'bocca-m'] as const;
export type MouthShape = (typeof MOUTH_SHAPES)[number];

export interface MouthPose {
  npcId: Id;
  /** 0..1. Una forma che il modello non ha si salta. */
  mouth: Readonly<Record<MouthShape, number>>;
}

/** Di che cosa è fatto il pavimento: decide il suono del passo. */
export const FLOORS = ['concrete', 'wood', 'metal', 'rubber', 'carpet', 'stone', 'grass', 'water'] as const;
export type Floor = (typeof FLOORS)[number];

/** Un piede che tocca terra, nel fotogramma in cui la tocca. */
export interface Footfall {
  who: 'player' | { npcId: Id };
  at: Vec3;
  floor: Floor;
  /** `land`: l'arrivo di un salto. */
  gait: 'walk' | 'run' | 'crouch' | 'land';
}
