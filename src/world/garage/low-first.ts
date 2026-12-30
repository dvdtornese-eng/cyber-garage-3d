import { DoubleSide, Vector3, type Material, type Mesh } from 'three';

/** Verso la camera della vista dall'alto (`src/player/overview.ts`): sta sempre a sud, inclinata di 1,02 radianti. */
const TOWARDS = new Vector3(0, Math.sin(1.02), Math.cos(1.02));
/** Coseno oltre il quale una faccia dà le spalle a quella camera da ogni punto dell'inquadratura. */
const AWAY = -0.75;

/**
 * Riordina i triangoli: prima quelli che dall'alto si possono vedere, poi quelli tutti sopra `height`, che lì sono
 * tagliati, e quelli girati verso il pavimento. Restituisce quanti indici servono dall'alto.
 */
export function lowFirst(mesh: Mesh, height: number): number {
  const { index, attributes } = mesh.geometry;
  if (!index) return Infinity;
  mesh.updateWorldMatrix(true, false);
  const twoSided = (mesh.material as Material).side === DoubleSide;
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  const source = index.array.slice();
  const position = attributes.position!;
  const seen = (i: number): boolean => {
    a.fromBufferAttribute(position, source[i]!).applyMatrix4(mesh.matrixWorld);
    b.fromBufferAttribute(position, source[i + 1]!).applyMatrix4(mesh.matrixWorld);
    c.fromBufferAttribute(position, source[i + 2]!).applyMatrix4(mesh.matrixWorld);
    if (Math.min(a.y, b.y, c.y) >= height) return false;
    return twoSided || c.sub(b).cross(a.sub(b)).normalize().dot(TOWARDS) > AWAY;
  };
  const rest: number[] = [];
  let count = 0;
  for (let i = 0; i < source.length; i += 3) {
    if (seen(i)) for (let k = 0; k < 3; k++) index.array[count++] = source[i + k]!;
    else rest.push(source[i]!, source[i + 1]!, source[i + 2]!);
  }
  index.array.set(rest, count);
  index.needsUpdate = true;
  return count;
}
