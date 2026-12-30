import type { Id, TextKey } from './common';
import type { Condition } from './conditions';
import type { Collider, InteractableDefinition } from './world';

/** Lato di una stanza visto dall'alto: nord è -Z, est è +X. */
export type RoomSide = 'north' | 'south' | 'east' | 'west';

/**
 * Stanza di un'area. Aggiungerne una vuol dire aggiungere due cose:
 * - i dati, `src/content/rooms/<id area>-<id>.ts`, `export default` di una RoomDefinition;
 * - la scena, `src/world/<id area>/rooms/<id>/index.ts`, `export default` di una funzione che la arreda.
 * Muri, varchi, soffitto, ostacoli dei muri, mappa e percorsi nascono dai dati.
 *
 * Le misure sono in metri, le posizioni partono dal centro del pavimento della stanza.
 */
export interface RoomDefinition {
  id: Id;
  areaId: Id;
  nameKey: TextKey;
  /** Centro del pavimento nella pianta dell'area. Fra due stanze vicine: WALL_THICKNESS. */
  center: readonly [x: number, z: number];
  /** Interno: larghezza (X) e profondità (Z). */
  size: readonly [width: number, depth: number];
  /** Varchi. Ciascuno si scrive una volta sola: l'altra stanza lo riceve da qui. */
  doors: readonly DoorDefinition[];
  /** Solo gli arredi: i muri si aggiungono da soli. */
  colliders: readonly Collider[];
  /** Postazioni. Gli `id` sono unici in tutta l'area. */
  interactables: readonly InteractableDefinition[];
  npcIds: readonly Id[];
  /** Assente: aperta da subito. Altrimenti i suoi varchi restano chiusi finché le condizioni non valgono. */
  requires?: readonly Condition[];
}

export interface DoorDefinition {
  /** Stanza dall'altra parte. */
  to: Id;
  side: RoomSide;
  /** Centro del varco lungo il muro, dal centro della stanza. */
  at: number;
  /** Almeno MIN_DOOR: i personaggi devono passarci. */
  width: number;
}

export const WALL_THICKNESS = 0.4;
export const MIN_DOOR = 1.2;
/** Altezza dei varchi: la camera dietro le spalle ci passa sotto. */
export const DOOR_HEIGHT = 2.9;
/**
 * Vista dall'alto: tutto ciò che supera questa quota sparisce (soffitto, lampade, parte alta dei muri).
 * Ciò che serve riconoscere dall'alto deve stare sotto.
 */
export const CUT_HEIGHT = 2.3;

/** Stanza già collocata nell'area: qui tutto è nelle coordinate dell'area. */
export interface PlacedRoom {
  id: Id;
  nameKey: TextKey;
  min: readonly [x: number, z: number];
  max: readonly [x: number, z: number];
  /** Varchi di ogni lato, anche quelli dichiarati dalle altre stanze. `at` è una coordinata dell'area. */
  openings: readonly { side: RoomSide; at: number; width: number; to: Id }[];
  requires?: readonly Condition[];
}

/** Varco che può essere chiuso: `collider` vale finché `requires` non è soddisfatto. */
export interface Gate {
  id: Id;
  roomId: Id;
  collider: Collider;
  requires: readonly Condition[];
}

/** La stanza che contiene il punto; null nei varchi e fuori. */
export function roomAt(rooms: readonly PlacedRoom[] | undefined, x: number, z: number): PlacedRoom | null {
  for (const room of rooms ?? [])
    if (x >= room.min[0] && x <= room.max[0] && z >= room.min[1] && z <= room.max[1]) return room;
  return null;
}
