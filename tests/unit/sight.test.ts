import { Box3, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { content } from '../../src/content';
import { createSight } from '../../src/world/garage/sight';

const closed = new Set<string>();
const sight = createSight(content.areas.get('garage')!.rooms!, (id) => !closed.has(id));

function from(position: [number, number, number], target: [number, number, number]) {
  const camera = new PerspectiveCamera(55, 16 / 9, 0.1, 100);
  camera.position.set(...position);
  camera.lookAt(...target);
  const seen = sight.look(camera);
  return seen && new Set(seen.keys());
}

describe('stanze in vista', () => {
  it('dall’ingresso verso nord si vede il laboratorio dalla porta', () => {
    expect(from([0, 2, 6], [-3, 1, -8])).toContain('electronics');
  });

  it('chi guarda la piazza vede solo la stanza in cui sta', () => {
    expect([...from([0, 2, 0], [0, 1.5, 8])!]).toEqual(['hangar']);
  });

  it('dal laboratorio si vede oltre la porta, ma non se le si danno le spalle', () => {
    expect(from([-4.9, 2, -14], [-4.9, 1, -8])).toContain('hangar');
    expect([...from([-4.9, 2, -10], [-4.9, 1, -16])!]).toEqual(['electronics']);
  });

  it('un varco sul muro che si ha alle spalle dell’altra stanza resta coperto', () => {
    const seen = from([5.5, 2, -15], [2, 1.5, -6]);
    expect(seen).toContain('hangar');
    expect(seen).not.toContain('electronics');
  });

  it('la camera inclinata non allarga la vista oltre due porte', () => {
    const seen = from([0, 2.8, 8], [0, 0, 3.4]);
    expect(seen).toContain('robotics');
    expect(seen).not.toContain('network');
  });

  it('dalla robotica, dritti nella porta, si vede la stanza delle reti', () => {
    expect(from([5.6, 2.6, -10.8], [12, 1.4, -10.8])).toContain('network');
  });

  it('dallo Studio le finestre dell’Officina restano dietro il muro', () => {
    const window = new Box3(new Vector3(3, 1, 8.4), new Vector3(8, 3, 8.5));
    expect(from([-16, 2.6, 1], [-8, 1.5, 1])).toContain('hangar');
    expect(sight.through('hangar', window)).toBe(false);
    from([0, 2.6, 0], [5, 1.5, 8]);
    expect(sight.through('hangar', window)).toBe(true);
  });

  it('attraverso due porte si vede solo ciò che sta in fila', () => {
    const seen = from([17, 2.6, 5], [10, 1.5, 3]);
    expect(seen).toContain('hangar');
    expect(seen).toContain('ideas');
    expect(seen).not.toContain('robotics');
  });

  it('dietro una saracinesca chiusa non si disegna niente', () => {
    const look = () => from([5.5, 2, -2], [5.5, 1.5, -12]);
    expect(look()).toContain('robotics');
    closed.add('robotics');
    expect(look()).not.toContain('robotics');
    closed.clear();
  });

  it('fuori dalle stanze non nasconde niente', () => {
    expect(from([0, 30, 0], [0, 0, 1])).toBeInstanceOf(Set);
    expect(from([0, 2, 40], [0, 0, 0])).toBeNull();
  });
});
