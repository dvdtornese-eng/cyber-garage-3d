import type { Id, Pose, TextKey, Vec3 } from './common';
import type { Condition } from './conditions';
import type { Gate, PlacedRoom } from './room';

export interface AreaDefinition {
  id: Id;
  nameKey: TextKey;
  /** Rettangolo percorribile sul piano XZ. */
  bounds: { min: readonly [x: number, z: number]; max: readonly [x: number, z: number] };
  /** Punti di arrivo. 'default' è obbligatorio. */
  spawns: { readonly default: Pose; readonly [id: Id]: Pose };
  colliders: readonly Collider[];
  interactables: readonly InteractableDefinition[];
  /** Personaggi presenti nell'area. */
  npcIds: readonly Id[];
  /** Brano di sottofondo. */
  musicId?: Id;
  /** Stanze collocate. Le aggiunge il motore dai file di `src/content/rooms`: qui non si scrivono. */
  rooms?: readonly PlacedRoom[];
  /** Varchi delle stanze da sbloccare. Come sopra. */
  gates?: readonly Gate[];
}

/** Ostacoli semplici sul piano XZ: niente motore fisico. */
export type Collider = {
  /** Muro di una stanza: lo aggiunge il motore. */
  wall?: true;
} & (
  | { kind: 'circle'; center: readonly [x: number, z: number]; radius: number }
  | {
      kind: 'box';
      center: readonly [x: number, z: number];
      size: readonly [x: number, z: number];
      /** Rotazione attorno a Y in radianti. */
      rotation?: number;
    }
);

/** Oggetto o postazione con cui si può interagire. */
export interface InteractableDefinition {
  id: Id;
  labelKey: TextKey;
  position: Vec3;
  /** Distanza in metri entro cui appare l'etichetta. */
  radius: number;
  /** Altezza dell'etichetta sopra `position`, in metri. */
  labelHeight?: number;
  /** Nome del nodo da evidenziare nella scena dell'area. */
  highlightNode?: string;
  /** 'soon': visibile ma spenta, con la scritta «Presto». */
  availability: 'ready' | 'soon';
  /** Più azioni = il giocatore sceglie (per esempio esplora oppure costruisci). Vuoto solo se 'soon'. */
  actions: readonly InteractionAction[];
  requires?: readonly Condition[];
  /** Nascosta: non compare sulla mappa, si scopre solo avvicinandosi. */
  secret?: true;
}

export type InteractionAction = { labelKey: TextKey } & InteractionTarget;

export type InteractionTarget =
  | { kind: 'explore'; objectId: Id }
  /** `restart`: da capo, per «Rifai». Ciò che è completato resta completato. */
  | { kind: 'activity'; activityId: Id; restart?: true }
  /** `level` da 0; assente: il primo non ancora vinto. */
  | { kind: 'play'; minigameId: Id; level?: number }
  | { kind: 'discover'; discoveryId: Id }
  | { kind: 'talk'; npcId: Id }
  | { kind: 'travel'; areaId: Id; spawnId: Id };
