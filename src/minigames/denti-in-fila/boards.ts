// I pannelli, tre per livello, trovati e provati con un programma (le prove li ricontrollano). Ogni partita li può anche
// specchiare: la soluzione resta valida.

import { TALL, WIDE, type Board, type Kind, type Radii, type Spot } from './logic';

const M: Radii = [2, 2];
const S: Radii = [1, 1];
/** La ruota del carico pesante è grande e sta solo davanti: la tocca la ruotina di una doppia. */
const HEAVY: Radii = [0, 3];
const SLOW = 6;

type Answer = readonly (readonly [Kind, number, number])[];
const board = (
  motor: Board['motor'],
  goals: Board['goals'],
  tray: readonly Kind[],
  answer: Answer,
  bolts: readonly Spot[] = [],
): Board => ({ motor, goals, tray, answer, bolts });

export const BOARDS: readonly (readonly Board[])[] = [
  [
    board(
      { at: [3.5, 2.5], radii: M },
      [{ at: [13, 2], radii: M, way: 1 }],
      ['medium', 'large'],
      [['large', 8.331, 3.789]],
    ),
    board(
      { at: [4, 4.5], radii: M },
      [{ at: [13.5, 5], radii: M, way: 1 }],
      ['medium', 'large'],
      [['large', 8.831, 3.211]],
    ),
    board(
      { at: [4, 6], radii: M },
      [{ at: [13, 2], radii: M, way: 1 }],
      ['medium', 'large'],
      [['large', 8.148, 3.209]],
    ),
  ],
  [
    board(
      { at: [4, 4], radii: M },
      [{ at: [14, 2.5], radii: M, way: -1 }],
      ['small', 'medium', 'medium', 'large'],
      [
        ['medium', 7.497, 2.059],
        ['medium', 10.592, 4.593],
      ],
    ),
    board(
      { at: [3.5, 5.5], radii: M },
      [{ at: [14, 6], radii: M, way: -1 }],
      ['small', 'medium', 'medium', 'large'],
      [
        ['large', 8.494, 5],
        ['medium', 12.658, 2.232],
      ],
    ),
    board(
      { at: [3, 4.5], radii: M },
      [{ at: [14, 6], radii: M, way: -1 }],
      ['small', 'medium', 'medium', 'large'],
      [
        ['large', 7.955, 3.83],
        ['small', 11.955, 3.805],
      ],
    ),
  ],
  [
    board(
      { at: [2, 4], radii: M },
      [{ at: [14, 3], radii: M, way: 1 }],
      ['small', 'small', 'medium', 'medium', 'large'],
      [
        ['medium', 5.84, 5.12],
        ['medium', 9.805, 5.645],
        ['small', 12.804, 5.751],
      ],
      [[7.5, 1.8]],
    ),
    board(
      { at: [2, 3], radii: M },
      [{ at: [14, 5], radii: M, way: 1 }],
      ['small', 'small', 'medium', 'medium', 'large'],
      [
        ['medium', 5.641, 4.656],
        ['medium', 9.607, 4.14],
        ['small', 11.42, 6.53],
      ],
      [
        [7.5, 2],
        [8.5, 6.5],
      ],
    ),
    board(
      { at: [2, 6], radii: M },
      [{ at: [14, 2.5], radii: M, way: 1 }],
      ['small', 'small', 'medium', 'medium', 'large'],
      [
        ['small', 4.42, 4.227],
        ['medium', 7.054, 2.791],
        ['medium', 10.61, 4.623],
      ],
      [[8, 5.5]],
    ),
  ],
  [
    board(
      { at: [7.5, 3], radii: M },
      [
        { at: [2, 2], radii: M, way: 1 },
        { at: [14, 6], radii: M, way: -1 },
      ],
      ['small', 'small', 'medium', 'medium', 'large'],
      [
        ['small', 10.486, 2.709],
        ['small', 4.555, 3.572],
        ['medium', 13.411, 2.044],
      ],
    ),
    board(
      { at: [8, 5.5], radii: M },
      [
        { at: [2, 2.5], radii: M, way: 1 },
        { at: [14, 3.5], radii: M, way: -1 },
      ],
      ['small', 'small', 'medium', 'medium', 'large'],
      [
        ['small', 10.124, 3.382],
        ['medium', 5.975, 2.051],
        ['small', 11.464, 1.897],
      ],
    ),
    board(
      { at: [7.5, 5.5], radii: M },
      [
        { at: [2, 4], radii: M, way: 1 },
        { at: [14, 5.5], radii: M, way: -1 },
      ],
      ['small', 'small', 'medium', 'medium', 'large'],
      [
        ['medium', 5.488, 2.043],
        ['small', 10.477, 5.871],
        ['small', 11.359, 4.076],
      ],
    ),
  ],
  [
    board(
      { at: [1.5, 5], radii: S },
      [{ at: [13, 3], radii: HEAVY, way: -1, slow: SLOW }],
      ['small', 'medium', 'medium', 'double'],
      [
        ['medium', 4.492, 4.779],
        ['double', 9.49, 4.918],
      ],
    ),
    board(
      { at: [1.5, 3], radii: S },
      [{ at: [13, 3.5], radii: HEAVY, way: -1, slow: SLOW }],
      ['small', 'medium', 'medium', 'double'],
      [
        ['medium', 4.497, 3.138],
        ['double', 9.215, 4.794],
      ],
    ),
    board(
      { at: [1.5, 4.5], radii: S },
      [{ at: [13, 4], radii: HEAVY, way: -1, slow: SLOW }],
      ['medium', 'medium', 'large', 'double'],
      [
        ['medium', 4.259, 3.322],
        ['double', 9.063, 4.708],
      ],
    ),
  ],
  [
    board(
      { at: [6.5, 6], radii: S },
      [
        { at: [2, 3.5], radii: M, way: -1 },
        { at: [13, 4], radii: HEAVY, way: 1, slow: SLOW },
      ],
      ['small', 'small', 'medium', 'medium', 'double'],
      [
        ['double', 9.13, 2.987],
        ['small', 4.544, 6.415],
        ['small', 4.849, 4.439],
      ],
      [[5.5, 2.5]],
    ),
    board(
      { at: [5, 4], radii: S },
      [
        { at: [2, 5.5], radii: M, way: 1 },
        { at: [13, 4], radii: HEAVY, way: -1, slow: SLOW },
      ],
      ['small', 'small', 'medium', 'large', 'double'],
      [
        ['double', 9.117, 3.041],
        ['small', 3.375, 2.834],
        ['small', 5.25, 2.016],
      ],
      [[5.5, 5.55]],
    ),
    board(
      { at: [5.5, 3], radii: S },
      [
        { at: [2, 2.5], radii: M, way: 1 },
        { at: [13, 4.5], radii: HEAVY, way: -1, slow: SLOW },
      ],
      ['small', 'small', 'medium', 'large', 'double'],
      [
        ['small', 4.21, 4.529],
        ['small', 6.939, 1.611],
        ['double', 9.034, 5.018],
      ],
      [[5.5, 5.5]],
    ),
  ],
];

/** Lo stesso pannello visto allo specchio: cambiano i posti, non chi spinge chi. */
export function mirrored(source: Board, across: boolean, over: boolean): Board {
  const spot = ([x, y]: Spot): Spot => [across ? WIDE - x : x, over ? TALL - y : y];
  return {
    motor: { ...source.motor, at: spot(source.motor.at) },
    goals: source.goals.map((goal) => ({ ...goal, at: spot(goal.at) })),
    bolts: source.bolts.map(spot),
    tray: source.tray,
    answer: source.answer.map(([kind, x, y]) => [kind, ...spot([x, y])] as const),
  };
}
