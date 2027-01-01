// Sbroglia i cavi: un disegno che si può fare senza incroci, mescolato.
// Si costruisce dalla soluzione (punti a caso e cavi che non si toccano), poi i nodi si dispongono in cerchio.

export interface Point {
  x: number;
  y: number;
}
export type Edge = readonly [number, number];

export interface Tangle {
  /** Disposizione senza incroci, da cui il livello è nato. */
  solution: Point[];
  start: Point[];
  edges: Edge[];
}

/** Il campo è largo 1.6 e alto 1. */
export const FIELD = { width: 1.6, height: 1, margin: 0.07 } as const;
/** Quanto un cavo deve stare lontano dai nodi a cui non è attaccato, e i nodi fra loro. */
export const CLEARANCE = 0.06;

/** Numeri ripetibili (mulberry32). */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const side = (a: Point, b: Point, c: Point) =>
  Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));

/** Due cavi senza nodi in comune che si tagliano. */
export function cross(a: Point, b: Point, c: Point, d: Point): boolean {
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const k = length === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length));
  return Math.hypot(p.x - a.x - k * dx, p.y - a.y - k * dy);
}

/** Gli indici dei cavi che si incrociano, o che passano sopra un nodo non loro. */
export function tangled(points: readonly Point[], edges: readonly Edge[]): Set<number> {
  const bad = new Set<number>();
  edges.forEach(([a, b], i) => {
    for (let j = i + 1; j < edges.length; j++) {
      const [c, d] = edges[j]!;
      if (a === c || a === d || b === c || b === d) continue;
      if (cross(points[a]!, points[b]!, points[c]!, points[d]!)) bad.add(i).add(j);
    }
    points.forEach((p, n) => {
      if (n !== a && n !== b && distanceToSegment(p, points[a]!, points[b]!) < CLEARANCE) bad.add(i);
    });
  });
  return bad;
}

export function clampToField(p: Point): Point {
  const { width, height, margin } = FIELD;
  return {
    x: Math.max(margin, Math.min(width - margin, p.x)),
    y: Math.max(margin, Math.min(height - margin, p.y)),
  };
}

function spread(count: number, random: () => number): Point[] {
  const { width, height, margin } = FIELD;
  const points: Point[] = [];
  let apart = 0.34;
  while (points.length < count) {
    let placed = false;
    for (let attempt = 0; attempt < 60 && !placed; attempt++) {
      const p = {
        x: margin + random() * (width - 2 * margin),
        y: margin + random() * (height - 2 * margin),
      };
      if (points.every((q) => Math.hypot(p.x - q.x, p.y - q.y) >= apart)) {
        points.push(p);
        placed = true;
      }
    }
    if (!placed) apart *= 0.85;
  }
  return points;
}

export function createTangle(nodes: number, cables: number, seed: number): Tangle {
  const random = seeded(seed);
  const solution = spread(nodes, random);
  const pairs: Edge[] = [];
  for (let a = 0; a < nodes; a++) for (let b = a + 1; b < nodes; b++) pairs.push([a, b]);
  // Prima i cavi corti: così ne entrano tanti senza toccarsi.
  pairs.sort(
    (p, q) =>
      Math.hypot(solution[p[0]]!.x - solution[p[1]]!.x, solution[p[0]]!.y - solution[p[1]]!.y) -
      Math.hypot(solution[q[0]]!.x - solution[q[1]]!.x, solution[q[0]]!.y - solution[q[1]]!.y),
  );
  const edges: Edge[] = [];
  for (const pair of pairs) {
    if (edges.length === cables) break;
    if (tangled(solution, [...edges, pair]).size === 0) edges.push(pair);
  }
  // In cerchio, nell'ordine che intreccia di più fra alcuni tentativi.
  const circle = Array.from({ length: nodes }, (_, i) => {
    const angle = (i / nodes) * Math.PI * 2;
    return { x: FIELD.width / 2 + Math.cos(angle) * 0.6, y: FIELD.height / 2 + Math.sin(angle) * 0.4 };
  });
  let start = circle;
  let most = 0;
  for (let attempt = 0; attempt < 40; attempt++) {
    const order = circle.map((p) => ({ p, k: random() })).sort((a, b) => a.k - b.k);
    const mixed = order.map((item) => item.p);
    const count = tangled(mixed, edges).size;
    if (count > most) {
      most = count;
      start = mixed;
    }
  }
  return { solution, start, edges };
}
