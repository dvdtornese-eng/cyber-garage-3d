import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { content } from '../../src/content';
import { createSight } from '../../src/world/garage/sight';

const sight = createSight(content.areas.get('garage')!.rooms!);

function from(position: [number, number, number], target: [number, number, number]) {
  const camera = new PerspectiveCamera(55, 16 / 9, 0.1, 100);
  camera.position.set(...position);
  camera.lookAt(...target);
  return sight(camera);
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

  it('fuori dalle stanze non nasconde niente', () => {
    expect(from([0, 30, 0], [0, 0, 1])).toBeInstanceOf(Set);
    expect(from([0, 2, 40], [0, 0, 0])).toBeNull();
  });
});
