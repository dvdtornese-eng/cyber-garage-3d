// Quali stanze si vedono: quella della camera e quelle dietro i varchi inquadrati. Attraverso un varco si vede
// solo ciò che cade fra i suoi due stipiti: le stanze in fila restringono la vista a ogni porta.

import { Box3, Frustum, Matrix4, Vector3, type PerspectiveCamera } from 'three';
import { DOOR_HEIGHT, type PlacedRoom } from '../../contracts';

/** Oltre i bordi del varco: la camera si muove dopo questo controllo. */
const MARGIN = 0.1;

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
  const forward = new Vector3();
  type Wedge = { from: number; to: number };
  const EVERYWHERE: Wedge = { from: -Infinity, to: Infinity };
  // Uno spicchio di orizzonte per ogni porta attraversata, in radianti attorno alla direzione della camera.
  const wedges = rooms.map((): Wedge => ({ from: 0, to: 0 }));
  /** Lo spicchio da cui si vede ogni stanza. */
  const views = new Map(rooms.map(({ id }): [string, Wedge] => [id, { ...EVERYWHERE }]));
  const scratch: Wedge = { from: 0, to: 0 };
  let eye: Vector3 | null = null;
  /** Stanze in vista e quanto è lontano il varco da cui le si vede. */
  const seen = new Map<string, number>();
  const wrap = (angle: number) => angle - Math.PI * 2 * Math.round(angle / (Math.PI * 2));

  /** Gli angoli che il varco lascia vedere, dentro quelli già ristretti dai varchi prima. */
  const narrow = ({ min, max }: Box3, { x, z }: Vector3, before: Wedge, out: Wedge): boolean => {
    out.from = before.from;
    out.to = before.to;
    // Dentro il varco non c'è niente che restringa.
    if (x > min.x && x < max.x && z > min.z && z < max.z) return true;
    const middle = Math.atan2((min.x + max.x) / 2 - x, (min.z + max.z) / 2 - z);
    const ahead = wrap(middle - Math.atan2(forward.x, forward.z));
    let [left, right] = [0, 0];
    for (let i = 0; i < 4; i++) {
      const side = wrap(Math.atan2((i & 1 ? min.x : max.x) - x, (i & 2 ? min.z : max.z) - z) - middle);
      left = Math.min(left, side);
      right = Math.max(right, side);
    }
    out.from = Math.max(out.from, ahead + left);
    out.to = Math.min(out.to, ahead + right);
    return out.from < out.to;
  };
  // Le stanze formano un albero: a ognuna si arriva da una porta sola.
  const reach = (id: string, camera: Vector3, view: Wedge, depth: number, far: number): void => {
    seen.set(id, far);
    Object.assign(views.get(id)!, view);
    const wedge = wedges[depth]!;
    for (const link of links.get(id)!)
      // Un varco visto da dietro il suo muro è coperto dal muro.
      if (
        !seen.has(link.to) &&
        open(link.to) &&
        (depth === 0 || link.faces(camera)) &&
        frustum.intersectsBox(link.box) &&
        narrow(link.box, camera, view, wedge)
      )
        reach(link.to, camera, wedge, depth + 1, link.box.distanceToPoint(camera));
  };

  /** `null`: la camera è fuori da ogni stanza, quindi si mostrano tutte. */
  const look = (camera: PerspectiveCamera): ReadonlyMap<string, number> | null => {
    const { x, z } = camera.position;
    const here = rooms.find(
      ({ min, max }) => x >= min[0] - 0.2 && x <= max[0] + 0.2 && z >= min[1] - 0.2 && z <= max[1] + 0.2,
    );
    eye = here ? camera.position : null;
    if (!here) return null;
    camera.updateMatrixWorld();
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(matrix);
    seen.clear();
    camera.getWorldDirection(forward);
    reach(here.id, camera.position, EVERYWHERE, 0, 0);
    return seen;
  };
  return {
    look,
    /** Se una cosa di quella stanza, in vista all'ultimo `look`, non è coperta dai muri attorno ai varchi. */
    through: (id: string, box: Box3): boolean => !eye || narrow(box, eye, views.get(id)!, scratch),
  };
}
