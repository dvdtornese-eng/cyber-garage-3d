export interface Candidate {
  /** 'i:<postazione>' oppure 'n:<personaggio>'. */
  key: string;
  distance: number;
  radius: number;
}

/** Distanza sul solo piano XZ: per i personaggi `locate` dà il punto del fumetto, sopra la testa. */
export const planar = (x: number, z: number, position: readonly [number, number, number]) =>
  Math.hypot(position[0] - x, position[2] - z);

/** Margine oltre il raggio prima di perdere il bersaglio. */
const KEEP = 0.25;
/** Di quanto un altro deve essere più vicino per prendere il posto. */
const SWITCH = 0.3;

/**
 * Il più vicino fra quelli a portata; quello attuale resiste, così la scelta non sfarfalla.
 * `asked`, ciò davanti a cui il giocatore si è fatto portare, vince anche su chi è più vicino.
 */
export function select(
  candidates: readonly Candidate[],
  current: string | null,
  asked: string | null = null,
): string | null {
  let best: Candidate | null = null;
  let held: Candidate | null = null;
  for (const candidate of candidates) {
    if (candidate.key === asked && candidate.distance <= candidate.radius + KEEP) return asked;
    if (candidate.key === current && candidate.distance <= candidate.radius + KEEP) held = candidate;
    if (candidate.distance <= candidate.radius && (!best || candidate.distance < best.distance))
      best = candidate;
  }
  if (held && (!best || best.distance > held.distance - SWITCH)) return held.key;
  return best?.key ?? null;
}
