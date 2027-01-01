// Il giro del tavolo tondo: chi lo fa tutto trova la lampada dell'ombra.

const SECTORS = 8;
/** Fin dove si conta il giro, e da dove si ricomincia. */
const NEAR = 2.4;
const AWAY = 3.4;

/** Segna lo spicchio attorno al tavolo (`dx`, `dz` dal suo centro); vero a giro completo. */
export function tableLap(visited: Set<number>, dx: number, dz: number): boolean {
  const away = Math.hypot(dx, dz);
  if (away > AWAY) visited.clear();
  else if (away <= NEAR) {
    const turn = Math.atan2(dx, dz) / (Math.PI * 2) + 0.5;
    visited.add(Math.floor(turn * SECTORS) % SECTORS);
  }
  return visited.size === SECTORS;
}
