// Arredo della piazza. Le forme stanno nei file furniture-*.ts, le posizioni in `layout`.

import { MeshStandardMaterial, type Group } from 'three';
import { withSurfaces } from '../../rendering/surfaces';
import { Parts, Shade, type Sinks } from './furniture-kit';
import { buildLife } from './furniture-life';
import { buildPergola, ivy } from './furniture-pergola';
import { buildMounts, fabricBanners, poster, totemScreens } from './furniture-screens';
import { buildSeating } from './furniture-seating';
import { buildStreet } from './furniture-street';
import type { Batch } from './kit';

// Ciò che non entra nelle mesh comuni della piazza: `buildFurniture` lo riempie, `buildBanners` lo posa.
const body = new Parts();
const fine = new Parts();
const shade = new Shade();

export function buildFurniture(solid: Batch, glow: Batch): void {
  const sinks: Sinks = { solid, glow, body, fine, shade };
  buildStreet(sinks);
  buildSeating(sinks);
  buildPergola(sinks);
  buildMounts(sinks);
  buildLife(sinks);
}

/** Stendardi, schermi, foglie, ombre di contatto e minuteria. Restituisce il vento sugli stendardi. */
export function buildBanners(world: Group): (time: number) => void {
  const material = withSurfaces(new MeshStandardMaterial({ vertexColors: true }));
  const banners = fabricBanners();
  world.add(
    body.mesh(material, true),
    fine.mesh(material, false),
    shade.mesh(),
    banners.mesh,
    totemScreens(),
    poster(),
    ivy(),
  );
  return banners.sway;
}
