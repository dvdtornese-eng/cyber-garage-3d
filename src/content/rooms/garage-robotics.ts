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

// Le misure sono quelle di scripts/stanze/robotica.py.
/** Pedana del braccio grande, chiusa dalla barriera. */
export const CELL = { x: 0.2, z: -1.6, w: 4.2, d: 3 };
/** Banco di prova con il braccio piccolo. */
export const TEST_BENCH = { x: -3.45, z: -3.4, w: 2.4, d: 1 };
/** Il pulsante rosso di arresto sul banco di prova. */
export const STOP_BUTTON = [TEST_BENCH.x + 0.78, TEST_BENCH.z + 0.3] as const;
/** Le due piazzole dove i robottini si ricaricano, contro la parete sud. */
export const CHARGERS = { x: [2.35, 3.4], z: 3.4 } as const;

export default {
  id: 'robotics',
  areaId: 'garage',
  nameKey: 'room.garage.robotics',
  center: [5.5, -12.4],
  size: [10, 8],
  doors: [{ to: 'hangar', side: 'south', at: 0, width: 2.2 }],
  requires: [{ kind: 'activity-completed', activityId: 'led-circuit' }],
  colliders: [
    box(CELL.x, CELL.z, CELL.w, CELL.d),
    box(TEST_BENCH.x, TEST_BENCH.z, TEST_BENCH.w, TEST_BENCH.d),
    circle(-1.95, -3.35, 0.24),
    // Quadro elettrico, piano dei pezzi, scaffale.
    box(3.15, -3.78, 0.95, 0.55),
    box(4.66, -1.5, 0.75, 3.6),
    box(-4.7, 1.1, 0.6, 2.9),
    // Robottini in ricarica.
    box(2.35, 3.45, 0.7, 1),
    box(3.4, 3.45, 0.7, 1),
    circle(-4.5, 3.5, 0.35),
    circle(4.6, 3.55, 0.35),
  ],
  interactables: [
    {
      id: 'robotics-bench',
      labelKey: 'station.robotics-bench',
      position: [TEST_BENCH.x, 0, TEST_BENCH.z + 0.3],
      radius: 1.9,
      labelHeight: 1.75,
      highlightNode: 'robotics-bench',
      availability: 'ready',
      actions: [{ labelKey: 'robot.open', kind: 'activity', activityId: 'robot-arm' }],
    },
    {
      // A braccio finito, davanti alla barriera: il peso che il braccio tiene appeso.
      id: 'robotics-weight',
      labelKey: 'station.robotics-weight',
      position: [CELL.x, 0, CELL.z + CELL.d / 2 + 0.35],
      radius: 1.3,
      labelHeight: 1.6,
      availability: 'ready',
      secret: true,
      requires: [{ kind: 'activity-completed', activityId: 'robot-arm' }],
      actions: [{ labelKey: 'action.play', kind: 'play', minigameId: 'non-farlo-dondolare' }],
    },
    {
      id: 'emergency-stop',
      labelKey: 'station.emergency-stop',
      position: [STOP_BUTTON[0], 0, STOP_BUTTON[1] + 0.3],
      radius: 0.8,
      availability: 'ready',
      secret: true,
      requires: [{ kind: 'not', condition: { kind: 'discovered', discoveryId: 'il-pulsante-rosso' } }],
      actions: [{ labelKey: 'action.press-stop', kind: 'discover', discoveryId: 'il-pulsante-rosso' }],
    },
  ],
  npcIds: [],
} satisfies RoomDefinition;
