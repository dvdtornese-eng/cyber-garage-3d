// Due ossa e un bersaglio: gamba (anca, ginocchio, caviglia) o braccio (spalla, gomito, polso).
// Il metodo è quello di https://theorangeduck.com/page/simple-two-joint (Daniel Holden, MIT), riscritto per three.js.

import { Quaternion, Vector3, type Object3D } from 'three';

const a = new Vector3();
const b = new Vector3();
const c = new Vector3();
const u = new Vector3();
const v = new Vector3();
const axis = new Vector3();
const second = new Vector3();
const outer = new Quaternion();
const inner = new Quaternion();
const align = new Quaternion();
const parent = new Quaternion();
const turned = new Quaternion();
const held = new Quaternion();

/** Gira un osso di `delta`, espresso nel mondo. */
export function rotateWorld(bone: Object3D, delta: Quaternion): void {
  bone.getWorldQuaternion(turned).premultiply(delta);
  bone.parent!.getWorldQuaternion(parent).invert();
  bone.quaternion.copy(turned).premultiply(parent);
  bone.updateMatrixWorld(true);
}

const angle = (cosine: number) => Math.acos(Math.min(1, Math.max(-1, cosine)));

/**
 * Porta `end` su `target` (nel mondo) piegando la catena nel piano in cui è già piegata.
 * `end` conserva l'orientamento che aveva. Le matrici del mondo devono essere aggiornate.
 */
export function reachFor(upper: Object3D, mid: Object3D, end: Object3D, target: Vector3): void {
  a.setFromMatrixPosition(upper.matrixWorld);
  b.setFromMatrixPosition(mid.matrixWorld);
  c.setFromMatrixPosition(end.matrixWorld);
  const first = a.distanceTo(b);
  const next = b.distanceTo(c);
  const goal = Math.min(
    (first + next) * 0.999,
    Math.max(Math.abs(first - next) + 0.001, a.distanceTo(target)),
  );
  u.subVectors(c, a).normalize();
  v.subVectors(b, a).normalize();
  axis.crossVectors(u, v);
  // Arto teso: il piano lo dà l'orientamento dell'osso di mezzo.
  if (axis.lengthSq() < 1e-8) axis.set(1, 0, 0).applyQuaternion(mid.getWorldQuaternion(turned));
  axis.normalize();
  const spread = angle((first * first + goal * goal - next * next) / (2 * first * goal)) - angle(u.dot(v));
  outer.setFromAxisAngle(axis, spread);
  u.subVectors(a, b).normalize();
  v.subVectors(c, b).normalize();
  second.crossVectors(u, v);
  if (second.lengthSq() < 1e-8) second.copy(axis).negate();
  second.normalize();
  const elbow = angle((first * first + next * next - goal * goal) / (2 * first * next)) - angle(u.dot(v));
  inner.setFromAxisAngle(second, elbow);
  // Dove finirebbe l'estremità con le due pieghe: da lì la si punta sul bersaglio.
  u.subVectors(c, b).applyQuaternion(inner).add(b).sub(a).applyQuaternion(outer).normalize();
  v.subVectors(target, a).normalize();
  align.setFromUnitVectors(u, v);
  end.getWorldQuaternion(held);
  // Prima il gomito, poi la spalla: ogni giro è nel mondo e l'osso di mezzo segue quello sopra.
  rotateWorld(mid, inner);
  rotateWorld(upper, align.multiply(outer));
  end.parent!.getWorldQuaternion(parent).invert();
  end.quaternion.copy(held).premultiply(parent);
  end.updateMatrixWorld(true);
}
