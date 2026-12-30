// Dal mondo (piano XZ, in metri) alla pianta vista dall'alto: X verso destra, +Z verso il basso.

import type { AreaDefinition } from '../contracts';

export interface Projection {
  /** Dimensioni della pianta nelle unità del disegno. */
  width: number;
  height: number;
  x(worldX: number): number;
  y(worldZ: number): number;
}

/**
 * Pianta centrata in un quadrato di lato 100. Con `round` sta tutta dentro un cerchio di raggio 44,
 * altrimenti il lato lungo misura 100 e il disegno prende le proporzioni dell'area.
 */
export function createProjection(bounds: AreaDefinition['bounds'], round: boolean): Projection {
  const [minX, minZ] = bounds.min;
  const [maxX, maxZ] = bounds.max;
  const spanX = maxX - minX || 1;
  const spanZ = maxZ - minZ || 1;
  const scale = round ? 88 / Math.hypot(spanX, spanZ) : 100 / Math.max(spanX, spanZ);
  const width = spanX * scale;
  const height = spanZ * scale;
  const left = round ? (100 - width) / 2 : 0;
  const top = round ? (100 - height) / 2 : 0;
  const within = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));
  return {
    width,
    height,
    x: (worldX) => left + (within(worldX, minX, maxX) - minX) * scale,
    y: (worldZ) => top + (within(worldZ, minZ, maxZ) - minZ) * scale,
  };
}

/** Rotazione di una freccia disegnata verso l'alto. Nel gioco 0 guarda +Z (in basso), positivo verso +X. */
export const arrowDegrees = (heading: number): number => 180 - (heading * 180) / Math.PI;
