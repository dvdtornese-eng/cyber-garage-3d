import { BoxGeometry, Mesh, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import type { AreaDefinition, Collider } from '../../src/contracts';
import { angleDiff, clearance, damp } from '../../src/player/logic/camera';
import { PLAYER_RADIUS as R, resolve } from '../../src/player/logic/collision';
import { occluders } from '../../src/player/occluders';

const area = (...colliders: Collider[]): Pick<AreaDefinition, 'bounds' | 'colliders'> => ({
  bounds: { min: [-10, -10], max: [10, 10] },
  colliders,
});

/** Cammina a passi del delta massimo, come fa il gioco. */
function walk(
  from: [number, number],
  velocity: [number, number],
  where: ReturnType<typeof area>,
  steps = 80,
) {
  const point = { x: from[0], z: from[1] };
  for (let i = 0; i < steps; i++) {
    point.x += velocity[0] * 0.05;
    point.z += velocity[1] * 0.05;
    resolve(point, where);
  }
  return point;
}

describe('collisioni', () => {
  it('si ferma contro un cerchio e gli scivola attorno', () => {
    const where = area({ kind: 'circle', center: [0, 0], radius: 1 });
    expect(walk([0, -3], [0, 5.5], where).z).toBeCloseTo(-1 - R);
    expect(walk([0.3, -3], [0, 5.5], where).z).toBeGreaterThan(1);
  });

  it('non attraversa un muro sottile di corsa, nemmeno di sbieco, e ci scivola sopra', () => {
    const where = area({ kind: 'box', center: [0, 0], size: [8, 0.05] });
    const end = walk([-2, -3], [3, 4.6], where, 20);
    expect(end.z).toBeCloseTo(-0.025 - R);
    expect(end.x).toBeCloseTo(1);
  });

  it('rispetta la rotazione della scatola come three.js', () => {
    // Ruotata di 90°: il lato lungo va lungo Z.
    const where = area({ kind: 'box', center: [0, 0], size: [6, 1], rotation: Math.PI / 2 });
    expect(walk([3, 2], [-3, 0], where).x).toBeCloseTo(0.5 + R);
    // Ruotata di 45°: l'asse X locale punta verso (+X, -Z).
    const tilted = area({ kind: 'box', center: [0, 0], size: [6, 0.2], rotation: Math.PI / 4 });
    const point = { x: 1, z: -1 };
    resolve(point, tilted);
    expect(Math.abs(point.x + point.z)).toBeCloseTo((0.1 + R) * Math.SQRT2);
  });

  it('resta nei confini', () => {
    expect(walk([0, 0], [5.5, 5.5], area())).toEqual({ x: 10 - R, z: 10 - R });
  });

  it('chi parte dentro un ostacolo viene spinto fuori', () => {
    for (const collider of [
      { kind: 'circle', center: [1, 1], radius: 1 },
      { kind: 'box', center: [1, 1], size: [2, 4], rotation: 0.3 },
    ] satisfies Collider[]) {
      const point = { x: 1, z: 1 };
      resolve(point, area(collider));
      const before = { ...point };
      resolve(point, area(collider));
      expect(point).toEqual(before);
      expect(Math.hypot(point.x - 1, point.z - 1)).toBeGreaterThan(1);
    }
  });
});

describe('camera', () => {
  const wall: Collider = { kind: 'box', center: [0, -3], size: [8, 1] };

  it('si accorcia davanti a un ostacolo alto', () => {
    expect(clearance(0, 0, 0, -1, area(wall), false)).toBeCloseTo(2.05);
    expect(clearance(0, 0, 0, 1, area(wall), false)).toBe(Infinity);
    const tower = area({ kind: 'circle', center: [0, -5], radius: 2 });
    expect(clearance(0, 0, 0, -1, tower, false)).toBeCloseTo(2.55);
  });

  it('sono alti solo gli ostacoli che la scena riempie sopra i 2,2 m', () => {
    const scene = new Scene();
    const block = (x: number, height: number, y = height / 2) => {
      const mesh = new Mesh(new BoxGeometry(2, height, 2));
      mesh.position.set(x, y, 0);
      scene.add(mesh);
    };
    block(-5, 6);
    block(0, 1);
    // Una lampada appesa sopra un banco non lo rende alto.
    block(0, 0.3, 3.5);
    const at = (x: number): Collider => ({ kind: 'box', center: [x, 0], size: [2, 2] });
    expect(occluders(scene, [at(-5), at(0)])).toEqual([at(-5)]);
  });

  it('al chiuso resta dentro le pareti', () => {
    expect(clearance(0, -9, 0, -1, area(), true)).toBeCloseTo(1.05);
    expect(clearance(9, 0, 1, 0, area(), true)).toBeCloseTo(1.05);
  });

  it('smorzamento indipendente dai fotogrammi e angoli per la via breve', () => {
    expect(1 - (1 - damp(8, 0.01)) ** 5).toBeCloseTo(damp(8, 0.05));
    expect(angleDiff(-3, 3)).toBeCloseTo(2 * Math.PI - 6);
  });
});
