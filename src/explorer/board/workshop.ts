// Attrezzi comuni ai costruttori delle parti: posare forme ruotate, componenti a chip, scritte.

import * as THREE from 'three';
import type { Finish, Kit } from '../kit';
import { type Component, PACKAGES, PARTS } from './layout';
import { chamferBox, fillet, type Side } from './shapes';
import { type Atlas, type Label, printed } from './surface';

export const TIN = 0xd3d7db;
export const SOLDER = 0xc2c7cd;
export const GOLD = 0xf6d183;
export const STEEL = 0xd6dbe1;
export const EPOXY = 0x1b1d22;

export interface Shop {
  kit: Kit;
  high: boolean;
  atlas: Atlas | null;
  /** Scritte della parte in costruzione. */
  labels: Label[];
}

/** Posizione di un componente rispetto al nodo della sua parte. */
export function local(item: Component): [number, number] {
  const [x, z] = PARTS[item.part].at;
  return [item.at[0] - x, item.at[1] - z];
}

export type Place = (
  geometry: THREE.BufferGeometry,
  color: number,
  offset?: readonly [number, number, number],
  finish?: Finish,
) => void;

/** Si lavora nel riferimento del componente: la forma viene ruotata e portata al suo posto. */
export function placer(kit: Kit, x: number, y: number, z: number, turn = 0): Place {
  return (geometry, color, offset = [0, 0, 0], finish = 'matte') => {
    geometry.translate(...(offset as [number, number, number]));
    geometry.rotateY((-turn * Math.PI) / 2);
    kit.add(geometry, color, [x, y, z], finish);
  };
}

export function labelAt(
  shop: Shop,
  text: string,
  color: string,
  at: readonly [number, number, number],
  w: number,
  d: number,
  turn = 0,
): void {
  shop.labels.push({
    at,
    w,
    d,
    turn,
    key: `${text}|${color}|${(w / d).toFixed(2)}`,
    draw: printed(text, color),
  });
}

/** Resistenze e condensatori a montaggio superficiale: corpo, due testine stagnate, saldature. */
export function chip(place: Place, item: Component, color: number): void {
  const [w, h, d] = PACKAGES[item.pack].body;
  const cap = w * 0.22;
  place(chamferBox(w - cap * 2 + 0.004, h, d * 0.96, h * 0.12), color, [0, h / 2 + 0.006, 0]);
  for (const side of [-1, 1]) {
    place(chamferBox(cap, h * 1.06, d, h * 0.22), TIN, [(side * (w - cap)) / 2, h / 2 + 0.006, 0], 'metal');
    place(
      fillet(Math.min(0.045, w * 0.22), h * 0.75, d * 0.94, side < 0 ? 'w' : 'e'),
      SOLDER,
      [(side * w) / 2 - side * 0.004, 0, 0],
      'metal',
    );
  }
}

/** Saldatura in punta a un piedino che esce verso `side`. */
export function foot(place: Place, x: number, z: number, width: number, side: Side, size = 0.03): void {
  place(fillet(size, size * 0.8, width, side), SOLDER, [x, 0, z], 'metal');
}

/** Gruppo finito di una parte, con le sue scritte in una mesh a parte. */
export function assemble(shop: Shop, name: string): THREE.Group {
  const group = shop.kit.build(name);
  if (shop.atlas && shop.labels.length > 0) {
    const mesh = new THREE.Mesh(
      shop.atlas.geometry(shop.labels),
      new THREE.MeshStandardMaterial({
        map: shop.atlas.texture,
        transparent: true,
        depthWrite: false,
        roughness: 0.42,
        metalness: 0.15,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  shop.labels.length = 0;
  return group;
}
