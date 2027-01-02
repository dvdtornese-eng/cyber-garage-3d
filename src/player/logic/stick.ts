// La levetta a tocco: dallo spostamento del dito alla spinta in avanti e di lato.

/** Sotto questa parte della corsa il dito è fermo. */
const DEAD = 0.18;

export interface Push {
  /** 1 avanti, -1 indietro. */
  forward: number;
  /** 1 destra, -1 sinistra. */
  side: number;
}

/** `dx`, `dy`: dal centro, in pixel dello schermo (y verso il basso). `radius`: la corsa intera. */
export function stickPush(out: Push, dx: number, dy: number, radius: number): Push {
  const length = Math.hypot(dx, dy);
  const amount = Math.min(1, Math.max(0, length / radius - DEAD) / (1 - DEAD));
  out.forward = amount ? (-dy / length) * amount : 0;
  out.side = amount ? (dx / length) * amount : 0;
  return out;
}
