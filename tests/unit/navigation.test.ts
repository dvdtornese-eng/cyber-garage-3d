import { describe, expect, it } from 'vitest';
import type { AreaDefinition, Collider } from '../../src/contracts';
import campus from '../../src/content/areas/campus';
import { content } from '../../src/content';
const garage = content.areas.get('garage')!;
import { createNavigator, follow, type Waypoint } from '../../src/navigation';
import { distanceTo } from '../../src/navigation/geometry';
import { PLAYER_RADIUS, resolve } from '../../src/player/logic/collision';

type Plan = Pick<AreaDefinition, 'bounds' | 'colliders'>;

const room = (...colliders: Collider[]): Plan => ({ bounds: { min: [-5, -5], max: [5, 5] }, colliders });
const box = (x: number, z: number, w: number, d: number, rotation = 0): Collider => ({
  kind: 'box',
  center: [x, z],
  size: [w, d],
  rotation,
});

/** Il giocatore vero percorre il tragitto senza che le collisioni lo spostino mai. */
function expectWalkable(area: Plan, from: Waypoint, points: readonly Waypoint[]) {
  let previous = from;
  for (const next of points) {
    const steps = Math.max(1, Math.ceil(Math.hypot(next.x - previous.x, next.z - previous.z) / 0.1));
    for (let i = 1; i <= steps; i++) {
      const x = previous.x + ((next.x - previous.x) * i) / steps;
      const z = previous.z + ((next.z - previous.z) * i) / steps;
      const point = { x, z };
      resolve(point, area, PLAYER_RADIUS);
      expect(Math.hypot(point.x - x, point.z - z), `urto in ${x.toFixed(2)},${z.toFixed(2)}`).toBeLessThan(
        0.01,
      );
    }
    previous = next;
  }
}

describe('percorsi', () => {
  it('senza ostacoli va dritto alla meta', () => {
    const route = createNavigator(room()).findPath({ x: -3, z: 0 }, { x: 3, z: 1 });
    expect(route).toEqual({ points: [{ x: 3, z: 1 }], complete: true });
  });

  it('gira intorno a un muro, anche ruotato, senza urtarlo', () => {
    for (const rotation of [0, 0.5]) {
      const area = room(box(0, 0, 0.5, 6, rotation));
      const from = { x: -3, z: 0 };
      const route = createNavigator(area).findPath(from, { x: 3, z: 0 });
      expect(route.complete).toBe(true);
      expect(route.points.at(-1)).toEqual({ x: 3, z: 0 });
      expectWalkable(area, from, route.points);
    }
  });

  it('smussa: poche tappe e svolte curve, non una scala di celle', () => {
    const route = createNavigator(room(box(0, 1, 0.5, 8))).findPath({ x: -3, z: 0 }, { x: 3, z: 0 });
    expect(route.points.length).toBeLessThan(20);
    for (let i = 2; i < route.points.length; i++) {
      const [a, b, c] = [route.points[i - 2]!, route.points[i - 1]!, route.points[i]!];
      const turn = Math.atan2(c.x - b.x, c.z - b.z) - Math.atan2(b.x - a.x, b.z - a.z);
      expect(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)))).toBeLessThan(Math.PI / 2);
    }
  });

  it('passa da un varco largo abbastanza e non da uno stretto', () => {
    const wall = (gap: number) => room(box(0, -(gap / 2 + 2.5), 0.4, 5), box(0, gap / 2 + 2.5, 0.4, 5));
    const from = { x: -3, z: 0 };
    const to = { x: 3, z: 0 };
    expect(createNavigator(wall(1.2)).findPath(from, to).complete).toBe(true);
    expect(createNavigator(wall(0.6)).findPath(from, to).complete).toBe(false);
  });

  it('una meta dentro un ostacolo porta accanto, dal lato di chi arriva', () => {
    const area = room(box(0, 0, 2, 1));
    const from = { x: 0, z: 3 };
    const route = createNavigator(area).findPath(from, { x: 0, z: 0 });
    const end = route.points.at(-1)!;
    expect(route.complete).toBe(false);
    expect(end.z).toBeGreaterThan(0.5);
    expect(end.z).toBeLessThan(1.3);
    expectWalkable(area, from, route.points);
  });

  it('una stanza chiusa non si raggiunge: ci si ferma davanti; aprendo la porta si entra', () => {
    const walls = [
      box(2, -1.85, 0.3, 2.3),
      box(2, 1.85, 0.3, 2.3),
      box(3.5, -3, 3.3, 0.3),
      box(3.5, 3, 3.3, 0.3),
    ];
    const area = room(...walls);
    const navigator = createNavigator(area);
    const door = box(2, 0, 0.3, 1.4);
    const from = { x: -3, z: 0 };
    const to = { x: 3.5, z: 0 };
    navigator.setObstacle('door', door);
    const closed = navigator.findPath(from, to);
    expect(closed.complete).toBe(false);
    expect(closed.points.at(-1)!.x).toBeLessThan(2);
    expectWalkable(room(...walls, door), from, closed.points);
    const version = navigator.version;
    navigator.setObstacle('door', null);
    expect(navigator.version).toBeGreaterThan(version);
    expect(navigator.findPath(from, to).complete).toBe(true);
  });

  it('parte anche se è appoggiato a un muro', () => {
    const area = room(box(0, 0, 0.5, 6));
    const from = { x: -0.25 - PLAYER_RADIUS, z: 0 };
    const route = createNavigator(area).findPath(from, { x: 3, z: 0 });
    expect(route.complete).toBe(true);
    expectWalkable(area, from, route.points);
  });

  it('nelle aree vere raggiunge ogni postazione senza urti', () => {
    for (const area of [campus, garage] as AreaDefinition[]) {
      const navigator = createNavigator(area);
      const [x, , z] = area.spawns.default.position;
      for (const station of area.interactables) {
        const target = { x: station.position[0], z: station.position[2] };
        const route = navigator.findPath({ x, z }, target);
        const end = route.points.at(-1)!;
        expect(Math.hypot(end.x - target.x, end.z - target.z), station.id).toBeLessThan(station.radius);
        expectWalkable(area, { x, z }, route.points);
      }
    }
  });

  it('la distanza di un segmento che attraversa una scatola è zero', () => {
    expect(distanceTo(box(0, 0, 1, 1), { x: -2, z: 0 }, { x: 2, z: 0 })).toBe(0);
    expect(distanceTo(box(0, 0, 1, 1), { x: -2, z: 1 }, { x: 2, z: 1 })).toBeCloseTo(0.5);
  });
});

describe('seguire un percorso', () => {
  it('avanza di quanto richiesto, si volta e arriva', () => {
    const mover = { x: 0, z: 0, heading: 0 };
    const travel = {
      points: [
        { x: 1, z: 0 },
        { x: 1, z: 1 },
      ],
      index: 0,
    };
    expect(follow(mover, travel, 1.5)).toBe(false);
    expect(mover).toEqual({ x: 1, z: 0.5, heading: 0 });
    expect(follow(mover, travel, 2)).toBe(true);
    expect(mover).toEqual({ x: 1, z: 1, heading: 0 });
  });
});
