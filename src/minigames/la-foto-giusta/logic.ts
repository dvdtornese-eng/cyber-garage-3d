// Dove è stata scattata ogni foto e che cosa non torna da dove si è. Solo numeri: pianta x, z in metri,
// direzioni come il giocatore (radianti, 0 = verso +Z, crescono girando a sinistra).

import { layout } from '../../content/areas/campus';

type Point = readonly [x: number, z: number];

/** Le cose riconoscibili nelle foto, con il punto della pianta in cui stanno. */
export const MARKS = {
  fountain: layout.fountain,
  door: [0, layout.garage.front],
  globe: layout.globe,
  tree: [-23, -8],
  planter: [-14, -13],
  lamp: [-5, -11.5],
  window: [-8, layout.garage.front],
  corner: [-13, layout.garage.back],
  pane: [-13, -24],
  crown: [-17, -23],
  roof: [-13, layout.garage.front],
} as const satisfies Record<string, Point>;

export type Mark = keyof typeof MARKS;

export interface Shot {
  spot: Point;
  /** Che cosa si inquadra: x, altezza, z. */
  look: readonly [number, number, number];
  crouched?: boolean;
  /** Errore concesso: metri e gradi. */
  reach: number;
  turn: number;
  marks: readonly [Mark, Mark];
}

export const LEVELS: readonly Shot[] = [
  { spot: [15, 9], look: [2, 1.5, -12], reach: 3, turn: 25, marks: ['fountain', 'door'] },
  { spot: [-26, -7], look: [-9, 2, -6], reach: 2.5, turn: 20, marks: ['globe', 'tree'] },
  { spot: [-15, -11], look: [-9, 1, -18], crouched: true, reach: 2, turn: 20, marks: ['planter', 'door'] },
  { spot: [-4, -5], look: [-6, 3.4, -19], reach: 2, turn: 15, marks: ['lamp', 'window'] },
  { spot: [-23, -27], look: [-9, 2.5, -29], reach: 1.5, turn: 15, marks: ['corner', 'pane'] },
  { spot: [-18.5, -15], look: [-14, 8, -24], reach: 1.5, turn: 12, marks: ['crown', 'roof'] },
];

/** L'altezza degli occhi di chi ha scattato. */
export const eyes = (shot: Shot): number => (shot.crouched ? 0.85 : 1.55);

export interface Pose {
  position: readonly [number, number, number];
  heading: number;
  crouched: boolean;
}

export type Verdict =
  | { kind: 'found' }
  /** `a` sta, nella foto, dalla parte detta rispetto a `b`: da qui è il contrario. */
  | { kind: 'order'; a: Mark; b: Mark; side: 'left' | 'right' }
  | { kind: 'apart' | 'together'; a: Mark; b: Mark }
  | { kind: 'nearer' | 'farther'; a: Mark }
  | { kind: 'step' }
  | { kind: 'turn'; side: 'left' | 'right' }
  | { kind: 'lower' | 'higher' };

const RAD = Math.PI / 180;

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

const bearing = ([x, z]: Point, mark: Mark) => Math.atan2(MARKS[mark][0] - x, MARKS[mark][1] - z);

const away = ([x, z]: Point, mark: Mark) => Math.hypot(MARKS[mark][0] - x, MARKS[mark][1] - z);

/** La direzione della foto. */
export const heading = (shot: Shot): number =>
  Math.atan2(shot.look[0] - shot.spot[0], shot.look[2] - shot.spot[1]);

/** Di quanto bisogna girarsi per guardare come la foto; positivo a sinistra. */
export const off = (shot: Shot, facing: number): number => wrap(heading(shot) - facing);

export const aligned = (shot: Shot, facing: number): boolean =>
  Math.abs(off(shot, facing)) <= shot.turn * RAD;

/** Che cosa non torna da qui: prima il posto, poi la direzione, poi l'altezza. */
export function judge(shot: Shot, pose: Pose): Verdict {
  const here: Point = [pose.position[0], pose.position[2]];
  if (Math.hypot(here[0] - shot.spot[0], here[1] - shot.spot[1]) > shot.reach) return misplaced(shot, here);
  if (!aligned(shot, pose.heading))
    return { kind: 'turn', side: off(shot, pose.heading) > 0 ? 'left' : 'right' };
  if (pose.crouched !== Boolean(shot.crouched)) return { kind: shot.crouched ? 'lower' : 'higher' };
  return { kind: 'found' };
}

/** La prospettiva: come stanno le due cose una rispetto all'altra, poi quanto sono vicine. */
function misplaced(shot: Shot, here: Point): Verdict {
  const [a, b] = shot.marks;
  const gap = (from: Point) => wrap(bearing(from, a) - bearing(from, b));
  const photo = gap(shot.spot);
  const seen = gap(here);
  if (Math.sign(photo) !== Math.sign(seen) && Math.abs(wrap(photo - seen)) > 4 * RAD)
    return { kind: 'order', a, b, side: photo > 0 ? 'left' : 'right' };
  const wider = Math.abs(photo) - Math.abs(seen);
  if (Math.abs(wider) > 6 * RAD) return { kind: wider > 0 ? 'apart' : 'together', a, b };
  for (const mark of shot.marks) {
    const ratio = away(here, mark) / away(shot.spot, mark);
    if (ratio > 1.15) return { kind: 'nearer', a: mark };
    if (ratio < 0.87) return { kind: 'farther', a: mark };
  }
  return { kind: 'step' };
}

export type Warmth = 'cold' | 'warm' | 'hot';

/** Acqua, fuochino, fuoco: verde solo dove «da qui» andrebbe bene, arancione nei paraggi. */
export function warmth(shot: Shot, pose: Pose): Warmth {
  if (judge(shot, pose).kind === 'found') return 'hot';
  const far = Math.hypot(pose.position[0] - shot.spot[0], pose.position[2] - shot.spot[1]);
  return far <= shot.reach * 4 ? 'warm' : 'cold';
}
