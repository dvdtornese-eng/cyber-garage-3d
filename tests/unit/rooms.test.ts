import { describe, expect, it } from 'vitest';
import { content } from '../../src/content';
import { joinRooms } from '../../src/content/join-rooms';
import { meetsAll, newSave, roomAt, type AreaDefinition, type RoomDefinition } from '../../src/contracts';
import { createNavigator } from '../../src/navigation';

const area: AreaDefinition = {
  id: 'lab',
  nameKey: 'x',
  bounds: { min: [0, 0], max: [0, 0] },
  spawns: { default: { position: [0, 0, 0], heading: 0 } },
  colliders: [],
  interactables: [],
  npcIds: [],
};
const room = (id: string, x: number, extra: Partial<RoomDefinition> = {}): RoomDefinition => ({
  id,
  areaId: 'lab',
  nameKey: 'x',
  center: [x, 0],
  size: [6, 6],
  doors: [],
  colliders: [],
  interactables: [],
  npcIds: [],
  ...extra,
});
const door = { to: 'a', side: 'west', at: 1, width: 1.4 } as const;

describe('stanze', () => {
  it('unisce le piante e lascia passare solo dal varco', () => {
    const lab = joinRooms(area, [room('a', 0), room('b', 6.4, { doors: [door] })]);
    expect(lab.bounds).toEqual({ min: [-3, -3], max: [9.4, 3] });
    const navigator = createNavigator(lab);
    const route = navigator.findPath({ x: 0, z: -2 }, { x: 6, z: -2 });
    expect(route.complete).toBe(true);
    expect(navigator.isFree({ x: 3.2, z: 1 })).toBe(true);
    expect(navigator.isFree({ x: 3.2, z: -1 })).toBe(false);
    expect(roomAt(lab.rooms, 6, 0)?.id).toBe('b');
    expect(roomAt(lab.rooms, 3.2, 1)).toBeNull();
  });

  it('una stanza da sbloccare resta chiusa finché la condizione non vale', () => {
    const requires = [{ kind: 'activity-completed', activityId: 'led-circuit' }] as const;
    const lab = joinRooms(area, [room('a', 0), room('b', 6.4, { doors: [door], requires })]);
    const [gate] = lab.gates!;
    expect(gate).toMatchObject({ roomId: 'b' });
    expect(meetsAll(gate!.requires, newSave(), content)).toBe(false);
    const navigator = createNavigator(lab);
    navigator.setObstacle(gate!.id, gate!.collider);
    expect(navigator.findPath({ x: 0, z: 0 }, { x: 6, z: 0 }).complete).toBe(false);
    navigator.setObstacle(gate!.id, null);
    expect(navigator.findPath({ x: 0, z: 0 }, { x: 6, z: 0 }).complete).toBe(true);
  });

  it('dalla porta del Garage si arriva davanti a ogni postazione', () => {
    const garage = content.areas.get('garage')!;
    const navigator = createNavigator(garage);
    const [x, , z] = garage.spawns.default.position;
    for (const item of garage.interactables) {
      const { points } = navigator.findPath({ x, z }, { x: item.position[0], z: item.position[2] });
      const end = points.at(-1) ?? { x, z };
      expect(Math.hypot(end.x - item.position[0], end.z - item.position[2]), item.id).toBeLessThan(
        item.radius,
      );
    }
  });
});
