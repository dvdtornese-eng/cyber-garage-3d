import type { Collider, RoomDefinition } from '../../contracts';

// Pianta in metri dal centro della stanza, usata sia dagli ostacoli sia dalla scena: così non possono divergere.
/** Il banco delle due telecamere, distanti quanto due occhi. */
export const CAMERAS = { x: -3.2, z: -2.9, w: 2.2, d: 0.8 };
/** La parete dei visori e dei guanti. */
export const WARDROBE = { x: 4.35, z: -1.4, w: 0.5, d: 2.6 };
/** Il divano di chi aspetta il turno. */
export const SOFA = { x: 3.3, z: 2.75, w: 2.2, d: 0.9 };
/** La pedana ad anello con il visore appeso. */
export const RING = { x: 0.9, z: -0.9, radius: 1.3 };
/**
 * Dove si sta per usare ogni postazione: la voce in `interactables` la aggiunge chi porta il suo gioco o il suo modulo.
 */
export const STATIONS = {
  'eye-cameras': [-3.2, 0, -2.05],
  'vr-ring': [0.9, 0, 0.85],
  'vr-wall': [3.65, 0, -1.4],
} as const;

const box = ({ x, z, w, d }: { x: number; z: number; w: number; d: number }): Collider => ({
  kind: 'box',
  center: [x, z],
  size: [w, d],
});

/** La stanza bianca di Amal: la griglia si accende sotto i piedi e le pareti diventano il mondo del gioco. */
export default {
  id: 'virtuale',
  areaId: 'garage-sotto',
  nameKey: 'room.sotto.virtuale',
  center: [4.9, -11.1],
  size: [9.4, 7],
  doors: [{ to: 'nodo', side: 'south', at: -2.3, width: 2.2 }],
  colliders: [
    ...[CAMERAS, WARDROBE, SOFA].map(box),
    { kind: 'circle' as const, center: [RING.x, RING.z] as const, radius: RING.radius },
  ],
  interactables: [
    {
      id: 'vr-ring',
      labelKey: 'station.vr-ring',
      position: STATIONS['vr-ring'],
      radius: 0.9,
      availability: 'ready',
      actions: [
        { labelKey: 'action.play', kind: 'play', minigameId: 'il-ponte-storto' },
        { labelKey: 'station.vr-ring', kind: 'activity', activityId: 'virtual-comfort' },
        { labelKey: 'station.vr-ring', kind: 'activity', activityId: 'virtual-room' },
      ],
    },
    {
      id: 'visore-appeso',
      labelKey: 'station.vr-wall',
      position: STATIONS['vr-wall'],
      radius: 0.9,
      availability: 'ready',
      actions: [
        { labelKey: 'action.play', kind: 'play', minigameId: 'a-tempo' },
        { labelKey: 'station.vr-wall', kind: 'activity', activityId: 'virtual-space' },
      ],
    },
    {
      id: 'eye-cameras',
      labelKey: 'station.eye-cameras',
      position: STATIONS['eye-cameras'],
      radius: 1.2,
      availability: 'ready',
      actions: [{ labelKey: 'station.eye-cameras', kind: 'activity', activityId: 'virtual-eyes' }],
    },
  ],
  npcIds: [],
} satisfies RoomDefinition;
