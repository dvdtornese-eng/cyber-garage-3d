// Un ponte di bastoncini: nodi che pesano, bastoncini come molle dure che si spezzano. Da solo un piano di strada si
// piega; con i triangoli regge. Si simula a passi fissi: lo stesso ponte va sempre a finire nello stesso modo.

export type Spot = readonly [x: number, y: number];
export type Rod = readonly [a: Spot, b: Spot];

export interface Level {
  /** Da una sponda all'altra, in unità. La strada sta a quota zero. */
  wide: number;
  /** Nel muro della sponda, a sinistra e a destra, c'è un appiglio una casella sotto la strada? */
  holds: readonly [left: boolean, right: boolean];
  /** Bastoncini a disposizione. */
  rods: number;
  /** Quanto pesa il carrello. */
  weight: number;
  /** Fin dove si può costruire, sotto e sopra la strada. */
  low: -1 | 0;
  high: 0 | 1;
  /** Un ponte che regge: serve ai suggerimenti e alle prove. */
  answer: readonly Rod[];
}

const rod = (ax: number, ay: number, bx: number, by: number): Rod => [
  [ax, ay],
  [bx, by],
];

export const LEVELS: readonly Level[] = [
  {
    wide: 3,
    holds: [true, true],
    rods: 3,
    weight: 4,
    low: -1,
    high: 0,
    answer: [rod(0, -1, 1, 0), rod(3, -1, 2, 0)],
  },
  {
    wide: 4,
    holds: [true, true],
    rods: 7,
    weight: 4,
    low: -1,
    high: 0,
    answer: [rod(0, -1, 1, 0), rod(4, -1, 3, 0), rod(1, 0, 2, -1), rod(2, -1, 3, 0), rod(2, 0, 2, -1)],
  },
  {
    wide: 4,
    holds: [false, false],
    rods: 9,
    weight: 4,
    low: -1,
    high: 0,
    answer: [
      rod(0, 0, 1, -1),
      rod(4, 0, 3, -1),
      rod(1, -1, 2, -1),
      rod(2, -1, 3, -1),
      rod(2, 0, 1, -1),
      rod(2, 0, 3, -1),
      rod(1, 0, 1, -1),
      rod(3, 0, 3, -1),
    ],
  },
  {
    wide: 4,
    holds: [false, false],
    rods: 10,
    weight: 5,
    low: 0,
    high: 1,
    answer: [
      rod(0, 0, 1, 1),
      rod(4, 0, 3, 1),
      rod(1, 1, 2, 1),
      rod(2, 1, 3, 1),
      rod(2, 0, 2, 1),
      rod(2, 0, 1, 1),
      rod(2, 0, 3, 1),
      rod(1, 0, 1, 1),
      rod(3, 0, 3, 1),
    ],
  },
  {
    wide: 5,
    holds: [true, false],
    rods: 13,
    weight: 5,
    low: -1,
    high: 0,
    answer: [
      rod(0, -1, 1, 0),
      rod(0, -1, 1, -1),
      rod(5, 0, 4, -1),
      rod(1, -1, 2, -1),
      rod(2, -1, 3, -1),
      rod(3, -1, 4, -1),
      rod(1, 0, 2, -1),
      rod(2, -1, 3, 0),
      rod(3, 0, 4, -1),
      rod(2, 0, 2, -1),
      rod(4, 0, 4, -1),
      rod(1, 0, 1, -1),
    ],
  },
  {
    wide: 6,
    holds: [false, false],
    rods: 16,
    weight: 4,
    low: -1,
    high: 1,
    answer: [
      rod(0, 0, 1, -1),
      rod(6, 0, 5, -1),
      rod(1, -1, 2, -1),
      rod(2, -1, 3, -1),
      rod(3, -1, 4, -1),
      rod(4, -1, 5, -1),
      rod(1, -1, 2, 0),
      rod(2, 0, 3, -1),
      rod(3, -1, 4, 0),
      rod(4, 0, 5, -1),
      rod(1, 0, 1, -1),
      rod(3, 0, 3, -1),
      rod(5, 0, 5, -1),
    ],
  },
];

/** Il bastoncino più lungo: una casella in diagonale. */
export const REACH = Math.SQRT2 + 0.01;
/** La spinta che spezza un bastoncino o un pezzo di strada. */
export const LIMIT = 10;
const STIFF = 700;
const DAMP = 1.6;
const DRAG = 0.9;
const MASS = 0.05;
const PULL = 9.8;
const TICK = 1 / 960;
/** Il fondo di gommapiuma. */
export const FLOOR = -2.6;
export const CART = { speed: 1.25, axle: 0.34, from: -1.3 };
/** Un attimo fermo prima di partire: il ponte prende il suo peso. */
const SETTLE = 0.5;

export const same = (a: Spot, b: Spot) => a[0] === b[0] && a[1] === b[1];
export const sameRod = (a: Rod, b: Rod) =>
  (same(a[0], b[0]) && same(a[1], b[1])) || (same(a[0], b[1]) && same(a[1], b[0]));
const spotKey = ([x, y]: Spot) => `${x},${y}`;

/** Un punto della sponda: fermo, qualunque cosa succeda. */
export const fixedAt = ({ wide, holds }: Level, [x, y]: Spot): boolean =>
  (x === 0 && (y === 0 || (y === -1 && holds[0]))) || (x === wide && (y === 0 || (y === -1 && holds[1])));

/** I punti in cui si può agganciare un bastoncino. */
export function gridOf(level: Level): Spot[] {
  const grid: Spot[] = [];
  for (let y = level.high; y >= level.low; y--)
    for (let x = 0; x <= level.wide; x++) {
      const spot: Spot = [x, y];
      // Sulle sponde solo gli appigli; sopra la strada anche i pilastrini agli estremi.
      if ((x === 0 || x === level.wide) && y < 0 && !fixedAt(level, spot)) continue;
      grid.push(spot);
    }
  return grid;
}

/** Si può mettere? Abbastanza corto, non uguale a un altro e non sopra la strada. */
export function allowed(level: Level, rods: readonly Rod[], rod: Rod): boolean {
  const [a, b] = rod;
  const long = Math.hypot(a[0] - b[0], a[1] - b[1]);
  if (!long || long > REACH || rods.length >= level.rods) return false;
  if (a[1] === 0 && b[1] === 0) return false;
  if (fixedAt(level, a) && fixedAt(level, b)) return false;
  return !rods.some((other) => sameRod(other, rod));
}

export interface Node {
  x: number;
  y: number;
  vx: number;
  vy: number;
  fixed: boolean;
}
export interface Link {
  a: number;
  b: number;
  long: number;
  /** -1 = un pezzo di strada, altrimenti il bastoncino nell'ordine in cui è stato messo. */
  rod: number;
  broken: boolean;
  /** La spinta di adesso, 0..1 del suo limite; e la più forte finora. */
  load: number;
  peak: number;
}
export interface Trial {
  level: Level;
  nodes: Node[];
  links: Link[];
  time: number;
  cart: { x: number; y: number; vy: number; tilt: number; falling: boolean };
  /** Il primo pezzo che ha ceduto. */
  first: number | null;
  state: 'going' | 'crossed' | 'fallen';
  rest: number;
}

export function newTrial(level: Level, rods: readonly Rod[]): Trial {
  const nodes: Node[] = [];
  const index = new Map<string, number>();
  const node = (spot: Spot): number => {
    const key = spotKey(spot);
    let i = index.get(key);
    if (i === undefined) {
      i = nodes.length;
      index.set(key, i);
      nodes.push({ x: spot[0], y: spot[1], vx: 0, vy: 0, fixed: fixedAt(level, spot) });
    }
    return i;
  };
  const links: Link[] = [];
  const link = (a: Spot, b: Spot, rod: number) =>
    links.push({
      a: node(a),
      b: node(b),
      long: Math.hypot(a[0] - b[0], a[1] - b[1]),
      rod,
      broken: false,
      load: 0,
      peak: 0,
    });
  // La strada, un pezzo per casella: i suoi nodi sono i primi, da sinistra.
  for (let x = 0; x < level.wide; x++) link([x, 0], [x + 1, 0], -1);
  rods.forEach(([a, b], i) => link(a, b, i));
  return {
    level,
    nodes,
    links,
    time: 0,
    cart: { x: CART.from, y: 0, vy: 0, tilt: 0, falling: false },
    first: null,
    state: 'going',
    rest: 0,
  };
}

/** L'altezza della strada in un punto, oppure `null` se lì si è spezzata. */
export function roadAt({ level, nodes, links }: Trial, x: number): number | null {
  if (x <= 0 || x >= level.wide) return 0;
  const i = Math.min(level.wide - 1, Math.floor(x));
  if (links[i]!.broken) return null;
  const [a, b] = [nodes[i]!, nodes[i + 1]!];
  const part = (x - a.x) / (b.x - a.x || 1);
  return a.y + (b.y - a.y) * Math.max(0, Math.min(1, part));
}

function tick(trial: Trial): void {
  const { level, nodes, links, cart } = trial;
  for (const node of nodes) {
    if (node.fixed) continue;
    node.vy -= PULL * TICK;
    node.vx *= 1 - DRAG * TICK;
    node.vy *= 1 - DRAG * TICK;
  }
  // Il peso del carrello passa dalle ruote ai due nodi vicini di ogni ruota.
  if (!cart.falling)
    for (const wheel of [-CART.axle, CART.axle]) {
      const x = cart.x + wheel;
      if (x <= 0 || x >= level.wide) continue;
      const i = Math.min(level.wide - 1, Math.floor(x));
      const part = x - i;
      for (const [n, share] of [
        [i, 1 - part],
        [i + 1, part],
      ] as const)
        if (!nodes[n]!.fixed) nodes[n]!.vy -= ((level.weight / 2) * share * TICK) / MASS;
    }
  for (const link of links) {
    if (link.broken) continue;
    const a = nodes[link.a]!;
    const b = nodes[link.b]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const long = Math.hypot(dx, dy) || 1e-6;
    const ux = dx / long;
    const uy = dy / long;
    const force = ((long - link.long) / link.long) * STIFF + ((b.vx - a.vx) * ux + (b.vy - a.vy) * uy) * DAMP;
    link.load += ((Math.abs((long - link.long) / link.long) * STIFF) / LIMIT - link.load) * 0.02;
    link.peak = Math.max(link.peak, link.load);
    if (link.load > 1) {
      link.broken = true;
      trial.first ??= links.indexOf(link);
      continue;
    }
    const push = (force * TICK) / MASS;
    if (!a.fixed) {
      a.vx += push * ux;
      a.vy += push * uy;
    }
    if (!b.fixed) {
      b.vx -= push * ux;
      b.vy -= push * uy;
    }
  }
  for (const node of nodes) {
    if (node.fixed) continue;
    node.x += node.vx * TICK;
    node.y += node.vy * TICK;
    if (node.y < FLOOR) {
      node.y = FLOOR;
      node.vy = 0;
      node.vx *= 0.96;
    }
  }
}

function roll(trial: Trial): void {
  const { level, cart } = trial;
  if (cart.falling) {
    cart.vy -= PULL * TICK;
    cart.y += cart.vy * TICK;
    cart.tilt = Math.max(-0.5, cart.tilt - TICK * 0.9);
    if (cart.y > FLOOR + 0.1) return;
    cart.y = FLOOR + 0.1;
    cart.vy = 0;
    trial.rest += TICK;
    if (trial.rest > 0.9) trial.state = 'fallen';
    return;
  }
  if (trial.time > SETTLE) cart.x += CART.speed * TICK;
  const back = roadAt(trial, cart.x - CART.axle);
  const front = roadAt(trial, cart.x + CART.axle);
  // Senza strada sotto, o con la strada troppo giù, si cade.
  if (back === null || front === null || Math.min(back, front) < -0.75) {
    cart.falling = true;
    return;
  }
  cart.y = (back + front) / 2;
  cart.tilt = Math.atan2(front - back, CART.axle * 2);
  if (cart.x > level.wide - CART.from) trial.state = 'crossed';
}

/** Fa passare il tempo; i passi sono sempre interi. Restituisce quanto tempo resta da contare. */
export function run(trial: Trial, seconds: number): number {
  let left = seconds;
  for (; left >= TICK && trial.state === 'going'; left -= TICK) {
    trial.time += TICK;
    tick(trial);
    roll(trial);
  }
  return left;
}

/** Prova un ponte fino in fondo. */
export function test(level: Level, rods: readonly Rod[]): Trial {
  const trial = newTrial(level, rods);
  while (trial.state === 'going' && trial.time < 30) run(trial, 0.1);
  return trial;
}
