// Il flipper fatto in casa: una pallina che rotola su un piano inclinato, due palette, le lampadine da accendere.
// Le misure sono in decimetri finti: il piano è largo 14 e lungo 11, `y` cresce allontanandosi da chi gioca.

export const WIDE = 14;
export const LONG = 11;
export const BALL = 0.36;
export const BULB = 0.5;
export const GEAR = 0.8;
export const FLIPPER = { long: 2.1, thick: 0.25, rest: -0.48, up: 0.5, speed: 9.5 };
export const PIVOTS = [
  { x: 4.2, y: 1.62 },
  { x: WIDE - 4.2, y: 1.62 },
] as const;
/** La barra che gira: metà lunghezza e spessore. */
export const BAR = { half: 1.7, thick: 0.2, speed: 1.5 };
/** L'elastico del primo livello, teso fra le due palette. */
export const BAND = 0.75;
/** Oltre questa linea la pallina è persa. */
const GONE = -0.9;
const FASTEST = 17;
const STEP = 1 / 480;
/** Quanto aspetta la pallina prima di uscire dal tubo. */
export const PAUSE = 0.9;

export interface Bulb {
  x: number;
  y: number;
  /** Quante volte va colpita. */
  need: number;
  /** Il carrellino: di quanto va avanti e indietro. */
  ride: number;
}
export interface Level {
  pull: number;
  /** Quante palline si possono perdere. Con l'elastico nessuna si perde. */
  balls: number;
  together: number;
  band: boolean;
  bar?: { x: number; y: number };
  gears: readonly (readonly [number, number])[];
  bulbs: readonly Bulb[];
}
const bulb = (x: number, y: number, need = 1, ride = 0): Bulb => ({ x, y, need, ride });

export const LEVELS: readonly Level[] = [
  {
    pull: 7,
    balls: 99,
    together: 1,
    band: true,
    gears: [],
    bulbs: [bulb(4, 7.4), bulb(7, 8.6), bulb(10, 7.4)],
  },
  {
    pull: 7.5,
    balls: 5,
    together: 1,
    band: false,
    gears: [],
    bulbs: [bulb(2.8, 6.8), bulb(5, 8.7), bulb(9, 8.7), bulb(11.2, 6.8), bulb(7, 6.6)],
  },
  {
    pull: 8,
    balls: 5,
    together: 1,
    band: false,
    gears: [
      [4.6, 7.2],
      [9.4, 7.2],
    ],
    bulbs: [bulb(2, 8.8), bulb(7, 9.3), bulb(12, 8.8), bulb(7, 6.2), bulb(1.9, 5.4), bulb(12.1, 5.4)],
  },
  {
    pull: 8,
    balls: 5,
    together: 1,
    band: false,
    gears: [[7, 6.3]],
    bulbs: [bulb(3.2, 6.4), bulb(10.8, 6.4), bulb(1.7, 8.3), bulb(12.3, 8.3), bulb(7, 9.3, 3, 3.2)],
  },
  {
    pull: 8.5,
    balls: 5,
    together: 1,
    band: false,
    bar: { x: 7, y: 6.2 },
    gears: [],
    bulbs: [bulb(2.2, 8.6), bulb(5.2, 9.4), bulb(8.8, 9.4), bulb(11.8, 8.6), bulb(2.2, 5.6), bulb(11.8, 5.6)],
  },
  {
    pull: 8.5,
    balls: 7,
    together: 2,
    band: false,
    gears: [
      [4.4, 6.4],
      [9.6, 6.4],
    ],
    bulbs: [
      bulb(2, 8.8),
      bulb(4.6, 9.4),
      bulb(7, 7.6),
      bulb(9.4, 9.4),
      bulb(12, 8.8),
      bulb(7, 5.2),
      bulb(1.8, 5.6),
      bulb(12.2, 5.6),
    ],
  },
];

/** Le sponde: un profilo chiuso in alto e ai lati, con gli scivoli che portano alle palette. */
export const RAILS: readonly (readonly [number, number, number, number])[] = (() => {
  const half: [number, number][] = [
    [PIVOTS[0].x - 0.1, PIVOTS[0].y + 0.12],
    [0, 3.7],
    [0, 8.6],
    [0.7, 10.2],
    [2.3, 11],
    [WIDE / 2, 11],
  ];
  const sides = half.slice(1).map((to, i) => [...half[i]!, ...to] as [number, number, number, number]);
  return [
    ...sides,
    ...sides.map(([a, b, c, d]) => [WIDE - a, b, WIDE - c, d] as [number, number, number, number]),
  ];
})();

/** Le pareti dello scarico, sotto le palette: di lì si esce solo in basso. */
const WALLS = [
  ...RAILS,
  ...[PIVOTS[0].x - 0.1, PIVOTS[1].x + 0.1].map((x) => [x, PIVOTS[0].y + 0.12, x, GONE - 1] as const),
];

export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Da quanto si muove appena: se resta appoggiata da qualche parte, il piano dà un colpetto. */
  idle: number;
}
export type Hit = { kind: 'bulb' | 'gear' | 'rail' | 'band' | 'flipper' | 'bar'; at: number; force: number };
export interface Table {
  level: Level;
  random: () => number;
  balls: Ball[];
  /** Le palline ancora nel tubo. */
  left: number;
  wait: number;
  time: number;
  angles: [number, number];
  turn: number;
  hits: number[];
  bulbs: { x: number; y: number }[];
}

export function setUp(level: Level, random: () => number): Table {
  return {
    level,
    random,
    balls: [],
    left: level.balls,
    wait: PAUSE,
    time: 0,
    angles: [FLIPPER.rest, FLIPPER.rest],
    turn: 0.5,
    hits: level.bulbs.map(() => 0),
    bulbs: level.bulbs.map(({ x, y }) => ({ x, y })),
  };
}

export const lit = (table: Table) => table.level.bulbs.filter(({ need }, i) => table.hits[i]! >= need).length;
export const done = (table: Table) => lit(table) === table.level.bulbs.length;
export const lost = (table: Table) => !table.left && !table.balls.length;

/** L'angolo vero di una paletta: quella di destra è allo specchio. */
export const lean = (side: number, angle: number) => (side ? Math.PI - angle : angle);

/** Pallina contro un punto: torna la velocità d'urto, o 0. */
function touch(
  ball: Ball,
  px: number,
  py: number,
  reach: number,
  spring: number,
  mx = 0,
  my = 0,
  kick = 0,
): number {
  let nx = ball.x - px;
  let ny = ball.y - py;
  const far = Math.hypot(nx, ny) || 1e-6;
  if (far >= reach) return 0;
  nx /= far;
  ny /= far;
  ball.x = px + nx * reach;
  ball.y = py + ny * reach;
  const into = (ball.vx - mx) * nx + (ball.vy - my) * ny;
  if (into >= 0) return 0;
  const back = Math.max(-into * spring, kick);
  ball.vx += (back - into) * nx;
  ball.vy += (back - into) * ny;
  return -into;
}
const near = (x: number, y: number, x1: number, y1: number, x2: number, y2: number) => {
  const [dx, dy] = [x2 - x1, y2 - y1];
  return Math.min(1, Math.max(0, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
};

function move(table: Table, ball: Ball, spins: readonly [number, number], news: Hit[]): void {
  const { level } = table;
  ball.vy -= level.pull * STEP;
  const fast = Math.hypot(ball.vx, ball.vy);
  const slow = (fast > FASTEST ? FASTEST / fast : 1) * (1 - 0.06 * STEP);
  ball.vx *= slow;
  ball.vy *= slow;
  ball.x += ball.vx * STEP;
  ball.y += ball.vy * STEP;
  const tell = (kind: Hit['kind'], at: number, force: number) => {
    if (force > 1.2) news.push({ kind, at, force });
  };
  for (const [x1, y1, x2, y2] of WALLS) {
    const k = near(ball.x, ball.y, x1, y1, x2, y2);
    tell('rail', 0, touch(ball, x1 + (x2 - x1) * k, y1 + (y2 - y1) * k, BALL + 0.05, 0.45));
  }
  level.gears.forEach(([x, y], i) => tell('gear', i, touch(ball, x, y, BALL + GEAR, 0.6, 0, 0, 8.5)));
  table.bulbs.forEach(({ x, y }, i) => {
    const force = touch(ball, x, y, BALL + BULB, 0.6, 0, 0, 4.5);
    if (!force) return;
    if (table.hits[i]! < level.bulbs[i]!.need) table.hits[i]!++;
    news.push({ kind: 'bulb', at: i, force });
  });
  PIVOTS.forEach((pivot, side) => {
    const angle = lean(side, table.angles[side]!);
    const [tx, ty] = [pivot.x + Math.cos(angle) * FLIPPER.long, pivot.y + Math.sin(angle) * FLIPPER.long];
    const k = near(ball.x, ball.y, pivot.x, pivot.y, tx, ty);
    const [px, py] = [pivot.x + (tx - pivot.x) * k, pivot.y + (ty - pivot.y) * k];
    const spin = spins[side]! * (side ? -1 : 1);
    const force = touch(
      ball,
      px,
      py,
      BALL + FLIPPER.thick,
      0.3,
      -spin * (py - pivot.y),
      spin * (px - pivot.x),
    );
    tell('flipper', side, force);
  });
  if (level.bar) {
    const { x, y } = level.bar;
    const [cx, cy] = [Math.cos(table.turn) * BAR.half, Math.sin(table.turn) * BAR.half];
    const k = near(ball.x, ball.y, x - cx, y - cy, x + cx, y + cy);
    const [px, py] = [cx * (2 * k - 1), cy * (2 * k - 1)];
    const force = touch(ball, x + px, y + py, BALL + BAR.thick, 0.7, -BAR.speed * py, BAR.speed * px);
    tell('bar', 0, force);
  }
  if (level.band && ball.y < BAND + BALL && ball.vy < 0) {
    ball.y = BAND + BALL;
    tell('band', 0, 5);
    // L'elastico rilancia la pallina verso il centro del piano, mai diritta in mezzo per sempre.
    ball.vy = 9.2;
    ball.vx = (table.random() - 0.5) * 5;
  }
  ball.idle = Math.hypot(ball.vx, ball.vy) < 0.5 ? ball.idle + STEP : 0;
  if (ball.idle > 2.5) {
    ball.idle = 0;
    ball.vx += (table.random() - 0.5) * 6;
    ball.vy += 4;
  }
}

/** Manda avanti il piano. `up`: le due palette, alzate o no. Torna ciò che è stato toccato. */
export function run(table: Table, up: readonly [boolean, boolean], delta: number, news: Hit[]): void {
  news.length = 0;
  const { level } = table;
  for (let left = Math.min(delta, 0.05); left > 0; left -= STEP) {
    table.time += STEP;
    table.turn += BAR.speed * STEP;
    level.bulbs.forEach(({ x, ride }, i) => {
      if (ride) table.bulbs[i]!.x = x + Math.sin(table.time * 0.7) * ride;
    });
    const spins: [number, number] = [0, 0];
    for (const side of [0, 1] as const) {
      const before = table.angles[side];
      const wanted = up[side] ? FLIPPER.up : FLIPPER.rest;
      const most = FLIPPER.speed * STEP;
      table.angles[side] += Math.max(-most, Math.min(most, wanted - before));
      spins[side] = (table.angles[side] - before) / STEP;
    }
    for (const ball of table.balls) move(table, ball, spins, news);
    for (let i = table.balls.length - 1; i >= 0; i--) if (table.balls[i]!.y < GONE) table.balls.splice(i, 1);
    if (table.balls.length < level.together && table.left && !done(table)) {
      table.wait -= STEP;
      if (table.wait <= 0) {
        table.wait = PAUSE;
        if (level.balls < 99) table.left--;
        const toward = table.random() < 0.5 ? -1 : 1;
        table.balls.push({
          x: WIDE / 2 + toward * 0.3,
          y: LONG - 0.5,
          vx: toward * (1.5 + table.random() * 3.5),
          vy: 0,
          idle: 0,
        });
      }
    }
  }
}
