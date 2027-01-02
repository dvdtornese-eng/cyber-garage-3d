// Dove mettere un'etichetta o un fumetto sopra un punto dello schermo, senza uscire e senza coprirsi.
// Le funzioni scrivono in un oggetto già pronto: si chiamano a ogni fotogramma.

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));

/** Centra il riquadro sopra il punto, a distanza `gap`, restando dentro la vista. */
export function placeAbove(
  box: Box,
  x: number,
  y: number,
  viewWidth: number,
  viewHeight: number,
  gap = 14,
  margin = 12,
): void {
  box.x = Math.round(clamp(x - box.width / 2, margin, viewWidth - box.width - margin));
  box.y = Math.round(clamp(y - box.height - gap, margin, viewHeight - box.height - margin));
}

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/**
 * Sposta `box` in alto (o in basso, se in alto non c'è posto) finché non copre nessuno
 * dei primi `count` riquadri già sistemati.
 */
export function avoid(box: Box, placed: readonly Box[], count: number, margin = 12, gap = 8): void {
  const start = box.y;
  let below = false;
  for (let pass = 0; pass <= count * 2; pass++) {
    let hit: Box | undefined;
    for (let i = 0; i < count && !hit; i++) if (overlaps(box, placed[i]!)) hit = placed[i];
    if (!hit) return;
    if (!below && hit.y - box.height - gap >= margin) box.y = hit.y - box.height - gap;
    else {
      if (!below) box.y = start;
      below = true;
      box.y = Math.max(box.y, hit.y + hit.height + gap);
    }
  }
}

/** Oltre questa distanza chi parla non si sente: il fumetto coprirebbe solo la scena. */
export const BUBBLE_RANGE = 8.5;

/**
 * Un fumetto si vede solo se chi parla è inquadrato e vicino e non si guarda dall'alto.
 * Con il cartellino «Premi E» resta solo il cartellino, che dice cosa fare: fa eccezione una battuta
 * di conversazione fra persone (`talking`), che si legge anche allora; il cartellino non si sovrappone.
 */
export const showsBubble = (speaker: {
  inView: boolean;
  distance: number;
  above: boolean;
  prompted: boolean;
  talking: boolean;
}): boolean =>
  speaker.inView &&
  speaker.distance <= BUBBLE_RANGE &&
  !speaker.above &&
  (!speaker.prompted || speaker.talking);
