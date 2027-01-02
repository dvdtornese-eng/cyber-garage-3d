import type { Collider, RoomDefinition } from '../../contracts';

// Pianta in metri, usata sia dagli ostacoli sia dalla scena: così non possono divergere.
export const BENCH_X = { drone: -2, printing: 2, robotics: 6 } as const;
export const BENCH_Z = -4;
export const BENCH_SIZE = [2.4, 1.1] as const;
export const ISLAND = { x: 0, z: 1, w: 3, d: 1.4 };
/** Scaffali lungo le pareti: centro e lunghezza lungo Z. */
export const SHELVES = [
  { x: -9.5, z: -4.9, length: 3 },
  { x: -9.5, z: 5.2, length: 3 },
  { x: 9.5, z: -4.9, length: 3 },
  { x: 9.5, z: 0, length: 3 },
] as const;
export const SHELF_DEPTH = 0.7;
export const SOFA = { x: 7, z: 6.5, w: 2.6, d: 0.9 };
export const COFFEE_TABLE = { x: 7, z: 5, radius: 0.5 };
export const ARMCHAIR = { x: 8.9, z: 5, w: 0.9, d: 1 };
export const PLANTS = [
  [-9.4, -7.4],
  [3.85, -7.4],
  [-2.6, 7.4],
  [2.6, 7.4],
  [9.4, 7.3],
] as const;
export const PLANT_RADIUS = 0.35;
export const STOOLS = [
  [7.55, -4],
  [-1.9, 1],
  [1.9, 1],
] as const;
export const STOOL_RADIUS = 0.25;
/** Carrello attrezzi e trapano a colonna, contro la parete nord. */
export const CARTS = [{ x: 8.12, z: -7.55, w: 2.1, d: 0.7 }] as const;
/** Pedana del rover e casse da trasporto, fra il tavolo e l'ingresso. */
export const ROVER = { x: -2.35, z: 5.15, radius: 1 };
export const CASES = { x: 2.35, z: 5.3, w: 1.25, d: 0.75 };

/** L'ascensore compare solo se c'è il piano di sotto. */
const below = Object.keys(import.meta.glob('../areas/garage-sotto.ts')).length > 0;
/** Sulla parete ovest, dove stanno gli armadi dei server. */
const LIFT = { x: -8.75, z: SHELVES[1].z };

const box = (x: number, z: number, w: number, d: number): Collider => ({
  kind: 'box',
  center: [x, z],
  size: [w, d],
});
const circle = (x: number, z: number, radius: number): Collider => ({
  kind: 'circle',
  center: [x, z],
  radius,
});

export default {
  id: 'hangar',
  areaId: 'garage',
  nameKey: 'room.garage.hangar',
  center: [0, 0],
  size: [20, 16],
  doors: [],
  colliders: [
    ...Object.values(BENCH_X).map((x) => box(x, BENCH_Z, ...BENCH_SIZE)),
    box(ISLAND.x, ISLAND.z, ISLAND.w, ISLAND.d),
    ...SHELVES.map(({ x, z, length }) => box(x, z, SHELF_DEPTH, length)),
    box(SOFA.x, SOFA.z, SOFA.w, SOFA.d),
    box(ARMCHAIR.x, ARMCHAIR.z, ARMCHAIR.w, ARMCHAIR.d),
    circle(COFFEE_TABLE.x, COFFEE_TABLE.z, COFFEE_TABLE.radius),
    ...PLANTS.map(([x, z]) => circle(x, z, PLANT_RADIUS)),
    ...STOOLS.map(([x, z]) => circle(x, z, STOOL_RADIUS)),
    circle(ROVER.x, ROVER.z, ROVER.radius),
    box(CASES.x, CASES.z, CASES.w, CASES.d),
    ...CARTS.map(({ x, z, w, d }) => box(x, z, w, d)),
  ],
  interactables: [
    ...(below
      ? [
          {
            id: 'ascensore-giu',
            labelKey: 'station.ascensore',
            position: [LIFT.x, 0, LIFT.z] as const,
            radius: 1.2,
            labelHeight: 2.4,
            highlightNode: 'ascensore',
            availability: 'ready' as const,
            actions: [
              {
                labelKey: 'action.down',
                kind: 'travel' as const,
                areaId: 'garage-sotto',
                spawnId: 'default',
              },
            ],
          },
        ]
      : []),
    {
      id: 'campus-door',
      labelKey: 'station.campus-door',
      position: [0, 0, 7.5],
      radius: 1.4,
      labelHeight: 2.4,
      highlightNode: 'campus-door',
      availability: 'ready',
      actions: [{ labelKey: 'action.leave', kind: 'travel', areaId: 'campus', spawnId: 'from-garage' }],
    },
    {
      // Compare quando Rocco ha chiesto una mano.
      id: 'gino',
      labelKey: 'station.gino',
      position: [BENCH_X.drone, 0, BENCH_Z + 0.9],
      radius: 1.2,
      availability: 'ready',
      requires: [
        { kind: 'favour-offered', favourId: 'l-elica-di-gino' },
        { kind: 'not', condition: { kind: 'activity-completed', activityId: 'gino-prop' } },
      ],
      actions: [{ labelKey: 'gino.title', kind: 'activity', activityId: 'gino-prop' }],
    },
    {
      id: 'rover',
      labelKey: 'station.rover',
      position: [ROVER.x, 0, ROVER.z],
      radius: 1.7,
      labelHeight: 1.2,
      highlightNode: 'rover',
      availability: 'ready',
      secret: true,
      actions: [{ labelKey: 'action.play', kind: 'play', minigameId: 'byte-sequence' }],
    },
    {
      id: 'cart-lights',
      labelKey: 'station.cart-lights',
      position: [CARTS[0].x, 0, CARTS[0].z + 0.75],
      radius: 1.2,
      labelHeight: 1.6,
      availability: 'ready',
      secret: true,
      actions: [{ labelKey: 'action.play', kind: 'play', minigameId: 'spegni-le-spie' }],
    },
  ],
  npcIds: ['byte', 'rocco'],
} satisfies RoomDefinition;
