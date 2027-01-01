// La lampada sul bordo del tavolo tondo, puntata verso la lavagna: compare dopo il giro del tavolo.

import { CylinderGeometry, Group, Quaternion, SphereGeometry, Vector3 } from 'three';
import { Batch, type Materials } from '../../kit';

const UP = new Vector3(0, 1, 0);
const STEEL = '#3a3f47';
const BRASS = '#c9a56a';

/** Costruita attorno al suo piede, con il fascio verso -x. */
export function createLamp(materials: Materials): Group {
  const body = new Batch();
  const light = new Batch();
  const rod = (from: Vector3, to: Vector3) => {
    const along = to.clone().sub(from);
    const geometry = new CylinderGeometry(0.01, 0.01, along.length(), 8);
    geometry.applyQuaternion(new Quaternion().setFromUnitVectors(UP, along.clone().normalize()));
    body.add(geometry, BRASS, [from.x + along.x / 2, from.y + along.y / 2, from.z + along.z / 2]);
  };
  body.cyl(0.075, 0.085, 0.025, STEEL, [0, 0.012, 0], undefined, 24);
  const elbow = new Vector3(0.08, 0.24, 0.05);
  const head = new Vector3(-0.06, 0.34, -0.05);
  rod(new Vector3(0, 0.02, 0), elbow);
  rod(elbow, head);
  const aim = new Vector3(-1, -0.15, -0.35).normalize();
  const turn = new Quaternion().setFromUnitVectors(UP, aim);
  const hood = new CylinderGeometry(0.075, 0.03, 0.11, 24, 1, false).applyQuaternion(turn);
  body.add(hood, STEEL, [head.x + aim.x * 0.02, head.y + aim.y * 0.02, head.z + aim.z * 0.02]);
  light.add(new SphereGeometry(0.035, 12, 10), '#ffe2ad', [
    head.x + aim.x * 0.08,
    head.y + aim.y * 0.08,
    head.z + aim.z * 0.08,
  ]);
  const group = new Group();
  group.add(body.mesh(materials.matte), light.mesh(materials.glow));
  return group;
}
