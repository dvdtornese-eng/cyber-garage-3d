import { BoxGeometry, BufferAttribute, BufferGeometry, Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { lowFirst } from '../../src/world/garage/low-first';

describe('triangoli da disegnare dall’alto', () => {
  it('mette prima quelli sotto la quota, con la posizione vera della mesh', () => {
    const geometry = new BufferGeometry();
    // Alto, basso, a cavallo.
    const heights = [3, 3, 4, 0, 1, 1, 1, 3, 3];
    geometry.setAttribute(
      'position',
      new BufferAttribute(new Float32Array(heights.flatMap((y, i) => [i, y / 2, 0])), 3),
    );
    geometry.setIndex([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    const mesh = new Mesh(geometry);
    mesh.scale.y = 2;
    expect(lowFirst(mesh, 2)).toEqual({ far: 6, near: 6 });
    expect([...geometry.index!.array]).toEqual([3, 4, 5, 6, 7, 8, 0, 1, 2]);
  });

  it('di una scatola lascia fuori solo la faccia di sotto, senza perdere triangoli', () => {
    const mesh = new Mesh(new BoxGeometry(1, 1, 1, 4, 4, 4));
    const before = [...mesh.geometry.index!.array].sort();
    expect(lowFirst(mesh, 2).near).toBe((before.length * 5) / 6);
    expect([...mesh.geometry.index!.array].sort()).toEqual(before);
  });

  it('tiene in fondo i dettagli che da lontano non si vedono', () => {
    const mesh = new Mesh(new BoxGeometry(0.02, 1, 0.02));
    // Da lontano restano le quattro pareti; da vicino anche il coperchio.
    expect(lowFirst(mesh, 2)).toEqual({ far: 24, near: 30 });
  });
});
