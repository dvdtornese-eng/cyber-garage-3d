import type { Collider, RoomDefinition } from '../../contracts';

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

// Le misure sono quelle di scripts/stanze/droni.py.
/** Banco di montaggio, contro la parete nord. */
export const BUILD_BENCH = { x: -4.1, z: -3.05, w: 4.2, d: 0.95 };
/** Pulpito del pilota, davanti alla rete. */
export const CONSOLE = { x: -0.75, z: -1.3, w: 0.65, d: 1.4 };
/** Gabbia di volo: dalla rete alla parete est. */
export const CAGE = { min: [0.7, -3.6], max: [7.1, 3.6] } as const;

export default {
  id: 'drones',
  areaId: 'garage',
  nameKey: 'room.garage.drones',
  center: [-13.4, -20.3],
  size: [14, 7],
  doors: [{ to: 'printing', side: 'south', at: -1.5, width: 2 }],
  requires: [
    {
      kind: 'any',
      conditions: [
        { kind: 'activity-completed', activityId: 'network-safety' },
        { kind: 'activity-completed', activityId: 'print-3d' },
      ],
    },
  ],
  colliders: [
    box(BUILD_BENCH.x, BUILD_BENCH.z, BUILD_BENCH.w, BUILD_BENCH.d),
    circle(-5.05, -2, 0.24),
    box(CONSOLE.x, CONSOLE.z, CONSOLE.w, CONSOLE.d),
    box(3.82, 0, 6.36, 7),
    // Ricarica delle batterie, mensole con le cassette, valigette.
    box(-6.74, 0.55, 0.64, 1.5),
    box(-6.72, -1.6, 0.6, 2.2),
    box(-4.83, 3.3, 2, 0.5),
    circle(-6.55, 3.05, 0.38),
  ],
  interactables: [
    {
      id: 'drone-bench',
      labelKey: 'station.drone-bench',
      position: [BUILD_BENCH.x, 0, BUILD_BENCH.z + 0.3],
      radius: 1.9,
      labelHeight: 1.6,
      highlightNode: 'drone-bench',
      availability: 'ready',
      actions: [{ labelKey: 'drone.open', kind: 'activity', activityId: 'drone-build' }],
    },
    {
      // Dopo il primo drone montato un anello della gabbia resta acceso.
      id: 'lit-ring',
      labelKey: 'station.lit-ring',
      position: [CONSOLE.x - 0.75, 0, CONSOLE.z + 1.2],
      radius: 1.1,
      labelHeight: 1.5,
      availability: 'ready',
      secret: true,
      requires: [{ kind: 'discovered', discoveryId: 'l-anello-acceso' }],
      actions: [{ labelKey: 'action.play', kind: 'play', minigameId: 'anelli-in-volo' }],
    },
  ],
  npcIds: ['tullio-droni'],
} satisfies RoomDefinition;
