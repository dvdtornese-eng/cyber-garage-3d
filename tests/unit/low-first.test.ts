import { BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, Mesh, SphereGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { lowFirst } from '../../src/world/garage/low-first';

describe('triangoli da disegnare dall’alto', () => {
  it('mette in fila quelli sotto la quota, con la posizione vera della mesh', () => {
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
    expect(lowFirst(mesh, 2).shares).toMatchObject({ far: [3, 6], near: [3, 6], across: [0, 9] });
    expect([...geometry.index!.array]).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('di una scatola lascia fuori solo la faccia di sotto, senza perdere triangoli', () => {
    const mesh = new Mesh(new BoxGeometry(1, 1, 1, 4, 4, 4));
    const before = [...mesh.geometry.index!.array].sort();
    expect(lowFirst(mesh, 2).shares.near[1]).toBe((before.length * 5) / 6);
    expect([...mesh.geometry.index!.array].sort()).toEqual(before);
  });

  it('tiene in fondo i dettagli che da lontano non si vedono', () => {
    const mesh = new Mesh(new BoxGeometry(0.02, 3, 0.02));
    // Da lontano restano le quattro pareti; da vicino anche il coperchio.
    const { far, near, distant } = lowFirst(mesh, 2).shares;
    expect([far[1], near[1]]).toEqual([24, 30]);
    expect(distant[1]).toBeLessThan(36);
  });

  it('con tutto il Garage in vista salta gli oggetti minuscoli', () => {
    const { far, near } = lowFirst(new Mesh(new BoxGeometry(0.1, 0.1, 0.1)), 2).shares;
    expect([far[1], near[1]]).toEqual([0, 30]);
  });

  it('attraverso le porte lascia fuori solo i puntini, da ogni lato', () => {
    const { inside, across } = lowFirst(new Mesh(new BoxGeometry(0.01, 1, 0.01)), 2).shares;
    expect(inside).toEqual([0, 36]);
    expect(across).toEqual([0, 24]);
  });

  it('per il Garage intero prepara in coda una versione più rada, senza toccare le altre viste', () => {
    const mesh = new Mesh(new SphereGeometry(0.2, 40, 40));
    const { shares, refine } = lowFirst(mesh, 2);
    const { near, inside, far } = shares;
    const before = mesh.geometry.index!.array.slice();
    refine();
    expect(shares).toMatchObject({ near, inside });
    expect(shares.far[0]).toBe(before.length);
    expect(shares.far[1]).toBeGreaterThan(0);
    expect(shares.far[1]).toBeLessThan(far[1] / 2);
    // Più la stanza è lontana, meno se ne disegna.
    const counts = [shares.inside, shares.across, shares.distant, shares.remote].map(([, count]) => count);
    expect(counts).toEqual([...new Set(counts)].sort((a, b) => b - a));
    expect(mesh.geometry.index!.array.slice(0, before.length)).toEqual(before);
  });

  it('dalla stanza accanto gli strati di un pezzo stampato non si schiacciano lasciando fessure', () => {
    // Uno strato alto come quelli del vaso, a ogni quota possibile rispetto alla griglia.
    for (let shift = 0; shift < 30; shift++) {
      const ring = new CylinderGeometry(0.4, 0.4, 0.028, 48, 1, true).translate(0, 0.5 + shift * 0.001, 0);
      ring.deleteAttribute('uv');
      const { shares, refine } = lowFirst(new Mesh(ring), 2);
      refine();
      expect(shares.distant[1]).toBe(shares.inside[1]);
    }
  });

  it('tornando nel Garage il modello resta com’è: niente si riordina o si aggiunge di nuovo', () => {
    const mesh = new Mesh(new SphereGeometry(0.2, 40, 40));
    const first = lowFirst(mesh, 2);
    first.refine();
    const { count } = mesh.geometry.index!;
    const { far } = first.shares;
    const again = lowFirst(new Mesh(mesh.geometry), 2);
    again.refine();
    expect(mesh.geometry.index!.count).toBe(count);
    expect(again.shares.far).toEqual(far);
  });
});
