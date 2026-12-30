// La scheda elettronica generica: un nodo per parte, misure in metri, fronte verso +Z.
// Disposizione, sigle e piste stanno in board/layout.ts. Forme originali: nessun prodotto reale.

import * as THREE from 'three';
import { createKit, type Detail } from '../kit';
import { base } from '../board/base';
import { type PartId, PARTS, S, TOP } from '../board/layout';
import { NAMED } from '../board/parts';
import { createAtlas, paintBoard } from '../board/surface';
import type { Shop } from '../board/workshop';

export default function electronicsBoard(detail: Detail = 'high'): THREE.Object3D {
  const root = new THREE.Group();
  root.name = 'electronics-board';
  const high = detail === 'high';
  const shop: Shop = { kit: createKit(S, detail), high, atlas: createAtlas(), labels: [] };
  for (const id of Object.keys(PARTS) as PartId[]) {
    const { at, explode } = PARTS[id];
    const part = id === 'base' ? base(shop, paintBoard(high)) : NAMED[id](shop);
    part.position.set(at[0] * S, id === 'base' ? 0 : TOP * S, at[1] * S);
    // Valori da copiare nella definizione dell'oggetto (`explode`, in metri).
    part.userData.explode = explode.map((value) => Math.round(value * S * 1000) / 1000);
    root.add(part);
  }
  return root;
}
