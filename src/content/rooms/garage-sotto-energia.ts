import type { Collider, RoomDefinition } from '../../contracts';

// Pianta in metri dal centro della stanza, usata sia dagli ostacoli sia dalla scena: così non possono divergere.
/** La parete delle batterie. */
export const BATTERIES = { x: -0.8, z: -3.15, w: 4.2, d: 0.6 };
/** Il banco del contatore, con le prese e gli apparecchi. */
export const METER_BENCH = { x: 3.1, z: -3.05, w: 2.2, d: 0.8 };
/** Il quartiere in miniatura. */
export const TOWN = { x: -0.7, z: 2.7, w: 2.8, d: 1.2 };
/** Le piante sotto il camino di luce. */
export const GARDEN = { x: 3.7, z: 1.2, w: 1.4, d: 2.8 };
/** Il volano che gira piano, nel suo telaio. */
export const FLYWHEEL = { x: 0.3, z: -0.3, radius: 1 };
/**
 * Dove si sta per usare ogni postazione: la voce in `interactables` la aggiunge chi porta il suo gioco o il suo modulo.
 */
export const STATIONS = {
  'energy-meter': [3.1, 0, -2.2],
  town: [-0.7, 0, 1.65],
  flywheel: [-1.1, 0, -0.3],
  batteries: [-0.8, 0, -2.4],
} as const;

const box = ({ x, z, w, d }: { x: number; z: number; w: number; d: number }): Collider => ({
  kind: 'box',
  center: [x, z],
  size: [w, d],
});

/** Il laboratorio di Nives: il sole che scende dal camino di luce, le batterie e il volano. */
export default {
  id: 'energia',
  areaId: 'garage-sotto',
  nameKey: 'room.sotto.energia',
  center: [9.9, -3.7],
  size: [9, 7],
  doors: [{ to: 'nodo', side: 'west', at: 0, width: 2.2 }],
  colliders: [
    ...[BATTERIES, METER_BENCH, TOWN, GARDEN].map(box),
    { kind: 'circle' as const, center: [FLYWHEEL.x, FLYWHEEL.z] as const, radius: FLYWHEEL.radius },
  ],
  interactables: [
    {
      id: 'town',
      labelKey: 'station.town',
      position: STATIONS.town,
      radius: 0.9,
      availability: 'ready',
      actions: [
        { labelKey: 'action.play', kind: 'play', minigameId: 'sole-e-vento' },
        { labelKey: 'station.town', kind: 'activity', activityId: 'energy-peak' },
      ],
    },
    {
      id: 'flywheel',
      labelKey: 'station.flywheel',
      position: STATIONS.flywheel,
      radius: 0.9,
      availability: 'ready',
      actions: [
        { labelKey: 'action.play', kind: 'play', minigameId: 'la-spinta-giusta' },
        { labelKey: 'station.flywheel', kind: 'activity', activityId: 'energy-blackout' },
      ],
    },
    {
      id: 'energy-meter',
      labelKey: 'station.energy-meter',
      position: STATIONS['energy-meter'],
      radius: 1.2,
      availability: 'ready',
      actions: [{ labelKey: 'station.energy-meter', kind: 'activity', activityId: 'energy-meter' }],
    },
    {
      id: 'batteries',
      labelKey: 'station.batteries',
      position: STATIONS.batteries,
      radius: 0.9,
      availability: 'ready',
      actions: [{ labelKey: 'station.batteries', kind: 'activity', activityId: 'energy-sources' }],
    },
  ],
  npcIds: [],
} satisfies RoomDefinition;
