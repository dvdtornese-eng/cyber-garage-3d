// Quali stanze si vedono: quella della camera e quelle dietro i varchi inquadrati. Attraverso un varco si vede
// solo ciò che cade nel suo riquadro sullo schermo: le stanze in fila restringono la vista a ogni porta.

import { Box2, Box3, Frustum, Matrix4, Vector2, Vector3, Vector4, type PerspectiveCamera } from 'three';
import { DOOR_HEIGHT, type PlacedRoom } from '../../contracts';

/** Oltre i bordi del varco: la camera si muove dopo questo controllo. */
const MARGIN = 0.5;

/** `open`: se la stanza è già aperta; dietro una saracinesca non c'è niente da disegnare. */
export function createSight(rooms: readonly PlacedRoom[], open: (id: string) => boolean) {
  const links = new Map(
    rooms.map(({ id, min, max, openings }) => [
      id,
      openings.map(({ side, at, width, to }) => {
        const turned = side === 'east' || side === 'west';
        const wall = { north: min[1], south: max[1], west: min[0], east: max[0] }[side];
        const [x, z] = turned ? [wall, at] : [at, wall];
        const [w, d] = turned ? [MARGIN, width / 2 + MARGIN] : [width / 2 + MARGIN, MARGIN];
        // Quanto la camera sta dalla parte della stanza rispetto a questo muro.
        const inner = side === 'north' || side === 'west' ? 1 : -1;
        return {
          to,
          faces: (camera: Vector3) => ((turned ? camera.x : camera.z) - wall) * inner > 0,
          box: new Box3(new Vector3(x - w, 0, z - d), new Vector3(x + w, DOOR_HEIGHT + MARGIN, z + d)),
        };
      }),
    ]),
  );
  const matrix = new Matrix4();
  const frustum = new Frustum();
  const corner = new Vector4();
  const point = new Vector2();
  const SCREEN = new Box2(new Vector2(-1, -1), new Vector2(1, 1));
  // Un riquadro per ogni porta attraversata.
  const windows = rooms.map(() => new Box2());
  const seen = new Set<string>();

  /** La parte di schermo che il varco lascia vedere, dentro quella già ristretta dai varchi prima. */
  const narrow = ({ min, max }: Box3, before: Box2, out: Box2): boolean => {
    out.makeEmpty();
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? min.x : max.x, i & 2 ? min.y : max.y, i & 4 ? min.z : max.z, 1).applyMatrix4(matrix);
      // Un angolo dietro la camera: il varco è vicinissimo e non restringe niente.
      if (corner.w < 0.05) {
        out.copy(before);
        return true;
      }
      out.expandByPoint(point.set(corner.x / corner.w, corner.y / corner.w));
    }
    return !out.intersect(before).isEmpty();
  };
  // Le stanze formano un albero: a ognuna si arriva da una porta sola.
  const reach = (id: string, camera: Vector3, view: Box2, depth: number): void => {
    seen.add(id);
    const window = windows[depth]!;
    for (const link of links.get(id)!)
      // Un varco visto da dietro il suo muro è coperto dal muro.
      if (
        !seen.has(link.to) &&
        open(link.to) &&
        (depth === 0 || link.faces(camera)) &&
        frustum.intersectsBox(link.box) &&
        narrow(link.box, view, window)
      )
        reach(link.to, camera, window, depth + 1);
  };

  /** `null`: la camera è fuori da ogni stanza, quindi si mostrano tutte. */
  return (camera: PerspectiveCamera): ReadonlySet<string> | null => {
    const { x, z } = camera.position;
    const here = rooms.find(
      ({ min, max }) => x >= min[0] - 0.2 && x <= max[0] + 0.2 && z >= min[1] - 0.2 && z <= max[1] + 0.2,
    );
    if (!here) return null;
    camera.updateMatrixWorld();
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(matrix);
    seen.clear();
    reach(here.id, camera.position, SCREEN, 0);
    return seen;
  };
}
