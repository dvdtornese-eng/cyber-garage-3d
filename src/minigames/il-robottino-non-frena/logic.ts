// Il pavimento appena lucidato: il robottino scivola dritto finché qualcosa lo ferma.

export type Way = 0 | 1 | 2 | 3;
/** Nell'ordine delle frecce: su, destra, giù, sinistra. */
export const STEPS: readonly (readonly [dx: number, dy: number])[] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

/**
 * Una riga per casella: `.` pavimento, `#` cassa, `o` tappeto (ferma), `/` e `\` sponde a 45 gradi (fanno girare),
 * `b` batteria da prendere passando, `S` partenza, `G` piazzola di ricarica: ci si deve fermare sopra.
 */
export type Room = readonly string[];

export interface Floor {
  wide: number;
  tall: number;
  tiles: readonly string[];
  start: number;
  goal: number;
  battery: number;
}

export function floorOf(room: Room): Floor {
  const tiles = room.join('').split('');
  return {
    wide: room[0]!.length,
    tall: room.length,
    tiles,
    start: tiles.indexOf('S'),
    goal: tiles.indexOf('G'),
    battery: tiles.indexOf('b'),
  };
}

/** La stanza allo specchio: di lato, di testa, o girata sull'altro lato. */
export function turned(room: Room, across: boolean, over: boolean): Room {
  const swap = (text: string) => text.replace(/[/\\]/g, (c) => (c === '/' ? '\\' : '/'));
  let out = [...room];
  if (across) out = out.map((row) => swap([...row].reverse().join('')));
  if (over) out = out.reverse().map(swap);
  return out;
}

export interface Slide {
  /** Le caselle attraversate, partenza compresa: l'ultima è dove si ferma. */
  path: number[];
  /** La direzione finale: le sponde la cambiano. */
  way: Way;
  battery: boolean;
  /** Che cosa l'ha fermato. */
  by: 'wall' | 'crate' | 'mat' | 'loop';
}

/** `/` scambia su con destra e giù con sinistra, `\` su con sinistra e giù con destra. */
const bounce = (tile: string, way: Way): Way =>
  tile === '/' ? ([1, 0, 3, 2] as const)[way] : ([3, 2, 1, 0] as const)[way];

export function slide(floor: Floor, from: number, way: Way, battery: boolean): Slide {
  const { wide, tall, tiles } = floor;
  const path = [from];
  let at = from;
  let now = way;
  let has = battery;
  for (let guard = 0; guard < wide * tall * 4; guard++) {
    const [dx, dy] = STEPS[now]!;
    const x = (at % wide) + dx;
    const y = Math.floor(at / wide) + dy;
    if (x < 0 || y < 0 || x >= wide || y >= tall) return { path, way: now, battery: has, by: 'wall' };
    const next = y * wide + x;
    const tile = tiles[next]!;
    if (tile === '#') return { path, way: now, battery: has, by: 'crate' };
    at = next;
    path.push(at);
    if (tile === 'b') has = true;
    if (tile === 'o') return { path, way: now, battery: has, by: 'mat' };
    if (tile === '/' || tile === '\\') now = bounce(tile, now);
  }
  return { path, way: now, battery: has, by: 'loop' };
}

export const docked = (floor: Floor, at: number, battery: boolean): boolean =>
  at === floor.goal && (battery || floor.battery < 0);

/** La strada più corta da qui, come elenco di direzioni; `null` = da qui non si arriva più. */
export function solve(floor: Floor, from = floor.start, battery = false): Way[] | null {
  const key = (at: number, has: boolean) => at * 2 + Number(has);
  const seen = new Map<number, { back: number; way: Way } | null>([[key(from, battery), null]]);
  const queue: [number, boolean][] = [[from, battery]];
  for (let i = 0; i < queue.length; i++) {
    const [at, has] = queue[i]!;
    if (docked(floor, at, has)) {
      const ways: Way[] = [];
      for (let k = key(at, has), step = seen.get(k); step; k = step.back, step = seen.get(k))
        ways.unshift(step.way);
      return ways;
    }
    for (const way of [0, 1, 2, 3] as const) {
      const move = slide(floor, at, way, has);
      const end = move.path.at(-1)!;
      const k = key(end, move.battery);
      if (move.by === 'loop' || end === at || seen.has(k)) continue;
      seen.set(k, { back: key(at, has), way });
      queue.push([end, move.battery]);
    }
  }
  return null;
}

/**
 * La strada vera del robottino, in caselle: dritto per i centri, ma accanto a una sponda taglia l'angolo e ci striscia
 * contro, senza entrarci dentro.
 */
export function track({ wide, tiles }: Floor, path: readonly number[]): [x: number, y: number][] {
  const out: [number, number][] = [];
  path.forEach((at, i) => {
    const [x, y] = [at % wide, Math.floor(at / wide)];
    const tile = tiles[at];
    if (i === 0 || i === path.length - 1 || (tile !== '/' && tile !== '\\')) return out.push([x, y]);
    for (const near of [path[i - 1]!, path[i + 1]!])
      out.push([(x + (near % wide)) / 2, (y + Math.floor(near / wide)) / 2]);
  });
  return out;
}

/** Tre stanze per livello. In nessuna c'è un vicolo cieco: da ogni punto si arriva ancora alla ricarica. */
export const ROOMS: readonly (readonly Room[])[] = [
  [
    ['.#.....', '.......', '.......', '.#....G', '..#S.##'],
    ['G......', '..#....', '.....#.', '.#...S.', '#....#.'],
    ['......G', '..#.#..', '...#...', '.#.S#..', '.......'],
  ],
  [
    ['...#...#', '........', '....#.#.', '...##S..', '#.G.....'],
    ['#.......', 'SG.....#', '.#......', '.#....#.', '....#..#'],
    ['#..G...S', '..#...#.', '.......#', '#.......', '....#..#'],
  ],
  [
    ['.###.#..', '.......o', '.#......', '........', 'o......G', '.##...S.'],
    ['.#.....#', '..#o....', '#.....#.', '.#......', '......#.', '.S.G..o.'],
    ['o....G..', 'o.....#.', '..#.....', '....##..', '........', '.#..##.S'],
  ],
  [
    ['...#.#...', 'S.#..#...', '.........', '.......\\\\', '..#../G..', '......##.'],
    ['../#.#...', 'G........', '.##.##...', '\\.\\......', '......#..', '.....S...'],
    ['#..G.....', '....#....', '../.#..#.', '....#....', '.........', '#..\\.#.S/'],
  ],
  [
    ['..b.G..#.', '...#.....', '..o..#...', 'o....##..', '.#...#..#', 'S........'],
    ['.#.......', '#.....#.S', '.b....Go.', '.##.#....', '....o....', '.#...#...'],
    ['..b...G..', '....#..#.', '#......#.', '...#..o..', '...#.#...', '.....#o.S'],
  ],
  [
    ['#.......b#', './.#..##..', '....#..#..', '......#..\\', '.o........', '#\\GS......'],
    ['.....S/o..', '...#..//..', '.....#.###', '..........', '#....#b...', '#G...#....'],
    ['.##\\..\\#.#', '..#......#', '..#...S...', '..........', '#.....o...', '.Gb.\\....#'],
  ],
];
