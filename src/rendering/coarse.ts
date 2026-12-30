import { BufferAttribute, Vector3, type BufferGeometry, type Matrix4 } from 'three';

export type Range = readonly [start: number, count: number];

/** Lato oltre il quale un triangolo resta com'è: strisce e aste sottili sparirebbero, in metri. */
const LONG = 0.25;
/** Quanto finemente si distinguono gli altri attributi: vertici di colore, verso o punto della foto diversi non si fondono. */
const STEPS: Readonly<Record<string, number>> = { normal: 1, color: 6, surface: 1, uv: 8, uv1: 8 };

/** I vertici messi al loro posto, tre numeri l'uno: chi li rilegge molte volte non rifà ogni volta il conto. */
export function placed(geometry: BufferGeometry, matrix?: Matrix4): Float32Array {
  const position = geometry.getAttribute('position');
  const points = new Float32Array(position.count * 3);
  const at = new Vector3();
  for (let i = 0; i < position.count; i++) {
    at.fromBufferAttribute(position, i);
    if (matrix) at.applyMatrix4(matrix);
    at.toArray(points, i * 3);
  }
  return points;
}

/** Il lato più lungo di un triangolo, al quadrato. */
export function longest(points: Float32Array, p: number, q: number, r: number): number {
  const side = (i: number, j: number) =>
    (points[i * 3]! - points[j * 3]!) ** 2 +
    (points[i * 3 + 1]! - points[j * 3 + 1]!) ** 2 +
    (points[i * 3 + 2]! - points[j * 3 + 2]!) ** 2;
  return Math.max(side(p, q), side(q, r), side(r, p));
}

/**
 * Gli stessi triangoli, più radi, per chi guarda da lontano: i vertici che cadono nello stesso cubetto di lato `cell`
 * diventano uno solo e i triangoli schiacciati spariscono. I vertici restano quelli della geometria.
 */
export function coarse(
  geometry: BufferGeometry,
  indices: ArrayLike<number>,
  cell: number,
  points = placed(geometry),
): number[] {
  const others = Object.entries(STEPS).flatMap(([name, steps]) => {
    const attribute = geometry.getAttribute(name);
    return attribute ? [{ attribute, steps }] : [];
  });
  const first = new Map<number, number>();
  const merged = new Int32Array(points.length / 3).fill(-1);
  // Due impronte da 26 bit in un numero solo: con i testi come chiavi si perderebbero decimi di secondo.
  let low = 0;
  let high = 0;
  const mix = (value: number) => {
    const whole = Math.round(value);
    low = Math.imul(low ^ whole, 0x01000193);
    high = Math.imul(high + whole, 0x5bd1e995) ^ (high >>> 15);
  };
  const merge = (i: number): number => {
    if (merged[i]! >= 0) return merged[i]!;
    low = 17;
    high = 31;
    for (let c = 0; c < 3; c++) mix(points[i * 3 + c]! / cell);
    for (const { attribute, steps } of others)
      for (let c = 0; c < attribute.itemSize; c++) mix(attribute.getComponent(i, c) * steps);
    const key = (low >>> 6) * 2 ** 26 + (high >>> 6);
    const vertex = first.get(key) ?? i;
    if (vertex === i) first.set(key, i);
    return (merged[i] = vertex);
  };
  const result: number[] = [];
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const [p, q, r] = [indices[i]!, indices[i + 1]!, indices[i + 2]!];
    if (longest(points, p, q, r) > LONG ** 2) {
      result.push(p, q, r);
      continue;
    }
    const [u, v, w] = [merge(p), merge(q), merge(r)];
    if (u !== v && v !== w && w !== u) result.push(u, v, w);
  }
  return result;
}

/** Aggiunge altri triangoli in coda agli indici: si disegnano solo chiedendo quel tratto con `setDrawRange`. */
export function appendIndices(geometry: BufferGeometry, extra: readonly number[]): Range {
  const { array } = geometry.index!;
  const longer = new (array.constructor as Uint32ArrayConstructor)(array.length + extra.length);
  longer.set(array);
  longer.set(extra, array.length);
  geometry.setIndex(new BufferAttribute(longer, 1));
  geometry.setDrawRange(0, array.length);
  return [array.length, extra.length];
}

const figures = new WeakMap<BufferGeometry, { near: Range; far: Range }>();
/** Cubetti nell'altezza di una persona: da lontano sono circa due pixel l'uno. */
const FIGURE = 45;

/** Una figura in versione intera e per chi la guarda da lontano. */
export function figureRanges(geometry: BufferGeometry): { near: Range; far: Range } | null {
  if (!geometry.index) return null;
  let ranges = figures.get(geometry);
  if (!ranges) {
    const near: Range = [0, geometry.index.count];
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    const height = Math.max(max.x - min.x, max.y - min.y, max.z - min.z);
    // Le parti piccole, come gli occhi, non hanno niente da togliere.
    const far =
      near[1] < 3000
        ? near
        : appendIndices(geometry, coarse(geometry, geometry.index.array, height / FIGURE));
    figures.set(geometry, (ranges = { near, far }));
  }
  return ranges;
}
