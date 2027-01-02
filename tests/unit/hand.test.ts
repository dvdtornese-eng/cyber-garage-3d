import { BoxGeometry, Group, Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { handTarget } from '../../src/interaction/hand';

describe('dove arriva la mano', () => {
  it('sul bordo dell’oggetto davanti a sé, ad altezza comoda', () => {
    const bench = new Mesh(new BoxGeometry(2, 0.9, 0.8));
    bench.position.set(0, 0.45, -1);
    bench.updateMatrixWorld();
    const [x, y, z] = handTarget([0, 0, 0], [0, 0, -0.2], bench)!;
    expect(x).toBeCloseTo(0);
    expect(y).toBeCloseTo(0.9);
    expect(z).toBeCloseTo(-0.6);
  });

  it('con un segnaposto vuoto va verso il suo centro', () => {
    const bench = new Group();
    bench.position.set(1, 0, 0);
    bench.updateMatrixWorld();
    // Si sta accanto alla postazione, ma la mano va al banco, non alla postazione.
    const at = handTarget([0, 0, 0], [0, 0, 0.05], bench)!;
    expect(at).toEqual([0.7, 1, 0]);
  });

  it('senza nodo va avanti verso la postazione, mai oltre il braccio', () => {
    const at = handTarget([1, 0, 1], [4, 0, 1])!;
    expect(at[0]).toBeCloseTo(1.7);
    expect(at[1]).toBeCloseTo(1);
  });

  it('se ci si sta sopra non c’è un punto da toccare', () => {
    expect(handTarget([0, 0, 0], [0.05, 0, 0])).toBeUndefined();
  });
});
