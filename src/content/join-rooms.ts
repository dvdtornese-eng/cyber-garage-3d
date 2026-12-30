import {
  WALL_THICKNESS as T,
  type AreaDefinition,
  type Collider,
  type Gate,
  type PlacedRoom,
  type RoomDefinition,
  type RoomSide,
} from '../contracts';

const OPPOSITE: Record<RoomSide, RoomSide> = { north: 'south', south: 'north', east: 'west', west: 'east' };
const alongX = (side: RoomSide) => side === 'north' || side === 'south';

/** Rettangolo dentro lo spessore del muro, da `from` a `to` lungo il lato. */
function slab(
  { min, max }: Pick<PlacedRoom, 'min' | 'max'>,
  side: RoomSide,
  from: number,
  to: number,
): Collider {
  const middle = (from + to) / 2;
  const length = to - from;
  const depth =
    side === 'north'
      ? min[1] - T / 2
      : side === 'south'
        ? max[1] + T / 2
        : side === 'west'
          ? min[0] - T / 2
          : max[0] + T / 2;
  return alongX(side)
    ? { wall: true, kind: 'box', center: [middle, depth], size: [length, T] }
    : { wall: true, kind: 'box', center: [depth, middle], size: [T, length] };
}

/** I tratti pieni di un lato, da un angolo all'altro, saltando i varchi. */
export function wallSpans(room: PlacedRoom, side: RoomSide): [from: number, to: number][] {
  const axis = alongX(side) ? 0 : 1;
  const spans: [number, number][] = [];
  let from = room.min[axis] - T;
  for (const { at, width } of room.openings
    .filter((opening) => opening.side === side)
    .sort((a, b) => a.at - b.at)) {
    spans.push([from, at - width / 2]);
    from = at + width / 2;
  }
  spans.push([from, room.max[axis] + T]);
  return spans;
}

/** Mette le stanze nell'area: confini, muri, varchi, arredi, postazioni e personaggi in un'unica pianta. */
export function joinRooms(area: AreaDefinition, definitions: readonly RoomDefinition[]): AreaDefinition {
  if (definitions.length === 0) return area;
  const placed = new Map(
    definitions.map(({ id, nameKey, center: [x, z], size: [w, d], requires }) => [
      id,
      {
        id,
        nameKey,
        min: [x - w / 2, z - d / 2] as const,
        max: [x + w / 2, z + d / 2] as const,
        openings: [] as PlacedRoom['openings'][number][],
        ...(requires ? { requires } : {}),
      },
    ]),
  );
  const gates: Gate[] = [];
  for (const definition of definitions) {
    const own = placed.get(definition.id)!;
    for (const { to, side, at, width } of definition.doors) {
      const other = placed.get(to);
      if (!other) throw new Error(`La stanza «${definition.id}» porta a «${to}», che non esiste`);
      const world = at + definition.center[alongX(side) ? 0 : 1];
      own.openings.push({ side, at: world, width, to });
      other.openings.push({ side: OPPOSITE[side], at: world, width, to: own.id });
      const requires = [...(own.requires ?? []), ...(other.requires ?? [])];
      if (requires.length)
        gates.push({
          id: `${own.id}-${to}-${side}`,
          roomId: own.requires ? own.id : to,
          collider: slab(own, side, world - width / 2, world + width / 2),
          requires,
        });
    }
  }
  const rooms = [...placed.values()];
  const move = (collider: Collider, [x, z]: RoomDefinition['center']): Collider => ({
    ...collider,
    center: [collider.center[0] + x, collider.center[1] + z],
  });
  return {
    ...area,
    bounds: {
      min: [Math.min(...rooms.map((r) => r.min[0])), Math.min(...rooms.map((r) => r.min[1]))],
      max: [Math.max(...rooms.map((r) => r.max[0])), Math.max(...rooms.map((r) => r.max[1]))],
    },
    colliders: [
      ...area.colliders,
      ...rooms.flatMap((room) =>
        (['north', 'south', 'east', 'west'] as const).flatMap((side) =>
          wallSpans(room, side).map(([from, to]) => slab(room, side, from, to)),
        ),
      ),
      ...definitions.flatMap((room) => room.colliders.map((collider) => move(collider, room.center))),
    ],
    interactables: [
      ...area.interactables,
      ...definitions.flatMap((room) =>
        room.interactables.map((item) => ({
          ...item,
          position: [
            item.position[0] + room.center[0],
            item.position[1],
            item.position[2] + room.center[1],
          ] as const,
        })),
      ),
    ],
    npcIds: [...area.npcIds, ...definitions.flatMap((room) => room.npcIds)],
    rooms,
    gates,
  };
}
