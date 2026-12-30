/**
 * Percorsi a piedi per giocatore e personaggi: griglia calcolata dagli ostacoli dell'area, A* e traiettoria
 * smussata. Logica pura, senza librerie e senza grafica.
 */
import type { AreaDefinition, Collider, Id } from '../contracts';
import { distanceTo, type Waypoint } from './geometry';

export type { Waypoint } from './geometry';
export { follow, type Mover, type Travel } from './follow';

/** Poco più del raggio del giocatore (0,35 m): chi segue il percorso non striscia sugli ostacoli. */
export const CLEARANCE = 0.4;
/** Un varco largo almeno `2 × CLEARANCE + CELL` (1,05 m) si attraversa sempre. */
const CELL = 0.25;
/** Quanto si arrotonda una svolta, in metri. */
const CORNER = 0.5;

export interface Route {
  /** Tappe da raggiungere in ordine; la partenza non è compresa. */
  points: Waypoint[];
  /** Falso: la meta non si raggiunge e il percorso si ferma nel punto raggiungibile più vicino. */
  complete: boolean;
}

export interface Navigator {
  findPath(from: Waypoint, to: Waypoint): Route;
  /** Vero se ci si può stare. */
  isFree(point: Waypoint): boolean;
  /**
   * Aggiunge o sostituisce un ostacolo che cambia (una porta chiusa); `null` lo toglie (porta aperta).
   * `version` cambia: chi sta camminando richiede il percorso.
   */
  setObstacle(id: Id, collider: Collider | null): void;
  readonly version: number;
}

export function createNavigator(
  area: Pick<AreaDefinition, 'bounds' | 'colliders'>,
  { radius = CLEARANCE, cell = CELL }: { radius?: number; cell?: number } = {},
): Navigator {
  const { min, max } = area.bounds;
  const cols = Math.ceil((max[0] - min[0]) / cell);
  const rows = Math.ceil((max[1] - min[1]) / cell);
  const size = cols * rows;
  const blocked = new Uint8Array(size);
  const cost = new Float64Array(size);
  const parent = new Int32Array(size);
  const done = new Uint8Array(size);
  const doors = new Map<Id, Collider>();
  let version = 0;
  let built = -1;

  const xOf = (i: number) => min[0] + ((i % cols) + 0.5) * cell;
  const zOf = (i: number) => min[1] + (Math.floor(i / cols) + 0.5) * cell;
  const center = (i: number): Waypoint => ({ x: xOf(i), z: zOf(i) });
  const cellAt = ({ x, z }: Waypoint) =>
    Math.min(rows - 1, Math.max(0, Math.floor((z - min[1]) / cell))) * cols +
    Math.min(cols - 1, Math.max(0, Math.floor((x - min[0]) / cell)));

  const inside = ({ x, z }: Waypoint) =>
    x >= min[0] + radius && x <= max[0] - radius && z >= min[1] + radius && z <= max[1] - radius;
  const obstacles = () => [...area.colliders, ...doors.values()];
  let solid = obstacles();

  /** Il tratto resta tutto dentro i confini e lontano dagli ostacoli. */
  const clear = (a: Waypoint, b: Waypoint) =>
    inside(a) && inside(b) && solid.every((c) => distanceTo(c, a, b) >= radius - 1e-6);

  const build = () => {
    if (built === version) return;
    built = version;
    solid = obstacles();
    for (let i = 0; i < size; i++) blocked[i] = inside(center(i)) ? 0 : 1;
    for (const collider of solid) {
      // Solo le celle intorno all'ostacolo.
      const reach =
        radius +
        (collider.kind === 'circle' ? collider.radius : Math.hypot(collider.size[0], collider.size[1]) / 2);
      const first = cellAt({ x: collider.center[0] - reach, z: collider.center[1] - reach });
      const last = cellAt({ x: collider.center[0] + reach, z: collider.center[1] + reach });
      for (let row = Math.floor(first / cols); row <= Math.floor(last / cols); row++)
        for (let col = first % cols; col <= last % cols; col++) {
          const i = row * cols + col;
          if (!blocked[i] && distanceTo(collider, center(i)) < radius) blocked[i] = 1;
        }
    }
  };

  /** La cella libera più vicina a `point`; a parità, quella verso `toward`. -1 se non ce n'è. */
  const nearest = (point: Waypoint, toward: Waypoint = point) => {
    let best = -1;
    let score = Infinity;
    for (let i = 0; i < size; i++) {
      if (blocked[i]) continue;
      const x = xOf(i);
      const z = zOf(i);
      const value = Math.hypot(x - point.x, z - point.z) + 0.01 * Math.hypot(x - toward.x, z - toward.z);
      if (value < score) {
        score = value;
        best = i;
      }
    }
    return best;
  };

  /** A* a otto direzioni. Se `goal` non si raggiunge, torna la cella esplorata più vicina a `target`. */
  const search = (start: number, goal: number, target: Waypoint) => {
    cost.fill(Infinity);
    done.fill(0);
    cost[start] = 0;
    parent[start] = -1;
    const open: [priority: number, index: number][] = [];
    const push = (priority: number, index: number) => {
      let at = open.push([priority, index]) - 1;
      while (at > 0) {
        const up = (at - 1) >> 1;
        if (open[up]![0] <= priority) break;
        open[at] = open[up]!;
        at = up;
      }
      open[at] = [priority, index];
    };
    const pop = () => {
      const top = open[0]![1];
      const last = open.pop()!;
      if (open.length) {
        let at = 0;
        for (;;) {
          let child = at * 2 + 1;
          if (child >= open.length) break;
          if (child + 1 < open.length && open[child + 1]![0] < open[child]![0]) child++;
          if (open[child]![0] >= last[0]) break;
          open[at] = open[child]!;
          at = child;
        }
        open[at] = last;
      }
      return top;
    };
    const estimate = (i: number) => {
      const dx = Math.abs((i % cols) - (goal % cols));
      const dz = Math.abs(Math.floor(i / cols) - Math.floor(goal / cols));
      return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
    };

    let closest = start;
    let gap = Infinity;
    push(estimate(start), start);
    while (open.length) {
      const current = pop();
      if (done[current]) continue;
      done[current] = 1;
      if (current === goal) return { end: goal, reached: true };
      const distance = Math.hypot(xOf(current) - target.x, zOf(current) - target.z);
      if (distance < gap) {
        gap = distance;
        closest = current;
      }
      const col = current % cols;
      const row = Math.floor(current / cols);
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dz) continue;
          if (col + dx < 0 || col + dx >= cols || row + dz < 0 || row + dz >= rows) continue;
          const next = current + dz * cols + dx;
          if (blocked[next] || done[next]) continue;
          // In diagonale non si taglia lo spigolo di un ostacolo.
          if (dx && dz && (blocked[current + dx] || blocked[current + dz * cols])) continue;
          const value = cost[current]! + (dx && dz ? Math.SQRT2 : 1);
          if (value >= cost[next]!) continue;
          cost[next] = value;
          parent[next] = current;
          push(value + estimate(next), next);
        }
    }
    return { end: closest, reached: false };
  };

  /** Tiene solo le tappe necessarie: da ogni punto si va al più lontano che si vede. */
  const straighten = (path: Waypoint[]) => {
    const kept = [path[0]!];
    for (let anchor = 0; anchor < path.length - 1;) {
      let next = anchor + 1;
      while (next + 1 < path.length && clear(path[anchor]!, path[next + 1]!)) next++;
      kept.push(path[next]!);
      anchor = next;
    }
    return kept;
  };

  /** Sostituisce ogni svolta con una curva, dove la curva non tocca niente. */
  const round = (path: Waypoint[]) => {
    const points: Waypoint[] = [];
    for (let i = 1; i < path.length - 1; i++) {
      const [before, corner, after] = [path[i - 1]!, path[i]!, path[i + 1]!];
      const back = Math.hypot(before.x - corner.x, before.z - corner.z);
      const ahead = Math.hypot(after.x - corner.x, after.z - corner.z);
      let curve: Waypoint[] = [corner];
      for (const cut of [CORNER, CORNER / 2]) {
        const a = Math.min(cut, back / 2) / (back || 1);
        const b = Math.min(cut, ahead / 2) / (ahead || 1);
        const enter = { x: corner.x + (before.x - corner.x) * a, z: corner.z + (before.z - corner.z) * a };
        const leave = { x: corner.x + (after.x - corner.x) * b, z: corner.z + (after.z - corner.z) * b };
        const samples = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
          x: (1 - t) ** 2 * enter.x + 2 * t * (1 - t) * corner.x + t ** 2 * leave.x,
          z: (1 - t) ** 2 * enter.z + 2 * t * (1 - t) * corner.z + t ** 2 * leave.z,
        }));
        if (samples.every((p, k) => k === 0 || clear(samples[k - 1]!, p))) {
          curve = samples;
          break;
        }
      }
      points.push(...curve);
    }
    points.push(path[path.length - 1]!);
    return points;
  };

  return {
    get version() {
      return version;
    },
    setObstacle(id, collider) {
      if (collider) doors.set(id, collider);
      else if (!doors.delete(id)) return;
      version++;
    },
    isFree(point) {
      build();
      return clear(point, point);
    },
    findPath(from, to) {
      build();
      // Chi è appoggiato a un muro può stare in una cella chiusa: parte da quella libera accanto.
      const start = blocked[cellAt(from)] ? nearest(from) : cellAt(from);
      if (start < 0) return { points: [], complete: false };
      const free = clear(to, to);
      const goal = free && !blocked[cellAt(to)] ? cellAt(to) : nearest(to, from);
      const { end, reached } = search(start, goal, to);
      const cells: Waypoint[] = [];
      for (let i = end; i >= 0; i = parent[i]!) cells.push(center(i));
      cells.reverse();
      if (reached && free) cells.push({ x: to.x, z: to.z });
      const points = round(straighten([{ x: from.x, z: from.z }, ...cells]));
      return { points, complete: reached && free };
    },
  };
}
