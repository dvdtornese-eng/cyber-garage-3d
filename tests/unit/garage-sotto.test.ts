import { describe, expect, it } from 'vitest';
import { content } from '../../src/content';
import empty from '../../src/content/areas/garage-sotto';
import { joinRooms } from '../../src/content/join-rooms';
import { READY_ROOMS } from '../../src/content/ready-rooms';
import { closedDoorways } from '../../src/world/garage';
import { DOORWAYS } from '../../src/world/garage-sotto';
import type { RoomDefinition, Vec3 } from '../../src/contracts';
import { createNavigator } from '../../src/navigation';

type RoomFile = { default: RoomDefinition; STATIONS?: Readonly<Record<string, Vec3>> };
const files = Object.values(
  import.meta.glob<RoomFile>('../../src/content/rooms/garage-sotto-*.ts', { eager: true }),
);
/** La pianta intera, con tutte le stanze scritte: anche quelle che aspettano il modello. */
const area = joinRooms(
  empty,
  files.map((file) => file.default),
);

describe('Piano di sotto', () => {
  const nav = createNavigator(area);
  const { position } = area.spawns.default;
  const start = { x: position[0], z: position[2] };
  const stations = files.flatMap(({ default: { center }, STATIONS = {} }) =>
    Object.entries(STATIONS).map(([id, [x, , z]]) => [id, { x: x + center[0], z: z + center[1] }] as const),
  );

  it('ogni stanza si affaccia sul Nodo e nessuna nasce chiusa', () => {
    const rooms = area.rooms!;
    expect(rooms).toHaveLength(7);
    expect(rooms.filter((room) => room.requires)).toEqual([]);
    expect(rooms.find((room) => room.id === 'nodo')!.openings).toHaveLength(6);
  });

  it.each(stations)('si arriva alla postazione %s', (_, at) => {
    expect(nav.isFree(at)).toBe(true);
    expect(nav.findPath(start, at).complete).toBe(true);
  });

  it('le postazioni hanno nomi unici', () => {
    const ids = stations.map(([id]) => id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('nel gioco ci sono solo le stanze con il modello pronto, le altre restano dietro la parete', () => {
    const rooms = content.areas.get('garage-sotto')!.rooms!;
    expect(rooms.map((room) => room.id).sort()).toEqual([...READY_ROOMS['garage-sotto']!].sort());
    const closed = closedDoorways(rooms, DOORWAYS).map(({ side, at }) => `${side} ${at}`);
    expect(closed).toEqual(['east -3.7', 'east 3.7', 'north -2.6', 'north 2.6']);
  });
});
