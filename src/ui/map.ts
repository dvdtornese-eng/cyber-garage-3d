// Dal mondo (piano XZ, in metri) alla pianta vista dall'alto: X verso destra, +Z verso il basso.

import type { AreaDefinition, Collider } from '../contracts';

export interface Projection {
  /** Dimensioni della pianta nelle unità del disegno. */
  width: number;
  height: number;
  /** Unità del disegno per metro. */
  scale: number;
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
    scale,
    x: (worldX) => left + (within(worldX, minX, maxX) - minX) * scale,
    y: (worldZ) => top + (within(worldZ, minZ, maxZ) - minZ) * scale,
  };
}

/** Rotazione di una freccia disegnata verso l'alto. Nel gioco 0 guarda +Z (in basso), positivo verso +X. */
export const arrowDegrees = (heading: number): number => 180 - (heading * 180) / Math.PI;

/** La sagoma di un ostacolo sulla pianta, pronta per l’elemento SVG. */
export function footprint(
  view: Projection,
  collider: Collider,
): ['circle' | 'rect', Record<string, number | string>] {
  const x = view.x(collider.center[0]);
  const y = view.y(collider.center[1]);
  if (collider.kind === 'circle') return ['circle', { cx: x, cy: y, r: collider.radius * view.scale }];
  const width = collider.size[0] * view.scale;
  const height = collider.size[1] * view.scale;
  const box = { x: x - width / 2, y: y - height / 2, width, height };
  if (!collider.rotation) return ['rect', box];
  // Come rotation.y di three.js, visto dall'alto gira al contrario di rotate() di SVG.
  const degrees = (-collider.rotation * 180) / Math.PI;
  return ['rect', { ...box, transform: `rotate(${degrees} ${x} ${y})` }];
}

/** Spazio occupato da un nome scritto sulla pianta. */
export interface NameBox {
  left: number;
  right: number;
  y: number;
}

/** Va a capo fra le parole quando il nome è più largo di `width`. Una parola sola resta intera. */
export function wrapName(text: string, width: number, fontSize: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(' ')) {
    const last = lines.at(-1);
    if (last !== undefined && nameWidth(`${last} ${word}`, fontSize) <= width)
      lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

export const nameWidth = (text: string, fontSize: number): number => text.length * fontSize * 0.58;

/**
 * Dove scrivere i nomi dei luoghi: sopra il segno, o sotto se sopra c'è già un altro nome.
 * Chi non trova posto resta senza (`null`): c'è comunque l'elenco accanto alla pianta.
 */
export function placeNames(
  spots: ReadonlyArray<{ x: number; y: number; text: string }>,
  view: Pick<Projection, 'width'> & { height?: number },
  fontSize: number,
  reserved: ReadonlyArray<NameBox> = [],
  /** Oltre a sopra e sotto, prova più lontano e ai fianchi del segno. */
  sideways = false,
): Array<{ x: number; y: number } | null> {
  const taken: NameBox[] = [...reserved];
  return spots.map((spot) => {
    const half = nameWidth(spot.text, fontSize) / 2;
    const inside = (x: number) => Math.max(half, Math.min(x, view.width - half));
    const [above, below] = [spot.y - 6.5, spot.y + 6.5 + fontSize * 0.8];
    const places = [
      [spot.x, above],
      [spot.x, below],
    ];
    if (sideways)
      places.push(
        [spot.x + half + 5, spot.y + fontSize * 0.35],
        [spot.x - half - 5, spot.y + fontSize * 0.35],
        [spot.x, above - fontSize * 1.2],
        [spot.x, below + fontSize * 1.2],
        [spot.x + half + 2, above],
        [spot.x - half - 2, above],
        [spot.x, above - fontSize * 2.4],
        [spot.x + half + 2, below],
        [spot.x - half - 2, below],
      );
    for (const [at, y] of places as [number, number][]) {
      // Fuori dal disegno il nome sparirebbe.
      if (view.height !== undefined && sideways && (y < 0 || y > view.height + 3)) continue;
      const x = inside(at);
      const box = { left: x - half, right: x + half, y };
      if (taken.some((t) => Math.abs(t.y - y) < fontSize && t.left < box.right && box.left < t.right))
        continue;
      taken.push(box);
      return { x, y };
    }
    return null;
  });
}
