import type { Collider, RoomDefinition } from '../../contracts';

// Pianta in metri dal centro della stanza, usata sia dagli ostacoli sia dalla scena: così non possono divergere.
/** La fila di armadi a ovest del corridoio. */
export const ROW_WEST = { x: -3.05, z: -1, w: 1.1, d: 4.4 };
/** La fila di armadi a est. Fra le due passa il corridoio dei dischi, largo 1,9 m. */
export const ROW_EAST = { x: -0.05, z: -1, w: 1.1, d: 4.4 };
/** Il quadro dei cavi, sulla parete ovest. */
export const CABLES = { x: -4.55, z: 1.9, w: 0.3, d: 2 };
/** La Nonna: il primo server del Garage, ancora acceso. */
export const GRANNY = { x: 3.9, z: -2.7, w: 1.3, d: 1 };
/** La scrivania di Irene, sulla parete est. */
export const DESK = { x: 3.9, z: 1.2, w: 0.9, d: 2 };
/**
 * Dove si sta per usare ogni postazione: la voce in `interactables` la aggiunge chi porta il suo gioco o il suo modulo.
 */
export const STATIONS = {
  'server-desk': [3, 0, 1.2],
  'server-aisle': [-1.55, 0, -0.4],
  'cable-board': [-3.95, 0, 1.9],
  granny: [3.9, 0, -1.75],
} as const;

const box = ({ x, z, w, d }: { x: number; z: number; w: number; d: number }): Collider => ({
  kind: 'box',
  center: [x, z],
  size: [w, d],
});

/** La sala server di Irene: due file di armadi, freddo e luce da sotto il pavimento. */
export default {
  id: 'server',
  areaId: 'garage-sotto',
  nameKey: 'room.sotto.server',
  center: [-4.9, -11.1],
  size: [9.4, 7],
  doors: [{ to: 'nodo', side: 'south', at: 2.3, width: 2.2 }],
  colliders: [...[ROW_WEST, ROW_EAST, CABLES, GRANNY, DESK].map(box)],
  interactables: [
    {
      id: 'dischi-armadio',
      labelKey: 'station.server-aisle',
      position: STATIONS['server-aisle'],
      radius: 0.9,
      availability: 'ready',
      actions: [
        { labelKey: 'action.play', kind: 'play', minigameId: 'dischi-al-volo' },
        { labelKey: 'station.server-aisle', kind: 'activity', activityId: 'server-cooling' },
      ],
    },
    {
      id: 'server-desk',
      labelKey: 'station.server-desk',
      position: STATIONS['server-desk'],
      radius: 1.2,
      availability: 'ready',
      actions: [{ labelKey: 'station.server-desk', kind: 'activity', activityId: 'server-requests' }],
    },
    {
      id: 'granny',
      labelKey: 'station.granny',
      position: STATIONS.granny,
      radius: 0.9,
      availability: 'ready',
      actions: [{ labelKey: 'station.granny', kind: 'activity', activityId: 'server-night' }],
    },
    {
      id: 'cable-board',
      labelKey: 'station.cable-board',
      position: STATIONS['cable-board'],
      radius: 0.9,
      availability: 'ready',
      actions: [{ labelKey: 'station.cable-board', kind: 'activity', activityId: 'server-backup' }],
    },
  ],
  npcIds: [],
} satisfies RoomDefinition;
