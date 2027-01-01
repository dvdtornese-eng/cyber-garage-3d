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

// Le misure sono quelle di scripts/stanze/stampa.py.
/** Stampante grande al centro: `rail` è la corsa del carro dal mezzo, `bed` l'altezza del piatto. */
export const PRINTER = { x: 0.7, z: -0.7, size: 2.4, rail: 0.86, bed: 0.42 };
/** Banco delle prove, contro la parete sud. */
export const TEST_BENCH = { x: 1.75, z: 4.35, w: 3, d: 0.95 };

export default {
  id: 'printing',
  areaId: 'garage',
  nameKey: 'room.garage.printing',
  center: [-16.4, -11.4],
  size: [8, 10],
  doors: [{ to: 'ideas', side: 'south', at: -3, width: 1.7 }],
  requires: [
    {
      kind: 'any',
      conditions: [
        { kind: 'activity-completed', activityId: 'led-circuit' },
        { kind: 'activity-completed', activityId: 'concept-map' },
      ],
    },
  ],
  colliders: [
    box(PRINTER.x, PRINTER.z, PRINTER.size, PRINTER.size),
    box(TEST_BENCH.x, TEST_BENCH.z, TEST_BENCH.w, TEST_BENCH.d),
    circle(0.8, 3.4, 0.24),
    // Banco delle stampanti, cassettiera delle bobine, camera di indurimento.
    box(-3.55, -1.35, 0.9, 6),
    box(3.72, -0.9, 0.6, 5),
    box(3.35, -4.45, 1.2, 0.95),
    circle(-1.35, 4.55, 0.35),
    circle(-3.6, -4.7, 0.35),
  ],
  interactables: [
    {
      id: 'printing-bench',
      labelKey: 'station.printing-bench',
      position: [TEST_BENCH.x, 0, TEST_BENCH.z - 0.3],
      radius: 1.9,
      labelHeight: 1.6,
      highlightNode: 'printing-bench',
      availability: 'ready',
      actions: [{ labelKey: 'print.open', kind: 'activity', activityId: 'print-3d' }],
    },
    {
      // Davanti alla stampante grande: l'ugello non torna a posto.
      id: 'printing-layers',
      labelKey: 'station.printing-layers',
      position: [PRINTER.x, 0, PRINTER.z + PRINTER.size / 2 + 0.35],
      radius: 1.2,
      labelHeight: 1.6,
      availability: 'ready',
      secret: true,
      actions: [{ labelKey: 'action.play', kind: 'play', minigameId: 'strato-su-strato' }],
    },
  ],
  npcIds: [],
} satisfies RoomDefinition;
