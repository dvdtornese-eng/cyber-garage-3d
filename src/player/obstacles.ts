import { InstancedMesh, Matrix4, Mesh, SkinnedMesh, Vector3, type Object3D } from 'three';
import type { Collider } from '../contracts';
import { inside } from './occluders';

/** Ciò che la scena dice di un ostacolo, che di suo non ha altezza. */
export interface Profile {
  /** Ripiano su cui si può salire (panchina, muretto, tavolino), in metri. */
  top: number | null;
  /** Il punto più basso: un ostacolo sospeso si passa accovacciati. */
  under: number;
}

/** Più in alto di così non ci si arriva saltando. */
const REACH = 0.65;
/** Con qualcosa più in alto di così (un arbusto, un ombrellone) sopra non si sale. */
const CLUTTER = 1.2;
/** Parte della pianta che un ripiano deve coprire. */
const COVER = 0.35;
const FLOOR = 0.05;
const BIN = 0.02;
const CELL = 2;
const EDGE = 0.05;

const area = (c: Collider) => (c.kind === 'circle' ? Math.PI * c.radius ** 2 : c.size[0] * c.size[1]);

/** Si guarda la scena una volta all'ingresso nell'area. Muri e varchi non compaiono: restano invalicabili. */
export function profiles(scene: Object3D, colliders: readonly Collider[]): Map<Collider, Profile> {
  const found = new Map<
    Collider,
    { levels: Map<number, number>; high: number; under: number; seen: boolean }
  >();
  const grid = new Map<string, Collider[]>();
  for (const collider of colliders) {
    if (collider.wall) continue;
    found.set(collider, { levels: new Map(), high: 0, under: Infinity, seen: false });
    const reach = collider.kind === 'circle' ? collider.radius : Math.hypot(...collider.size) / 2;
    const [x, z] = collider.center;
    for (let i = Math.floor((x - reach) / CELL); i <= Math.floor((x + reach) / CELL); i++)
      for (let j = Math.floor((z - reach) / CELL); j <= Math.floor((z + reach) / CELL); j++) {
        const key = `${i},${j}`;
        grid.set(key, [...(grid.get(key) ?? []), collider]);
      }
  }

  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  const [ab, ac] = [new Vector3(), new Vector3()];
  const instance = new Matrix4();
  const world = new Matrix4();
  scene.updateMatrixWorld(true);
  scene.traverse((node) => {
    if (!(node instanceof Mesh) || node instanceof SkinnedMesh) return;
    const position = node.geometry.getAttribute('position');
    if (!position) return;
    const index = node.geometry.index;
    const count = index ? index.count : position.count;
    const copies = node instanceof InstancedMesh ? node.count : 1;
    for (let copy = 0; copy < copies; copy++) {
      world.copy(node.matrixWorld);
      if (node instanceof InstancedMesh) {
        node.getMatrixAt(copy, instance);
        world.multiply(instance);
      }
      for (let i = 0; i + 2 < count; i += 3) {
        a.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(world);
        b.fromBufferAttribute(position, index ? index.getX(i + 1) : i + 1).applyMatrix4(world);
        c.fromBufferAttribute(position, index ? index.getX(i + 2) : i + 2).applyMatrix4(world);
        const low = Math.min(a.y, b.y, c.y);
        const high = Math.max(a.y, b.y, c.y);
        if (high < FLOOR || low > 2.5) continue;
        const x = (a.x + b.x + c.x) / 3;
        const z = (a.z + b.z + c.z) / 3;
        const near = grid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`);
        if (!near) continue;
        ab.subVectors(b, a).cross(ac.subVectors(c, a));
        const size = ab.length() / 2;
        // Ripiano: faccia rivolta in su (quelle rivolte in giù sono il fondo dei mobili).
        const flat = size > 0 && ab.y / (2 * size) > 0.9;
        for (const collider of near) {
          if (!inside(collider, x, z, EDGE)) continue;
          const at = found.get(collider)!;
          at.seen = true;
          at.high = Math.max(at.high, high);
          at.under = Math.min(at.under, low);
          if (flat && high > FLOOR) {
            const level = Math.round(high / BIN);
            at.levels.set(level, (at.levels.get(level) ?? 0) + size);
          }
        }
      }
    }
  });

  const result = new Map<Collider, Profile>();
  for (const [collider, { levels, high, under, seen }] of found) {
    // Un ostacolo senza nulla di disegnato resta com'è: invalicabile.
    if (!seen) continue;
    let top: number | null = null;
    for (const level of levels.keys()) {
      const cover = (levels.get(level - 1) ?? 0) + levels.get(level)! + (levels.get(level + 1) ?? 0);
      if (cover >= COVER * area(collider)) top = Math.max(top ?? 0, level * BIN);
    }
    if (high > CLUTTER || (top !== null && top > REACH)) top = null;
    result.set(collider, { top, under });
  }
  return result;
}
