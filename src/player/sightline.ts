import { InstancedMesh, Mesh, Raycaster, Vector3, type Camera, type Object3D } from 'three';
import type { Vec3 } from '../contracts';

/** Quanto spazio attorno al viso non conta: è la testa di chi parla. */
const HEAD_ROOM = 0.3;
const ray = new Raycaster();
const from = new Vector3();
const toward = new Vector3();

/** Si vede o non si vede: vetri, bagliori e ciò che è nascosto non coprono. */
function covers(node: Object3D, skip: Object3D): boolean {
  if (!(node instanceof Mesh) && !(node instanceof InstancedMesh)) return false;
  if ([node.material].flat().every((material) => material.transparent || !material.visible)) return false;
  for (let parent: Object3D | null = node; parent; parent = parent.parent)
    if (!parent.visible || parent === skip) return false;
  return true;
}

/** Vero se fra il viso (`eyes`) e la camera in `position` non c'è niente. `skip` non conta. */
export function clearSight(
  scene: Object3D,
  camera: Camera,
  eyes: Vec3,
  position: Vec3,
  skip: Object3D,
): boolean {
  from.set(...eyes);
  toward.set(...position).sub(from);
  const length = toward.length();
  ray.set(from, toward.divideScalar(length));
  ray.near = HEAD_ROOM;
  ray.far = length;
  ray.camera = camera;
  return !ray.intersectObject(scene, true).some((hit) => covers(hit.object, skip));
}
