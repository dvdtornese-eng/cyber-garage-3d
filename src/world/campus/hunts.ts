// Le due scoperte che si fanno muovendosi: il giro del globo e il drone da lasciar passare.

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

export function watchHunts(game: GameContext) {
  let posture: Posture = 'stand';
  const off = game.events.on('player:posture', (event) => (posture = event.posture));
  const visited = new Set<number>();
  const found = (id: string) => id in game.save.state.discoveries;

  return {
    update(time: number): void {
      if (game.mode !== 'world') return;
      const player = game.locate({ kind: 'player' });
      if (!player) return;
      const [x, , z] = player;
      if (!found('il-globo-ti-conosce') && globeLap(visited, x, z)) game.discover('il-globo-ti-conosce');
      if (!found('il-drone-in-ronda') && ducks(posture, x, z, time, game.reducedMotion))
        game.discover('il-drone-in-ronda');
    },
    dispose: off,
  };
}
