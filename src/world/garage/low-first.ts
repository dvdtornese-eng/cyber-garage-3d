import { DoubleSide, Vector3, type Material, type Mesh } from 'three';

/** Verso la camera della vista dall'alto (`src/player/overview.ts`): sta sempre a sud, inclinata di 1,02 radianti. */
const TOWARDS = new Vector3(0, Math.sin(1.02), Math.cos(1.02));
/** Coseno oltre il quale una faccia dà le spalle a quella camera da ogni punto dell'inquadratura. */
const AWAY = -0.75;
/** Lato più lungo di un dettaglio che con tutto il Garage in vista sta in meno di un pixel, in metri. */
const DETAIL = 0.03;

export interface Shares {
  /** Indici che bastano con tutta la pianta in vista. */
  far: number;
  /** Indici che servono avvicinandosi: anche i dettagli. */
  near: number;
}

/**
 * Riordina i triangoli: prima quelli che dall'alto si possono vedere, con i dettagli in fondo; poi quelli tutti sopra
 * `height`, che lì sono tagliati, e quelli girati verso il pavimento.
 */
export function lowFirst(mesh: Mesh, height: number): Shares {
  const { index, attributes } = mesh.geometry;
  if (!index) return { far: Infinity, near: Infinity };
  mesh.updateWorldMatrix(true, false);
  const twoSided = (mesh.material as Material).side === DoubleSide;
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  const source = index.array.slice();
  const position = attributes.position!;
  /** 0 visibile, 1 dettaglio visibile, 2 mai visibile dall'alto. */
  const rank = (i: number): 0 | 1 | 2 => {
    a.fromBufferAttribute(position, source[i]!).applyMatrix4(mesh.matrixWorld);
    b.fromBufferAttribute(position, source[i + 1]!).applyMatrix4(mesh.matrixWorld);
    c.fromBufferAttribute(position, source[i + 2]!).applyMatrix4(mesh.matrixWorld);
    if (Math.min(a.y, b.y, c.y) >= height) return 2;
    const detail = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) < DETAIL;
    const seen = twoSided || c.sub(b).cross(a.sub(b)).normalize().dot(TOWARDS) > AWAY;
    return seen ? (detail ? 1 : 0) : 2;
  };
  const groups: [number[], number[], number[]] = [[], [], []];
  for (let i = 0; i < source.length; i += 3) groups[rank(i)].push(source[i]!, source[i + 1]!, source[i + 2]!);
  const [large, small, never] = groups;
  index.array.set(large);
  index.array.set(small, large.length);
  index.array.set(never, large.length + small.length);
  index.needsUpdate = true;
  return { far: large.length, near: large.length + small.length };
}
