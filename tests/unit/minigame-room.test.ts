import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { cutAway } from '../../src/minigames/shell/room';

describe('La stanza dietro ai giochi', () => {
  it('toglie solo i triangoli dove il gioco mette del suo', () => {
    // Due quadrati: uno al centro, uno lontano.
    const near = new THREE.PlaneGeometry(1, 1);
    const far = new THREE.PlaneGeometry(1, 1).translate(5, 0, 0);
    const join = new THREE.BufferGeometry().setFromPoints(
      [near, far].flatMap((plane) => {
        const flat = plane.toNonIndexed().getAttribute('position');
        return Array.from({ length: flat.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(flat, i));
      }),
    );
    cutAway(join, new THREE.Matrix4(), ({ x }) => Math.abs(x) < 1);
    expect(join.index!.count).toBe(6);
    expect(Array.from(join.index!.array)).toEqual([6, 7, 8, 9, 10, 11]);
  });
});
