// Ruote dentate su un pannello di ferro: hanno una calamita, quindi si posano dove si vuole e si agganciano ai denti
// vicini. Chi è toccato gira al contrario di chi lo spinge; una ruota più grande gira più piano.

/** Il pannello, in unità: una ruota piccola ha raggio 1. */
export const WIDE = 16;
export const TALL = 8;
/** Denti per ogni unità di raggio. */
export const TEETH = 8;
/** Il raggio dei bulloni che non si spostano. */
export const BOLT = 0.55;
/** Da quanto lontano la calamita aggancia i denti di una ruota, e da quanto quelli di due insieme. */
export const REACH = 0.95;
const BOTH = 1.5;
/** Una ruota lasciata sopra un'altra scivola accanto, se non deve fare più strada di così. */
const SLIDE = 2.6;
const TOUCH = 0.02;

/**
 * Una ruota ha due strati, dietro e davanti. Le semplici sono spesse: lo stesso raggio in tutti e due. La doppia è una
 * grande dietro e una piccola davanti, incollate. 0 = in quello strato non c'è niente.
 */
export type Radii = readonly [back: number, front: number];
export const KINDS = {
  small: [1, 1],
  medium: [2, 2],
  large: [3, 3],
  double: [3, 1],
} as const satisfies Record<string, Radii>;
export type Kind = keyof typeof KINDS;
export type Spot = readonly [x: number, y: number];

export interface Gear {
  at: Spot;
  radii: Radii;
}
export interface Goal extends Gear {
  /** 1 = lo stesso verso del motore, -1 = il contrario. */
  way: 1 | -1;
  /** Il carico pesante: qui si deve girare almeno tante volte più piano del motore. */
  slow?: number;
}
export interface Board {
  motor: Gear;
  goals: readonly Goal[];
  bolts: readonly Spot[];
  tray: readonly Kind[];
  /** Una soluzione, per la prova guidata e per chi resta fermo. */
  answer: readonly (readonly [Kind, number, number])[];
}

const gap = (a: Spot, b: Spot) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const LAYERS = [0, 1] as const;

/** Quanto distano due perni quando i denti si toccano in uno strato; 0 = lì non si toccano mai. */
const sumAt = (a: Radii, b: Radii, layer: 0 | 1) => (a[layer] && b[layer] ? a[layer] + b[layer] : 0);

/** Lo strato in cui due ruote si toccano, e se da qualche parte si coprono. */
export function contact(a: Gear, b: Gear): { mesh: 0 | 1 | null; clash: boolean } {
  const distance = gap(a.at, b.at);
  let mesh: 0 | 1 | null = null;
  let clash = distance < 1;
  for (const layer of LAYERS) {
    const sum = sumAt(a.radii, b.radii, layer);
    if (!sum) continue;
    if (Math.abs(distance - sum) < TOUCH) mesh ??= layer;
    else if (distance < sum) clash = true;
  }
  return { mesh, clash };
}

/** Ci sta? Dentro la cornice, senza coprire un'altra ruota o un bullone. */
export const fits = (gear: Gear, others: readonly Gear[], bolts: readonly Spot[]): boolean => {
  const radius = Math.max(...gear.radii);
  const [x, y] = gear.at;
  return (
    Math.min(x, y, WIDE - x, TALL - y) >= radius - TOUCH &&
    others.every((other) => !contact(gear, other).clash) &&
    bolts.every((bolt) => gap(gear.at, bolt) >= radius + BOLT)
  );
};

/**
 * Dove va davvero una ruota lasciata in `at`: se può toccare due ruote vicine le tocca tutte e due, altrimenti si
 * accosta alla più vicina, altrimenti resta lì. `null` = non ci sta.
 */
export function settle(at: Spot, radii: Radii, others: readonly Gear[], bolts: readonly Spot[]): Spot | null {
  const rings: { at: Spot; r: number; off: number }[] = [];
  for (const other of others)
    for (const layer of LAYERS) {
      const r = sumAt(radii, other.radii, layer);
      if (!r || rings.some((ring) => ring.at === other.at && ring.r === r)) continue;
      const off = Math.abs(gap(at, other.at) - r);
      if (off < SLIDE) rings.push({ at: other.at, r, off });
    }
  const radius = Math.max(...radii);
  const within = ([x, y]: Spot): Spot => [
    Math.min(WIDE - radius, Math.max(radius, x)),
    Math.min(TALL - radius, Math.max(radius, y)),
  ];
  const over = others.some((other) => contact({ at, radii }, other).clash);
  let best: Spot | null = null;
  let near = Infinity;
  const offer = (spot: Spot, limit: number, bonus: number) => {
    const far = gap(spot, at);
    if (far > limit || far - bonus >= near || !fits({ at: spot, radii }, others, bolts)) return;
    near = far - bonus;
    best = spot;
  };
  // Fra due ruote: i punti che toccano tutte e due. Valgono più di un contatto solo.
  for (let i = 0; i < rings.length; i++)
    for (let j = i + 1; j < rings.length; j++) {
      const a = rings[i]!;
      const b = rings[j]!;
      const d = gap(a.at, b.at);
      if (!d || d > a.r + b.r || d < Math.abs(a.r - b.r)) continue;
      const along = (a.r * a.r - b.r * b.r + d * d) / (2 * d);
      const up = Math.sqrt(Math.max(0, a.r * a.r - along * along));
      const ux = (b.at[0] - a.at[0]) / d;
      const uy = (b.at[1] - a.at[1]) / d;
      for (const side of [1, -1])
        offer(
          [a.at[0] + ux * along - uy * up * side, a.at[1] + uy * along + ux * up * side],
          over ? SLIDE : BOTH,
          BOTH,
        );
    }
  for (const ring of rings) {
    // Vicino al bordo ci si sposta lungo i denti finché si sta dentro.
    let spot = at;
    for (let i = 0; i < 6; i++) {
      const [x, y] = within(spot);
      const d = gap([x, y], ring.at) || 1;
      spot = [ring.at[0] + ((x - ring.at[0]) / d) * ring.r, ring.at[1] + ((y - ring.at[1]) / d) * ring.r];
    }
    offer(spot, gap(at, ring.at) < ring.r ? SLIDE : REACH, REACH);
  }
  offer(within(at), BOTH, 0);
  return best;
}

export interface Train {
  /** Giri di ogni ruota per un giro del motore, con il segno; 0 = ferma. */
  turns: number[];
  /** Da chi riceve il giro, e in quale strato. */
  from: ({ gear: number; layer: 0 | 1 } | null)[];
  /** L'ordine in cui si passano il giro, dal motore. */
  order: number[];
  /** Due ruote che si spingono una contro l'altra: si ferma tutto. */
  jam: readonly [number, number] | null;
}

/** Il giro passa di ruota in ruota, a partire dal motore (`gears[0]`). */
export function runTrain(gears: readonly Gear[]): Train {
  const turns = gears.map(() => 0);
  const from: Train['from'] = gears.map(() => null);
  const order = [0];
  let jam: Train['jam'] = null;
  turns[0] = 1;
  for (let i = 0; i < order.length; i++) {
    const pusher = order[i]!;
    gears.forEach((gear, to) => {
      if (to === pusher) return;
      const layer = contact(gears[pusher]!, gear).mesh;
      if (layer === null) return;
      const turn = (-turns[pusher]! * gears[pusher]!.radii[layer]) / gear.radii[layer];
      if (!turns[to]) {
        turns[to] = turn;
        from[to] = { gear: pusher, layer };
        order.push(to);
      } else if (Math.abs(turns[to]! - turn) > 1e-3) jam ??= [pusher, to];
    });
  }
  return { turns, from, order, jam };
}

/** Un carico: fermo, al contrario, troppo pesante per quel giro, o in salita. */
export type Load = 'still' | 'back' | 'heavy' | 'up';
export function loadOf({ way, slow }: Goal, turn: number): Load {
  if (!turn) return 'still';
  if (Math.sign(turn) !== way) return 'back';
  return slow && Math.abs(turn) * slow > 1.001 ? 'heavy' : 'up';
}

export const fixedOf = ({ motor, goals }: Board): Gear[] => [motor, ...goals];

export function judge(board: Board, placed: readonly Gear[]) {
  const train = runTrain([...fixedOf(board), ...placed]);
  const loads = board.goals.map((goal, i) => loadOf(goal, train.jam ? 0 : train.turns[i + 1]!));
  return { train, loads, done: !train.jam && loads.every((load) => load === 'up') };
}
