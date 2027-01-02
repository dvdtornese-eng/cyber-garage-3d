import { BufferAttribute, BufferGeometry, Mesh, type InterleavedBufferAttribute } from 'three';
import { longest, placed } from '../../rendering/coarse';

/** Triangoli di un pezzo, al massimo. Più piccoli, i pezzi costerebbero più chiamate di disegno di quanto risparmiano. */
const MOST = 10_000;
/** Lato oltre il quale un triangolo sta nel pezzo che si vede da ogni parte, come pareti e pavimenti, in metri. */
const WIDE = 2;

/** Una parte dei triangoli di una geometria, con i soli vertici che usa. `names` è vuota (-1) prima e dopo. */
function part(source: BufferGeometry, triangles: ArrayLike<number>, names: Int32Array): BufferGeometry {
  const corners = source.index!.array;
  const index = new Uint32Array(triangles.length * 3);
  const kept: number[] = [];
  for (let i = 0; i < index.length; i++) {
    const corner = corners[triangles[Math.floor(i / 3)]! + (i % 3)]!;
    if (names[corner]! < 0) names[corner] = kept.push(corner) - 1;
    index[i] = names[corner]!;
  }
  for (const corner of kept) names[corner] = -1;
  const copy = (attribute: BufferAttribute | InterleavedBufferAttribute) => {
    const { array, itemSize, normalized } = attribute;
    const [stride, offset] = 'data' in attribute ? [attribute.data.stride, attribute.offset] : [itemSize, 0];
    const values = new (array.constructor as Float32ArrayConstructor)(kept.length * itemSize);
    for (let i = 0; i < values.length; i++)
      values[i] = array[kept[Math.floor(i / itemSize)]! * stride + offset + (i % itemSize)]!;
    return new BufferAttribute(values, itemSize, normalized);
  };
  const geometry = new BufferGeometry();
  for (const [name, attribute] of Object.entries(source.attributes))
    geometry.setAttribute(name, copy(attribute));
  geometry.setIndex(new BufferAttribute(index, 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/** Gli stessi triangoli in tante mesh quanti sono i gruppi, al posto di quella intera. */
function replace(mesh: Mesh, groups: readonly number[][]): Mesh[] {
  const names = new Int32Array(mesh.geometry.getAttribute('position').count).fill(-1);
  const parts = groups.map((triangles) => {
    const piece = mesh.clone(false);
    piece.geometry = part(mesh.geometry, triangles, names);
    return piece;
  });
  mesh.parent!.add(...parts);
  mesh.removeFromParent();
  return parts;
}

/**
 * Stacca dalla mesh un arredo che a un certo punto qualcuno porta via: i triangoli con i tre angoli lì dentro.
 * Restituisce ciò che resta e l'arredo, o `null` se lì dentro non c'è niente.
 */
export function detach(
  mesh: Mesh,
  inside: (x: number, y: number, z: number) => boolean,
): [rest: Mesh, away: Mesh] | null {
  const { geometry, parent } = mesh;
  const corners = geometry.index?.array;
  if (!parent || !corners) return null;
  mesh.updateWorldMatrix(true, false);
  const points = placed(geometry, mesh.matrixWorld);
  const isIn = (corner: number) =>
    inside(points[corner * 3]!, points[corner * 3 + 1]!, points[corner * 3 + 2]!);
  const rest: number[] = [];
  const away: number[] = [];
  for (let i = 0; i < corners.length; i += 3)
    (isIn(corners[i]!) && isIn(corners[i + 1]!) && isIn(corners[i + 2]!) ? away : rest).push(i);
  if (!away.length) return null;
  return replace(mesh, [rest, away]) as [Mesh, Mesh];
}

/**
 * Divide una mesh pesante in pezzi vicini fra loro, al suo posto nella scena: così di una stanza si disegna solo la
 * parte inquadrata, o quella che si vede da una porta. Una leggera resta intera.
 */
export function splitMesh(mesh: Mesh): Mesh[] {
  const { geometry, parent } = mesh;
  const corners = geometry.index?.array;
  if (!parent || !corners || corners.length / 3 <= MOST * 1.5) return [mesh];
  mesh.updateWorldMatrix(true, false);
  const points = placed(geometry, mesh.matrixWorld);
  const wide: number[] = [];
  const near: number[] = [];
  /** Tre volte il centro di ogni triangolo. */
  const middle = new Float32Array(corners.length);
  for (let i = 0; i < corners.length; i += 3) {
    const [p, q, r] = [corners[i]!, corners[i + 1]!, corners[i + 2]!];
    for (let axis = 0; axis < 3; axis++)
      middle[i + axis] = points[p * 3 + axis]! + points[q * 3 + axis]! + points[r * 3 + axis]!;
    (longest(points, p, q, r) > WIDE ** 2 ? wide : near).push(i);
  }
  const groups: number[][] = wide.length ? [wide] : [];
  /** In due lungo il lato più largo, finché ogni gruppo è abbastanza piccolo. */
  const divide = (triangles: number[]): void => {
    if (triangles.length <= MOST) {
      if (triangles.length) groups.push(triangles);
      return;
    }
    const low = [Infinity, 0, Infinity];
    const high = [-Infinity, 0, -Infinity];
    for (const i of triangles)
      for (const axis of [0, 2]) {
        low[axis] = Math.min(low[axis]!, middle[i + axis]!);
        high[axis] = Math.max(high[axis]!, middle[i + axis]!);
      }
    const axis = high[0]! - low[0]! > high[2]! - low[2]! ? 0 : 2;
    const half = triangles.reduce((sum, i) => sum + middle[i + axis]!, 0) / triangles.length;
    const first = triangles.filter((i) => middle[i + axis]! < half);
    // Tutti nello stesso punto: non c'è niente da dividere.
    if (!first.length) {
      groups.push(triangles);
      return;
    }
    divide(first);
    divide(triangles.filter((i) => middle[i + axis]! >= half));
  };
  divide(near);
  return replace(mesh, groups);
}
