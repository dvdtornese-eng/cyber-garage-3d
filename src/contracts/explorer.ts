import type { Id, TextKey, Vec3 } from './common';

/** Oggetto che si guarda da vicino, si gira e si smonta. */
export interface ExplorableObject {
  id: Id;
  version: number;
  nameKey: TextKey;
  introKey: TextKey;
  /** 'asset': un GLB con un nodo per parte. 'code': src/explorer/builders/<builder>.ts, stessi nomi di nodo. */
  model: { kind: 'asset'; assetId: Id } | { kind: 'code'; builder: Id };
  parts: readonly ObjectPart[];
  /** Percorsi da evidenziare: segnali, energia, movimento. */
  flows?: readonly ObjectFlow[];
}

export interface ObjectPart {
  id: Id;
  /** Nome del nodo nel modello. */
  node: string;
  /** Parte su cui è montata. */
  parentId?: Id;
  nameKey: TextKey;
  /** A che cosa serve. */
  functionKey: TextKey;
  /** Come lavora con le altre parti. */
  relationKey?: TextKey;
  curiosityKey?: TextKey;
  /** Spostamento in metri dalla posizione montata a quella esplosa, nello spazio dell'oggetto. */
  explode: Vec3;
  relatedPartIds?: readonly Id[];
}

export interface ObjectFlow {
  id: Id;
  nameKey: TextKey;
  kind: 'signal' | 'energy' | 'motion';
  /** Parti attraversate, in ordine. */
  partIds: readonly Id[];
}
