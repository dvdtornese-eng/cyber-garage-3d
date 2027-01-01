// Strati uno sull'altro: quello nuovo va avanti e indietro, si ferma, e ciò che sporge cade. Larghezza iniziale 1.

import { seeded } from '../shell/random';

export interface Level {
  /** Larghezze al secondo. */
  speed: number;
  layers: number;
  /** Entro questo scarto lo strato si allinea da solo. */
  tolerance: number;
  /** Arriva da lati alterni. */
  sides?: boolean;
  /** Il pezzo gira di un quarto ogni due strati: cambia il verso del carro. */
  turns?: boolean;
  /** Tre allineamenti di fila allargano lo strato. */
  grows?: boolean;
  /** La velocità cambia a ogni strato. */
  varies?: boolean;
}

export const LEVELS: readonly Level[] = [
  { speed: 0.9, layers: 8, tolerance: 0.06 },
  { speed: 1.1, layers: 10, tolerance: 0.06, sides: true },
  { speed: 1.3, layers: 10, tolerance: 0.05, turns: true },
  { speed: 1.3, layers: 12, tolerance: 0.05, grows: true },
  { speed: 1.6, layers: 12, tolerance: 0.045, varies: true },
  { speed: 1.8, layers: 14, tolerance: 0.04, sides: true, turns: true, grows: true, varies: true },
];

/** Quanto lontano va il carro dal mezzo. */
export const REACH = 1.15;
export const GROWTH = 0.08;

export type Axis = 'x' | 'z';

export interface Side {
  center: number;
  width: number;
}

export interface Game {
  level: Level;
  /** Strati già posati. */
  placed: number;
  x: Side;
  z: Side;
  axis: Axis;
  from: 1 | -1;
  speed: number;
  /** Secondi passati da quando lo strato si muove. */
  time: number;
  streak: number;
  best: number;
  /** Quante volte si è fermato dopo il punto giusto, e quante prima. */
  late: number;
  early: number;
  lost: boolean;
  random: () => number;
  calm: boolean;
}

function prepare(game: Game): void {
  const { level, placed } = game;
  game.axis = level.turns && Math.floor(placed / 2) % 2 ? 'z' : 'x';
  game.from = level.sides && placed % 2 ? -1 : 1;
  game.speed = level.speed * (level.varies ? 0.75 + game.random() * 0.5 : 1) * (game.calm ? 0.5 : 1);
  game.time = 0;
}

export function createGame(at: number, seed: number, calm = false): Game {
  const game: Game = {
    level: LEVELS[at]!,
    placed: 0,
    x: { center: 0, width: 1 },
    z: { center: 0, width: 1 },
    axis: 'x',
    from: 1,
    speed: 0,
    time: 0,
    streak: 0,
    best: 0,
    late: 0,
    early: 0,
    lost: false,
    random: seeded(seed),
    calm,
  };
  prepare(game);
  return game;
}

export const isOver = (game: Game) => game.lost || game.placed >= game.level.layers;

/** Scarto dello strato in volo da quello sotto, e in che verso si sta muovendo. */
export function moving(game: Game): { offset: number; heading: 1 | -1 } {
  const way = (game.speed * game.time) % (4 * REACH);
  const back = way >= 2 * REACH;
  return {
    offset: game.from * (back ? way - 3 * REACH : REACH - way),
    heading: back ? game.from : (-game.from as 1 | -1),
  };
}

/** Prima di essere arrivato sopra il pezzo, lo strato non si ferma: una pressione partita troppo presto non conta. */
export const arrived = (game: Game) => game.speed * game.time >= REACH - game[game.axis].width;

export interface Drop {
  perfect: boolean;
  /** Il pezzo che cade: centro e larghezza lungo l'asse; null se non cade niente. */
  cut: Side | null;
  axis: Axis;
}

export function drop(game: Game): Drop {
  const { offset, heading } = moving(game);
  const axis = game.axis;
  const side = game[axis];
  let cut: Side | null = null;
  const perfect = Math.abs(offset) <= game.level.tolerance;
  if (perfect) {
    game.best = Math.max(game.best, ++game.streak);
    if (game.level.grows && game.streak % 3 === 0)
      for (const each of [game.x, game.z]) each.width = Math.min(1, each.width + GROWTH);
    game.placed++;
  } else {
    game.streak = 0;
    if (offset * heading > 0) game.late++;
    else game.early++;
    const out = Math.abs(offset);
    const kept = side.width - out;
    if (kept <= 0.02) {
      game.lost = true;
      cut = { center: side.center + offset, width: side.width };
    } else {
      cut = { center: side.center + offset / 2 + (Math.sign(offset) * side.width) / 2, width: out };
      side.width = kept;
      side.center += offset / 2;
      game.placed++;
    }
  }
  if (!isOver(game)) prepare(game);
  return { perfect, cut, axis };
}
