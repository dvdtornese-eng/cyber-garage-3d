// Salto e caduta: solo la quota dei piedi. Il resto del movimento resta sul piano.

export const GRAVITY = 9.81;
/** Spinta del salto in m/s: porta i piedi a circa 55 cm. */
export const JUMP_SPEED = 3.3;
/** Dislivello che si sale o scende camminando, senza saltare. */
export const STEP = 0.2;

export interface Vertical {
  y: number;
  vy: number;
  grounded: boolean;
}

export function jump(body: Vertical): boolean {
  if (!body.grounded) return false;
  body.vy = JUMP_SPEED;
  body.grounded = false;
  return true;
}

/** Aggiorna la quota sopra un appoggio a `floor`; `true` nell'istante in cui si atterra da un salto o da una caduta. */
export function fall(body: Vertical, floor: number, delta: number): boolean {
  if (body.grounded && body.y - floor <= STEP) {
    body.y = floor;
    return false;
  }
  body.grounded = false;
  body.y += (body.vy - (GRAVITY * delta) / 2) * delta;
  body.vy -= GRAVITY * delta;
  if (body.y > floor || body.vy > 0) return false;
  body.y = floor;
  body.vy = 0;
  body.grounded = true;
  return true;
}
