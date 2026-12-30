// Quali stanze si vedono: quella della camera e quelle dietro i varchi che entrano nell'inquadratura.

import { Box3, Frustum, Matrix4, Vector3, type PerspectiveCamera } from 'three';
import { DOOR_HEIGHT, type PlacedRoom } from '../../contracts';

/** Oltre i bordi del varco: la camera si muove dopo questo controllo. */
const MARGIN = 0.5;

export function createSight(rooms: readonly PlacedRoom[]) {
  const links = new Map(
    rooms.map(({ id, min, max, openings }) => [
      id,
      openings.map(({ side, at, width, to }) => {
        const turned = side === 'east' || side === 'west';
        const wall = { north: min[1], south: max[1], west: min[0], east: max[0] }[side];
        const [x, z] = turned ? [wall, at] : [at, wall];
        const [w, d] = turned ? [MARGIN, width / 2 + MARGIN] : [width / 2 + MARGIN, MARGIN];
        return {
          to,
          box: new Box3(new Vector3(x - w, 0, z - d), new Vector3(x + w, DOOR_HEIGHT + MARGIN, z + d)),
        };
      }),
    ]),
  );
  const frustum = new Frustum();
  const matrix = new Matrix4();
  const seen = new Set<string>();
  const reach = (id: string): void => {
    seen.add(id);
    for (const link of links.get(id)!)
      if (!seen.has(link.to) && frustum.intersectsBox(link.box)) reach(link.to);
  };

  /** `null`: la camera è fuori da ogni stanza, quindi si mostrano tutte. */
  return (camera: PerspectiveCamera): ReadonlySet<string> | null => {
    const { x, z } = camera.position;
    const here = rooms.find(
      ({ min, max }) => x >= min[0] - 0.2 && x <= max[0] + 0.2 && z >= min[1] - 0.2 && z <= max[1] + 0.2,
    );
    if (!here) return null;
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(
      matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    seen.clear();
    reach(here.id);
    return seen;
  };
}
