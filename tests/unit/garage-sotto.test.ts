import { describe, expect, it } from 'vitest';
import { content } from '../../src/content';
import type { RoomDefinition, Vec3 } from '../../src/contracts';
import { createNavigator } from '../../src/navigation';

type RoomFile = { default: RoomDefinition; STATIONS?: Readonly<Record<string, Vec3>> };
const files = Object.values(
  import.meta.glob<RoomFile>('../../src/content/rooms/garage-sotto-*.ts', { eager: true }),
);
const area = content.areas.get('garage-sotto')!;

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
});
