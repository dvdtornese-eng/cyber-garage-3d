import type { Collider, RoomDefinition } from '../../contracts';

// Pianta in metri dal centro della stanza, usata sia dagli ostacoli sia dalla scena: così non possono divergere.
/** La parete delle radio, a est. */
export const RADIO_WALL = { x: 4.25, z: 0.2, w: 0.5, d: 4.6 };
/** Il banco dell'oscilloscopio, contro la parete sud. */
export const SCOPE_BENCH = { x: 0.6, z: 3.05, w: 3, d: 0.8 };
/** La cabina del tasto telegrafico, con la finestrella. */
export const KEY_BOOTH = { x: -3.5, z: -2.7, w: 1.7, d: 1.4 };
/** La rastrelliera delle antenne da portare a mano. */
export const ANTENNAS = { x: -3.3, z: 3.1, w: 1.8, d: 0.6 };
/** Il cavalletto sotto la parabola. */
export const DISH = { x: 1, z: -1.1, radius: 1.1 };
/**
 * Dove si sta per usare ogni postazione: la voce in `interactables` la aggiunge chi porta il suo gioco o il suo modulo.
 */
export const STATIONS = {
  'radio-scope': [0.6, 0, 2.2],
  'key-booth': [-3.5, 0, -1.55],
  'antenna-rack': [-3.3, 0, 2.35],
  dish: [-0.55, 0, -1.1],
} as const;

const box = ({ x, z, w, d }: { x: number; z: number; w: number; d: number }): Collider => ({
  kind: 'box',
  center: [x, z],
  size: [w, d],
});

/** Il laboratorio di Tullio: radio di ogni epoca, sughero e una parabola appesa a un paranco. */
export default {
  id: 'radio',
  areaId: 'garage-sotto',
  nameKey: 'room.sotto.radio',
  center: [9.9, 3.7],
  size: [9, 7],
  doors: [{ to: 'nodo', side: 'west', at: 0, width: 2.2 }],
  colliders: [
    ...[RADIO_WALL, SCOPE_BENCH, KEY_BOOTH, ANTENNAS].map(box),
    { kind: 'circle' as const, center: [DISH.x, DISH.z] as const, radius: DISH.radius },
  ],
  interactables: [
    {
      id: 'radio-scope',
      labelKey: 'station.radio-scope',
      position: [0.6, 0, 2.2],
      radius: 1.6,
      availability: 'ready',
      actions: [{ labelKey: 'action.play', kind: 'play', minigameId: 'l-eco' }],
    },
    {
      id: 'key-booth',
      labelKey: 'station.key-booth',
      position: [-3.5, 0, -1.55],
      radius: 1.6,
      availability: 'ready',
      actions: [{ labelKey: 'action.play', kind: 'play', minigameId: 'punto-e-linea' }],
    },
  ],
  npcIds: [],
} satisfies RoomDefinition;
