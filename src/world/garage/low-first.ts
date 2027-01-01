import { DoubleSide, Vector3, type BufferGeometry, type Material, type Mesh } from 'three';
import { appendIndices, coarse, longest, placed, type Range } from '../../rendering/coarse';
import type { View } from './kit';

/** Verso la camera della vista dall'alto (`src/player/overview.ts`): sta sempre a sud, inclinata di 1,02 radianti. */
const TOWARDS = new Vector3(0, Math.sin(1.02), Math.cos(1.02));
/** Coseno oltre il quale una faccia dà le spalle a quella camera da ogni punto dell'inquadratura. */
const AWAY = -0.75;
/** Lato più lungo di un dettaglio che con tutto il Garage in vista sta in meno di un pixel, in metri. */
const DETAIL = 0.03;

/** Lo stesso per una stanza lontana vista attraverso le porte, in metri. */
const SPECK = 0.015;

/** Superficie sotto la quale, con tutto il Garage in vista, un oggetto intero non vale il suo disegno, in metri quadri. */
const FAINT = 0.2;

/** Gli indici da disegnare per ogni modo di guardare la stanza. */
export type Shares = Record<View, Range>;

export interface LowFirst {
  shares: Shares;
  /** Prepara la versione più rada per quando si vede tutto il Garage. Costa qualche millisecondo: si fa a gioco avviato. */
  refine(): void;
}

const ALL: Range = [0, Infinity];

/** Con tutto il Garage in vista un pixel copre circa 6 cm. */
const CELL = 0.075;
/** E attraverso le porte, dalla stanza accanto alla più lontana. `distant` resta sotto gli strati del vaso stampato (2,8 cm). */
const DOOR_CELLS = { across: 0.015, distant: 0.018, remote: 0.06 };

/** I modelli restano in memoria fra una visita e l'altra: ogni geometria si riordina e si sfoltisce una volta sola. */
const known = new WeakMap<BufferGeometry, LowFirst>();

/**
 * Riordina i triangoli in modo che ogni vista ne disegni un tratto solo. In fila: nascosti dall'alto (tutti sopra `height`,
 * che lì è tagliato, o girati verso il pavimento), visibili, dettagli, puntini, puntini nascosti dall'alto.
 */
export function lowFirst(mesh: Mesh, height: number): LowFirst {
  const { geometry } = mesh;
  const done = known.get(geometry);
  if (done) return done;
  const { index } = geometry;
  if (!index)
    return {
      shares: { inside: ALL, across: ALL, distant: ALL, remote: ALL, near: ALL, far: ALL },
      refine: () => {},
    };
  mesh.updateWorldMatrix(true, false);
  const twoSided = (mesh.material as Material).side === DoubleSide;
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  const source = index.array.slice();
  const points = placed(geometry, mesh.matrixWorld);
  let area = 0;
  const rank = (i: number): 0 | 1 | 2 | 3 | 4 => {
    const [p, q, r] = [source[i]!, source[i + 1]!, source[i + 2]!];
    a.fromArray(points, p * 3);
    b.fromArray(points, q * 3);
    c.fromArray(points, r * 3);
    const side = Math.sqrt(longest(points, p, q, r));
    const low = Math.min(a.y, b.y, c.y) < height;
    const face = c.sub(b).cross(a.sub(b));
    const above = low && (twoSided || face.dot(TOWARDS) > AWAY * face.length());
    if (above) area += face.length() / 2;
    if (side < SPECK) return above ? 3 : 4;
    return above ? (side < DETAIL ? 2 : 1) : 0;
  };
  const groups: number[][] = [[], [], [], [], []];
  for (let i = 0; i < source.length; i += 3)
    groups[rank(i)]!.push(source[i]!, source[i + 1]!, source[i + 2]!);
  const starts: number[] = [];
  let at = 0;
  for (const group of groups) {
    starts.push(at);
    index.array.set(group, at);
    at += group.length;
  }
  index.needsUpdate = true;
  const [, visible, details, specks, hidden] = starts as [number, number, number, number, number];
  const seen: Range = [visible, area < FAINT ? 0 : details - visible];
  const shares: Shares = {
    inside: [0, source.length],
    across: [0, specks],
    distant: [0, details],
    remote: [0, details],
    near: [visible, hidden - visible],
    far: seen,
  };
  let refined = false;
  const result: LowFirst = {
    shares,
    refine() {
      if (!refined) {
        const whole = index.array.slice(0, specks);
        if (seen[1])
          shares.far = appendIndices(geometry, coarse(geometry, whole.slice(visible, details), CELL, points));
        for (const view of ['across', 'distant', 'remote'] as const) {
          const drawn = view === 'across' ? whole : whole.slice(0, details);
          shares[view] = appendIndices(geometry, coarse(geometry, drawn, DOOR_CELLS[view], points));
        }
      }
      refined = true;
    },
  };
  known.set(geometry, result);
  return result;
}
