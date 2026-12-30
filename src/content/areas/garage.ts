import type { AreaDefinition, Collider, InteractableDefinition } from '../../contracts';

// Pianta in metri, usata sia dagli ostacoli sia dalla scena: così non possono divergere.
export const BENCH_X = { electronics: -6, drone: -2, printing: 2, robotics: 6 } as const;
export const BENCH_Z = -4;
export const BENCH_SIZE = [2.4, 1.1] as const;
export const ISLAND = { x: 0, z: 1, w: 3, d: 1.4 };
/** Scaffali lungo le pareti: centro e lunghezza lungo Z. */
export const SHELVES = [
  { x: -9.5, z: -4.9, length: 3 },
  { x: -9.5, z: 0, length: 3 },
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
  [9.4, -7.4],
  [-2.6, 7.4],
  [2.6, 7.4],
  [9.4, 7.3],
] as const;
export const PLANT_RADIUS = 0.35;
export const STOOLS = [
  [-7.55, -4],
  [7.55, -4],
  [-1.9, 1],
  [1.9, 1],
] as const;
export const STOOL_RADIUS = 0.25;
/** Carrello attrezzi e cassone, contro la parete nord. */
export const CARTS = [
  { x: -5.6, z: -7.55, w: 1.4, d: 0.7 },
  { x: 5.6, z: -7.55, w: 1.4, d: 0.7 },
] as const;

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

/** Un banco senza azioni è ancora «Presto». */
const bench = (
  name: keyof typeof BENCH_X,
  actions: InteractableDefinition['actions'] = [],
): InteractableDefinition => ({
  id: `${name}-bench`,
  labelKey: `station.${name}-bench`,
  position: [BENCH_X[name], 0, BENCH_Z],
  radius: 2.2,
  labelHeight: 1.6,
  highlightNode: `${name}-bench`,
  availability: actions.length ? 'ready' : 'soon',
  actions,
});

export default {
  id: 'garage',
  nameKey: 'area.garage',
  bounds: { min: [-10, -8], max: [10, 8] },
  spawns: { default: { position: [0, 0, 6], heading: Math.PI } },
  colliders: [
    ...Object.values(BENCH_X).map((x) => box(x, BENCH_Z, ...BENCH_SIZE)),
    box(ISLAND.x, ISLAND.z, ISLAND.w, ISLAND.d),
    ...SHELVES.map(({ x, z, length }) => box(x, z, SHELF_DEPTH, length)),
    box(SOFA.x, SOFA.z, SOFA.w, SOFA.d),
    box(ARMCHAIR.x, ARMCHAIR.z, ARMCHAIR.w, ARMCHAIR.d),
    circle(COFFEE_TABLE.x, COFFEE_TABLE.z, COFFEE_TABLE.radius),
    ...PLANTS.map(([x, z]) => circle(x, z, PLANT_RADIUS)),
    ...STOOLS.map(([x, z]) => circle(x, z, STOOL_RADIUS)),
    ...CARTS.map(({ x, z, w, d }) => box(x, z, w, d)),
  ],
  interactables: [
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
    bench('electronics', [
      { labelKey: 'action.explore-board', kind: 'explore', objectId: 'electronics-board' },
      { labelKey: 'action.build-circuit', kind: 'activity', activityId: 'led-circuit' },
    ]),
    bench('drone'),
    bench('printing'),
    bench('robotics'),
  ],
  npcIds: ['byte', 'ada', 'rocco'],
} satisfies AreaDefinition;
