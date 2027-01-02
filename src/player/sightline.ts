import {
  Box3,
  InstancedMesh,
  Matrix4,
  Mesh,
  Raycaster,
  SkinnedMesh,
  Sphere,
  Vector3,
  type Camera,
  type Object3D,
} from 'three';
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

/** Passo dei campioni sulle facce grandi, in metri: più fitto di una casella dell'inquadratura. */
const SPACING = 0.08;
/** Di quanto sopra e sotto il viso si cerca: più in là niente entra nell'inquadratura, pavimento compreso. */
const BAND = 0.9;
/** Un punto solo per ogni cubetto di questo lato. */
const CELL = 0.06;
const a = new Vector3();
const b = new Vector3();
const c = new Vector3();
const point = new Vector3();
const world = new Matrix4();
const one = new Matrix4();
const ball = new Sphere();
const reach = new Sphere();
const local = new Sphere();
const box = new Box3();

/**
 * Punti sparsi sulle superfici vicine a `center`, tre numeri l'uno: si raccolgono una volta, poi ogni
 * inquadratura si prova con questi senza più cercare nella scena. Le persone non contano.
 */
export function surfacesNear(scene: Object3D, center: Vec3, radius: number, skip: Object3D): number[] {
  const out: number[] = [];
  const middle = new Vector3(...center);
  const seen = new Set<number>();
  const keep = (v: Vector3) => {
    if (Math.abs(v.y - middle.y) > BAND || v.distanceToSquared(middle) >= radius * radius) return;
    const cell = (n: number) => Math.floor(n / CELL) & 1023;
    const key = cell(v.x) + 1024 * (cell(v.y) + 1024 * cell(v.z));
    if (seen.has(key)) return;
    seen.add(key);
    out.push(v.x, v.y, v.z);
  };
  scene.updateMatrixWorld();
  scene.traverse((node) => {
    if (!(node instanceof Mesh) || node instanceof SkinnedMesh || !covers(node, skip)) return;
    const position = node.geometry.getAttribute('position');
    const index = node.geometry.index;
    if (!position) return;
    if (!node.geometry.boundingSphere) node.geometry.computeBoundingSphere();
    const copies = node instanceof InstancedMesh ? node.count : 1;
    for (let copy = 0; copy < copies; copy++) {
      world.copy(node.matrixWorld);
      if (node instanceof InstancedMesh) {
        node.getMatrixAt(copy, one);
        world.multiply(one);
      }
      ball.copy(node.geometry.boundingSphere!).applyMatrix4(world);
      reach.set(middle, radius);
      if (!ball.intersectsSphere(reach)) continue;
      // Le facce lontane si scartano nelle misure del pezzo, senza spostarle nella scena.
      local.copy(reach).applyMatrix4(one.copy(world).invert());
      const corners = index?.count ?? position.count;
      for (let i = 0; i + 2 < corners; i += 3) {
        a.fromBufferAttribute(position, index ? index.getX(i) : i);
        b.fromBufferAttribute(position, index ? index.getX(i + 1) : i + 1);
        c.fromBufferAttribute(position, index ? index.getX(i + 2) : i + 2);
        box.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(c);
        if (!box.intersectsSphere(local)) continue;
        a.applyMatrix4(world);
        b.applyMatrix4(world);
        c.applyMatrix4(world);
        const size = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
        // Le facce enormi (pavimento, pareti) non stanno mai tutte davanti: bastano pochi punti.
        const steps = Math.min(24, Math.ceil(size / SPACING));
        if (steps <= 1) {
          keep(point.copy(a).add(b).add(c).divideScalar(3));
          continue;
        }
        for (let u = 0; u <= steps; u++)
          for (let v = 0; u + v <= steps; v++)
            keep(
              point
                .copy(a)
                .multiplyScalar(1 - (u + v) / steps)
                .addScaledVector(b, u / steps)
                .addScaledVector(c, v / steps),
            );
      }
    }
  });
  return out;
}
