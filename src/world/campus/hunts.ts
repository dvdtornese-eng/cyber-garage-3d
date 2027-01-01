// Le scoperte che si fanno muovendosi (o stando fermi): il giro del globo, il drone da lasciar passare
// i getti della fontana che «chiedono» a chi resta sul bordo e la canalina seguita fino in fondo.

import type { GameContext, Posture } from '../../contracts';
import { layout, roverSpot } from '../../content/areas/campus';
import { droneAt } from './life';

const SECTORS = 8;

/** La sedia sotto la pergola che guarda a est, verso la fila di lampadine. */
const PERGOLA_SEAT = {
  position: [-12.45, 0, 7.88],
  heading: 2.01,
  view: Math.PI / 2,
} satisfies { position: [number, number, number]; heading: number; view: number };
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

/** La canalina attraversa la piazza a z 8,6: questi sono i due capi. */
const DRAIN = { z: 8.6, west: -7.8, east: 15.8, wide: 0.8 };

/**
 * La canalina si segue da un capo all'altro senza allontanarsi. `from` è il capo da cui si è partiti
 * (-1 ovest, 1 est, 0 nessuno); torna `done` quando si arriva all'altro.
 */
export function followDrain(from: number, x: number, z: number): number | 'done' {
  if (Math.abs(z - DRAIN.z) > DRAIN.wide) return 0;
  const at = x < DRAIN.west ? -1 : x > DRAIN.east ? 1 : 0;
  if (!at) return from;
  return from === -at ? 'done' : at;
}

/**
 * La pista al neon si segue con i piedi dal primo nodo all'ultimo. `walked` sono i metri già fatti: si va
 * avanti solo da lì vicino, senza salti; torna `done` in fondo.
 */
export function followNeon(walked: number, x: number, z: number): number | 'done' {
  const path = layout.secrets.neon;
  let before = 0;
  let next = walked;
  for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1]!;
    const [bx, bz] = path[i]!;
    const length = Math.hypot(bx - ax, bz - az);
    const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / length ** 2));
    const s = before + t * length;
    if (Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z) < 0.9 && s > next && s - walked < 1.6)
      next = s;
    before += length;
  }
  return next > before - 0.4 ? 'done' : next;
}

export function watchHunts(game: GameContext) {
  let posture: Posture = 'stand';
  const off = game.events.on('player:posture', (event) => (posture = event.posture));
  // Sotto la pergola ci si siede davvero: sul divano, guardando la fila di lampadine.
  const offSeat = game.events.on('discovery:found', ({ discoveryId, first }) => {
    if (discoveryId === 'la-fila-spenta') game.events.emit('player:sit', PERGOLA_SEAT);
    // In fondo alla pista ci si volta verso il circuito, sul muro.
    const node = layout.secrets.neon[layout.secrets.neon.length - 1]!;
    if (discoveryId === 'la-pista-al-neon' && first)
      game.events.emit('player:place', { position: [node[0], 0, node[1]], heading: 0 });
  });
  const visited = new Set<number>();
  const found = (id: string) => id in game.save.state.discoveries;
  let still = 0;
  let drain = 0;
  let neon = 0;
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
      // Chi si avvicina al robot fermo legge il suo coperchio.
      if (!found('il-giro-del-robot') && Math.hypot(x - roverSpot[0], z - roverSpot[2]) < 2.2)
        game.discover('il-giro-del-robot');
      if (!found('la-canalina')) {
        const along = followDrain(drain, x, z);
        if (along === 'done') game.discover('la-canalina');
        else drain = along;
      }
      if (!found('la-pista-al-neon')) {
        const along = followNeon(neon, x, z);
        if (along === 'done') game.discover('la-pista-al-neon');
        else neon = along;
      }
      if (!found('il-globo-ti-conosce') && globeLap(visited, x, z)) game.discover('il-globo-ti-conosce');
      if (!found('il-drone-in-ronda') && ducks(posture, x, z, time, game.reducedMotion))
        game.discover('il-drone-in-ronda');
    },
    dispose() {
      off();
      offSeat();
    },
  };
}
