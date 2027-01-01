import { BoxGeometry, Group, Mesh, MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { blinking, createTrail } from '../../src/npc/logic/keepsakes';
import { createRemovable } from '../../src/world/garage/rooms/break/removable';

describe('ciò che resta nel mondo', () => {
  it('la luce dei server dice una parola: si accende, si spegne e poi ricomincia', () => {
    const samples = Array.from({ length: 400 }, (_, i) => blinking(i * 0.05));
    expect(samples).toContain(true);
    expect(samples).toContain(false);
    // «CIAO» con unità da un quarto di secondo dura 47 unità.
    for (const at of [0, 1.3, 7]) expect(blinking(at + 47 * 0.25)).toBe(blinking(at));
    expect(blinking(0.1)).toBe(true);
    expect(blinking(0.8)).toBe(false);
  });

  it('il robottino segue le orme, resta indietro e alla fine torna in carica', () => {
    const trail = createTrail([0, 0, 0], 10);
    expect(trail.step(0.1, [0, 0, 0])).toBeNull();
    trail.start();
    // Si va a destra per 3 metri e poi avanti per 3.
    const walk: [number, number, number][] = [];
    for (let i = 1; i <= 30; i++) walk.push([i / 10, 0, 0]);
    for (let i = 1; i <= 30; i++) walk.push([3, 0, i / 10]);
    let last = { x: 0, z: 0 };
    for (const player of walk) {
      const at = trail.step(0.1, player)!;
      // Sta sulla strada fatta, senza tagliare l'angolo.
      expect(Math.min(Math.abs(at.z), Math.abs(at.x - 3))).toBeLessThan(0.3);
      expect(Math.hypot(at.x - last.x, at.z - last.z)).toBeLessThan(0.3);
      last = at;
    }
    expect(Math.hypot(last.x - 3, last.z - 3)).toBeGreaterThan(0.6);
    for (let i = 0; i < 300 && trail.active; i++) {
      const at = trail.step(0.1, [3, 0, 3]);
      if (at) last = at;
    }
    expect(trail.active).toBe(false);
    expect(Math.hypot(last.x, last.z)).toBeLessThan(0.3);
  });

  it('lo zaino si toglie dalla stanza cotta senza toccare il resto, e si può rimettere', () => {
    const room = new Group();
    const bag = new Mesh(new BoxGeometry(0.3, 0.4, 0.3).translate(1, 0.25, 1), new MeshBasicMaterial());
    const table = new Mesh(new BoxGeometry(1, 0.4, 1).translate(1, 0.25, 1), new MeshBasicMaterial());
    room.add(bag, table);
    const [whole, other] = [bag.geometry, table.geometry];
    const removable = createRemovable([room], [1, 1]);
    removable.set(true);
    expect(bag.geometry.getIndex()!.count).toBe(0);
    expect(table.geometry).toBe(other);
    removable.set(false);
    expect(bag.geometry).toBe(whole);
  });
});
