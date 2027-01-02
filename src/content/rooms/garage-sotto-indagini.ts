import type { Collider, RoomDefinition } from '../../contracts';

// Pianta in metri dal centro della stanza, usata sia dagli ostacoli sia dalla scena: così non possono divergere.
/** Il tavolo luminoso, al centro. */
export const LIGHT_TABLE = { x: -0.6, z: 0.2, w: 2.2, d: 1.2 };
/** La bacheca delle prove, sulla parete ovest. */
export const BOARD = { x: -4.4, z: 0, w: 0.2, d: 4 };
/** Il banco delle copie, contro la parete nord. */
export const COPY_BENCH = { x: -1.5, z: -3.05, w: 3, d: 0.8 };
/** La scrivania della carta. */
export const PAPER_DESK = { x: 3.2, z: -2.9, w: 1.6, d: 0.8 };
/** La parete dei cassetti, fino al soffitto. */
export const DRAWERS = { x: -1.4, z: 3.2, w: 5.8, d: 0.6 };
/**
 * Dove si sta per usare ogni postazione: la voce in `interactables` la aggiunge chi porta il suo gioco o il suo modulo.
 */
export const STATIONS = {
  'light-table': [-0.6, 0, 1.25],
  'evidence-board': [-3.75, 0, 0],
  'copy-bench': [-1.5, 0, -2.2],
  'paper-desk': [3.2, 0, -2.1],
  'card-drawers': [-1.4, 0, 2.45],
} as const;

const box = ({ x, z, w, d }: { x: number; z: number; w: number; d: number }): Collider => ({
  kind: 'box',
  center: [x, z],
  size: [w, d],
});

/** L'archivio di Elio: quasi buio, con la luce che viene dal tavolo. */
export default {
  id: 'indagini',
  areaId: 'garage-sotto',
  nameKey: 'room.sotto.indagini',
  center: [-9.9, 3.7],
  size: [9, 7],
  doors: [{ to: 'nodo', side: 'east', at: 0, width: 2.2 }],
  colliders: [LIGHT_TABLE, BOARD, COPY_BENCH, PAPER_DESK, DRAWERS].map(box),
  interactables: [
    {
      // I cassetti delle foto: il favore di Elio, che compare quando lo chiede.
      id: 'card-drawers',
      labelKey: 'station.card-drawers',
      position: [-1.4, 0, 2.55],
      radius: 2,
      availability: 'ready',
      requires: [
        { kind: 'favour-offered', favourId: 'il-cassetto-sbagliato' },
        { kind: 'not', condition: { kind: 'activity-completed', activityId: 'il-cassetto-sbagliato' } },
      ],
      actions: [
        { labelKey: 'station.card-drawers.open', kind: 'activity', activityId: 'il-cassetto-sbagliato' },
      ],
    },
    {
      id: 'copy-bench',
      labelKey: 'station.copy-bench',
      position: [-1.5, 0, -2.2],
      radius: 2,
      availability: 'ready',
      actions: [{ labelKey: 'station.copy-bench.open', kind: 'activity', activityId: 'untouched-original' }],
    },
    {
      id: 'paper-desk',
      labelKey: 'station.paper-desk',
      position: [3.2, 0, -2.2],
      radius: 2,
      availability: 'ready',
      actions: [
        { labelKey: 'station.paper-desk.open', kind: 'activity', activityId: 'what-vanishes-first' },
        { labelKey: 'action.play', kind: 'play', minigameId: 'il-foglio-strappato' },
      ],
    },
    {
      id: 'light-table',
      labelKey: 'station.light-table',
      position: [-0.6, 0, 1.25],
      radius: 2,
      availability: 'ready',
      actions: [
        { labelKey: 'station.light-table.open', kind: 'activity', activityId: 'photo-clues' },
        { labelKey: 'action.play', kind: 'play', minigameId: 'la-linea-del-tempo' },
      ],
    },
    {
      id: 'evidence-board',
      labelKey: 'station.evidence-board',
      position: [-3.75, 0, 0],
      radius: 2,
      availability: 'ready',
      actions: [{ labelKey: 'station.evidence-board.open', kind: 'activity', activityId: 'missing-sign' }],
    },
  ],
  npcIds: ['elio'],
} satisfies RoomDefinition;
