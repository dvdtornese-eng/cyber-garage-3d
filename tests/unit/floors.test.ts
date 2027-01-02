import { describe, expect, it } from 'vitest';
import type { RoomDefinition } from '../../src/contracts';
import { content } from '../../src/content';
import { joinRooms } from '../../src/content/join-rooms';
import { closedDoorways } from '../../src/world/garage';
import { otherFloor } from '../../src/world/garage/floors';
import { floorNumber, isRide } from '../../src/world/garage/lift';
import { DOORWAYS } from '../../src/world/garage-sotto';

const room = (id: string, center: [number, number], size: [number, number], doors: RoomDefinition['doors']) =>
  ({
    id,
    areaId: 'garage-sotto',
    nameKey: 'x',
    center,
    size,
    doors,
    colliders: [],
    interactables: [],
    npcIds: [],
  }) satisfies RoomDefinition;

/** Solo l'atrio e due stanze, con le misure della pianta. */
const plan = joinRooms(content.areas.get('garage')!, [
  room('nodo', [0, 0], [10, 14.4], []),
  room('sicurezza', [-9.9, -3.7], [9, 7], [{ to: 'nodo', side: 'east', at: 0, width: 2.2 }]),
  room('server', [-4.9, -11.1], [9.4, 7], [{ to: 'nodo', side: 'south', at: 2.3, width: 2.2 }]),
]).rooms!;

describe('piano di sotto', () => {
  it('chiude con una parete solo i varchi senza una stanza dietro', () => {
    const closed = closedDoorways(plan, DOORWAYS).map(({ side, at }) => `${side} ${at}`);
    expect(closed).toEqual(['west 3.7', 'east -3.7', 'east 3.7', 'north 2.6']);
  });

  it('senza l’atrio non mette pareti nel vuoto', () => {
    expect(closedDoorways([], DOORWAYS)).toEqual([]);
  });

  it('si va in ascensore solo fra i due piani', () => {
    expect(isRide('garage', 'garage-sotto')).toBe(true);
    expect(isRide('garage-sotto', 'garage')).toBe(true);
    expect(isRide('garage', 'campus')).toBe(false);
    expect(isRide('garage', 'garage')).toBe(false);
    expect(otherFloor('garage')).toBe('garage-sotto');
    expect(otherFloor('garage-sotto')).toBe('garage');
    expect(otherFloor('campus')).toBeNull();
    expect([floorNumber('garage'), floorNumber('garage-sotto')]).toEqual(['0', '−1']);
  });
});
