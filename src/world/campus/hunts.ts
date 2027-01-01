// Le scoperte che si fanno muovendosi (o stando fermi): il giro del globo, il drone da lasciar passare
// e i getti della fontana che «chiedono» a chi resta sul bordo.

import type { GameContext, Posture } from '../../contracts';
import { layout } from '../../content/areas/campus';
import { droneAt } from './life';

const SECTORS = 8;
/** Riusato a ogni fotogramma. */
const drone: [number, number] = [0, 0];

/** Segna lo spicchio attorno al globo in cui si trova chi gioca; vero a giro completo. Allontanandosi si ricomincia. */
export function globeLap(visited: Set<number>, x: number, z: number): boolean {
  const [gx, gz] = layout.globe;
  const away = Math.hypot(x - gx, z - gz);
  if (away > 7.5) visited.clear();
  else if (away <= 6.5) {
    const turn = Math.atan2(x - gx, z - gz) / (Math.PI * 2) + 0.5;
    visited.add(Math.floor(turn * SECTORS) % SECTORS);
  }
  return visited.size === SECTORS;
}

/** Accovacciati sul segno mentre il drone è lì sopra; col movimento ridotto il drone è fermo e basta accovacciarsi. */
export function ducks(posture: Posture, x: number, z: number, time: number, still: boolean): boolean {
  const [mx, mz] = layout.secrets.droneMark;
  if (posture !== 'crouch' || Math.hypot(x - mx, z - mz) > 1.2) return false;
  if (still) return true;
  droneAt(time, drone);
  return Math.hypot(drone[0] - mx, drone[1] - mz) < 3.5;
}

/** Quanto si resta fermi sul bordo prima che la fontana se ne accorga. */
export const STILL = 4;

/** Sul bordo della fontana: fuori dalla vasca (raggio 3,2) ma a un passo. */
export function onRim(x: number, z: number): boolean {
  const [fx, fz] = layout.fountain;
  const away = Math.hypot(x - fx, z - fz);
  return away > 3 && away <= 4.3;
}

/** La domanda dei getti: tre spinte (corta, corta, lunga), silenzio, e di nuovo. Fin dove arriva l'acqua. */
export function asking(seconds: number): number {
  if (seconds < 0 || seconds >= 5) return 2;
  const s = seconds % 2.5;
  for (const [from, to] of [
    [0, 0.25],
    [0.45, 0.7],
    [0.9, 1.6],
  ] as const)
    if (s >= from && s < to) return Math.min(1.1, (s - from) / 0.18);
  return 0;
}

export function watchHunts(game: GameContext) {
  let posture: Posture = 'stand';
  const off = game.events.on('player:posture', (event) => (posture = event.posture));
  const visited = new Set<number>();
  const found = (id: string) => id in game.save.state.discoveries;
  let still = 0;
  const last: [number, number] = [0, 0];

  return {
    /** Fin dove salgono i getti adesso: 2 vuol dire come sempre. */
    get jets(): number {
      return asking(still - STILL);
    },
    update(time: number, delta: number): void {
      if (game.mode !== 'world') return;
      const player = game.locate({ kind: 'player' });
      if (!player) return;
      const [x, , z] = player;
      const moved = Math.hypot(x - last[0], z - last[1]) > 0.02;
      last[0] = x;
      last[1] = z;
      still = moved || !onRim(x, z) ? 0 : still + delta;
      if (still >= STILL && !found('la-fontana-chiede')) game.discover('la-fontana-chiede');
      if (!found('il-globo-ti-conosce') && globeLap(visited, x, z)) game.discover('il-globo-ti-conosce');
      if (!found('il-drone-in-ronda') && ducks(posture, x, z, time, game.reducedMotion))
        game.discover('il-drone-in-ronda');
    },
    dispose: off,
  };
}
