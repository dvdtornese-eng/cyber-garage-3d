// La pista elettrica: una macchinina nella sua guida. Chi gioca dà solo la corrente; nelle curve troppa la fa uscire.
// Le misure sono in decimetri, con il centro della pista in mezzo.

export interface Zone {
  /** Da dove a dove, in frazioni di giro (lungo la mezzeria). */
  from: number;
  to: number;
}
export interface Level {
  /** I punti che tirano la mezzeria: il giro è una curva morbida che passa lì vicino. */
  points: readonly (readonly [number, number])[];
  laps: number;
  /** La velocità dell'avversario, come parte di quella migliore possibile. 0: si corre da soli. */
  rival: number;
  puddle?: Zone;
  /** Il ponte: dove comincia a salire, dove è in cima, dove riscende, dove è di nuovo a terra. */
  bridge?: readonly [number, number, number, number];
  night?: boolean;
}

export const TOP = 15;
const PUSH = 17;
const BRAKE = 13;
const GRIP = 17;
const WET = 0.5;
const PULL = 30;
/** Quanto è alto il ponte, e quanto sono distanti le due guide dalla mezzeria. */
export const TALL = 1.5;
export const LANE = 0.66;
/** Quanto resta fermo chi esce di pista. */
export const AWAY = 1.5;
export const COUNT = 2.4;
const SAMPLES = 480;

export const LEVELS: readonly Level[] = [
  {
    points: [
      [-8, 4.6],
      [0, 5],
      [8, 4.6],
      [11, 0],
      [8, -4.6],
      [0, -5],
      [-8, -4.6],
      [-11, 0],
    ],
    laps: 2,
    rival: 0,
  },
  {
    points: [
      [-8, 5],
      [1, 5.4],
      [10, 5],
      [11.5, 1],
      [7, -0.4],
      [6.5, -4.4],
      [1, -5.4],
      [-7, -5],
      [-11.5, -2],
      [-11, 3],
    ],
    laps: 3,
    rival: 0.62,
  },
  {
    points: [
      [-9, 5.2],
      [-3, 5.4],
      [-0.5, 1.4],
      [3.5, 1],
      [5, 5.2],
      [10.5, 5],
      [11.5, -1],
      [8, -5.2],
      [0, -5.2],
      [-8, -5.2],
      [-11.5, 0],
    ],
    laps: 4,
    rival: 0.66,
  },
  {
    points: [
      [-9, 5],
      [0, 5.4],
      [9, 5],
      [11.5, 0.5],
      [8, -4.8],
      [3, -4.8],
      [1, -0.6],
      [-3, -0.6],
      [-5, -4.8],
      [-10, -4.8],
      [-11.5, 0.5],
    ],
    laps: 4,
    rival: 0.67,
    puddle: { from: 0.1, to: 0.22 },
  },
  {
    points: [
      [-11.5, 2],
      [-8, 5.2],
      [-3, 3],
      [3, -3],
      [8, -5.2],
      [11.5, -2],
      [11.5, 2],
      [8, 5.2],
      [3, 3],
      [-3, -3],
      [-8, -5.2],
      [-11.5, -2],
    ],
    laps: 4,
    rival: 0.66,
    bridge: [0.06, 0.165, 0.295, 0.4],
  },
  {
    points: [
      [-11.5, 2],
      [-8, 5.2],
      [-3, 3],
      [3, -3],
      [6.5, -5.2],
      [10, -4.4],
      [8.6, -0.4],
      [11.5, 2.4],
      [8, 5.2],
      [3, 3],
      [-3, -3],
      [-8, -5.2],
      [-11.5, -2],
    ],
    laps: 4,
    rival: 0.68,
    bridge: [0.05, 0.15, 0.275, 0.375],
    puddle: { from: 0.78, to: 0.88 },
    night: true,
  },
];

export interface Spot {
  x: number;
  z: number;
  /** La direzione di marcia. */
  dx: number;
  dz: number;
  high: number;
}
export interface Lane {
  long: number;
  /** La strada percorsa a ogni campione. */
  way: Float32Array;
  spots: Spot[];
  /** Quanto stringe la curva, e quanto si tiene lì. */
  bend: Float32Array;
  grip: Float32Array;
  slope: Float32Array;
}

/** La gobba del ponte, da 0 a 1: sale e scende senza spigoli. */
function hump(bridge: Level['bridge'], k: number): number {
  if (!bridge) return 0;
  const [from, top, edge, to] = bridge;
  const part = Math.max(0, Math.min(1, (k - from) / (top - from), (to - k) / (to - edge)));
  return part * part * (3 - 2 * part);
}

/** Una linea del giro, spostata di `aside` dalla mezzeria (positivo: a destra di chi corre). */
export function trace(level: Level, aside: number, samples = SAMPLES): Lane {
  const { points } = level;
  const n = points.length;
  const spots: Spot[] = [];
  for (let i = 0; i < samples; i++) {
    const at = (i / samples) * n;
    const k = Math.floor(at);
    const u = at - k;
    const four = [0, 1, 2, 3].map((j) => points[(k + j + n - 1) % n]!);
    // B-spline cubica: curve senza spigoli, e la stretta cambia poco a poco come in una pista vera.
    const w = [(1 - u) ** 3, 3 * u ** 3 - 6 * u ** 2 + 4, -3 * u ** 3 + 3 * u ** 2 + 3 * u + 1, u ** 3];
    const d = [-((1 - u) ** 2), 3 * u ** 2 - 4 * u, -3 * u ** 2 + 2 * u + 1, u ** 2];
    let [x, z, dx, dz] = [0, 0, 0, 0];
    four.forEach((point, j) => {
      x += (point[0] * w[j]!) / 6;
      z -= (point[1] * w[j]!) / 6;
      dx += point[0] * d[j]!;
      dz -= point[1] * d[j]!;
    });
    const far = Math.hypot(dx, dz);
    dx /= far;
    dz /= far;
    spots.push({
      x: x - dz * aside,
      z: z + dx * aside,
      dx,
      dz,
      high: hump(level.bridge, i / samples) * TALL,
    });
  }
  const way = new Float32Array(samples + 1);
  for (let i = 0; i < samples; i++) {
    const [a, b] = [spots[i]!, spots[(i + 1) % samples]!];
    way[i + 1] = way[i]! + Math.hypot(b.x - a.x, b.z - a.z);
  }
  const bend = new Float32Array(samples);
  const grip = new Float32Array(samples);
  const slope = new Float32Array(samples);
  for (let i = 0; i < samples; i++) {
    const [a, b] = [spots[(i + samples - 2) % samples]!, spots[(i + 2) % samples]!];
    const step = Math.hypot(b.x - a.x, b.z - a.z);
    const turn = Math.atan2(a.dx * b.dz - a.dz * b.dx, a.dx * b.dx + a.dz * b.dz);
    bend[i] = turn / step;
    slope[i] = (b.high - a.high) / step;
    const { puddle } = level;
    const k = i / samples;
    grip[i] = GRIP * (puddle && k > puddle.from && k < puddle.to ? WET : 1);
  }
  return { long: way[samples]!, way, spots, bend, grip, slope };
}

/** Il campione a cui si è dopo `run` decimetri, con la parte che manca al prossimo. */
export function find(lane: Lane, run: number): [number, number] {
  const samples = lane.spots.length;
  const s = ((run % lane.long) + lane.long) % lane.long;
  let [low, high] = [0, samples];
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (lane.way[middle]! <= s) low = middle;
    else high = middle;
  }
  return [low % samples, (s - lane.way[low]!) / (lane.way[low + 1]! - lane.way[low]! || 1)];
}
export function spotAt(lane: Lane, run: number, into: Spot): Spot {
  const [i, k] = find(lane, run);
  const [a, b] = [lane.spots[i]!, lane.spots[(i + 1) % lane.spots.length]!];
  for (const key of ['x', 'z', 'dx', 'dz', 'high'] as const) into[key] = a[key] + (b[key] - a[key]) * k;
  return into;
}

export interface Car {
  lane: Lane;
  run: number;
  speed: number;
  /** Quanto sta scivolando, da 0 a 1: a 1 esce. */
  slide: number;
  /** Quanto tira la curva rispetto a quanto si tiene: sopra 1 scivola. */
  strain: number;
  /** Il verso della curva, per dire da che parte scodinzola. */
  side: number;
  /** Da quanto è fuori pista; 0: è in pista. */
  out: number;
}
export interface Race {
  level: Level;
  me: Car;
  rival: Car | null;
  /** La velocità che l'avversario tiene in ogni punto. */
  pace: Float32Array;
  /** Prima del via. */
  count: number;
  time: number;
  falls: number;
}

const ready = (lane: Lane): Car => ({ lane, run: 0, speed: 0, slide: 0, strain: 0, side: 0, out: 0 });

/** La velocità giusta in ogni punto: quella delle curve, e prima quanto basta per arrivarci frenando. */
export function best(lane: Lane): Float32Array {
  const samples = lane.spots.length;
  const pace = new Float32Array(samples);
  for (let i = 0; i < samples; i++)
    pace[i] = Math.min(TOP * 0.92, Math.sqrt(lane.grip[i]! / (Math.abs(lane.bend[i]!) + 1e-4)));
  for (let turn = 0; turn < 2; turn++)
    for (let i = samples - 1; i >= 0; i--) {
      const step = lane.way[i + 1]! - lane.way[i]!;
      pace[i] = Math.min(pace[i]!, Math.sqrt(pace[(i + 1) % samples]! ** 2 + 2 * BRAKE * 0.8 * step));
    }
  return pace;
}

export function lineUp(level: Level): Race {
  const other = trace(level, -LANE);
  return {
    level,
    me: ready(trace(level, LANE)),
    rival: level.rival ? ready(other) : null,
    pace: best(other),
    count: COUNT,
    time: 0,
    falls: 0,
  };
}

export const laps = (car: Car) => car.run / car.lane.long;
export const over = ({ me, rival, level }: Race) =>
  laps(me) >= level.laps || (!!rival && laps(rival) >= level.laps);
/** Si vince arrivando primi. Da soli basta arrivare. */
export const won = ({ me, rival }: Race) => !rival || laps(me) >= laps(rival);

/** Manda avanti la corsa. Torna vero nel momento in cui si esce di pista. */
export function drive(race: Race, power: boolean, delta: number): boolean {
  if (race.count > 0) {
    race.count -= delta;
    return false;
  }
  race.time += delta;
  const { me, rival, level } = race;
  if (rival) {
    const [i] = find(rival.lane, rival.run);
    const wanted = race.pace[i]! * level.rival;
    rival.speed += Math.max(-BRAKE * delta, Math.min(PUSH * 0.7 * delta, wanted - rival.speed));
    rival.run += rival.speed * delta;
    rival.side = Math.sign(rival.lane.bend[i]!);
    rival.strain = (rival.speed ** 2 * Math.abs(rival.lane.bend[i]!)) / rival.lane.grip[i]!;
  }
  if (me.out) {
    me.out += delta;
    if (me.out > AWAY) Object.assign(me, { out: 0, speed: 0, slide: 0, strain: 0 });
    return false;
  }
  const [i] = find(me.lane, me.run);
  me.speed += (power ? PUSH * (1 - me.speed / TOP) : -BRAKE) * delta - me.lane.slope[i]! * PULL * delta * 0.5;
  me.speed = Math.max(power ? 0.6 : 0, me.speed);
  me.run += me.speed * delta;
  const bend = me.lane.bend[i]!;
  if (Math.abs(bend) > 0.02) me.side = Math.sign(bend);
  me.strain = (me.speed ** 2 * Math.abs(bend)) / me.lane.grip[i]!;
  me.slide = Math.max(0, me.slide + (me.strain > 1 ? (me.strain - 0.85) * 5.5 : -3.5) * delta);
  if (me.slide < 1) return false;
  me.out = 1e-4;
  race.falls++;
  return true;
}
