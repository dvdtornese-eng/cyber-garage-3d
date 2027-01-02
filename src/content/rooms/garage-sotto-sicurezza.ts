import type { Collider, RoomDefinition } from '../../contracts';

// Pianta in metri dal centro della stanza, usata sia dagli ostacoli sia dalla scena: così non possono divergere.
/** Il portellone tondo aperto a metà, con la nicchia delle chiavi. */
export const VAULT = { x: -4.1, z: -1.6, w: 0.8, d: 2 };
/** Il banco delle serrature, contro la parete nord. */
export const LOCK_BENCH = { x: -0.6, z: -2.95, w: 3, d: 0.8 };
/** Il tavolo con il plastico della rete. */
export const NET_TABLE = { x: -0.4, z: 0.5, w: 2, d: 1.3 };
/** Il banco dell'ingresso, con il tornello. */
export const DESK = { x: 2.9, z: 2.5, w: 1.6, d: 0.8 };
/** La parete dei cento lucchetti. */
export const PADLOCKS = { x: -1.4, z: 3.35, w: 4.6, d: 0.3 };
/** L'armadio degli attrezzi. */
export const CABINET = { x: 3.9, z: -2.9, w: 0.9, d: 0.8 };
/** Il tornello a tre bracci, fra il banco dell'ingresso e la porta. */
export const TURNSTILE = { x: 3.4, z: 1.45, radius: 0.45 };
/**
 * Dove si sta per usare ogni postazione: la voce in `interactables` la aggiunge chi porta il suo gioco o il suo modulo.
 */
export const STATIONS = {
  'lock-bench': [-0.6, 0, -2.1],
  'net-model': [-0.4, 0, 1.6],
  turnstile: [2.45, 0, 1.3],
  'padlock-wall': [-1.4, 0, 2.75],
} as const;

const box = ({ x, z, w, d }: { x: number; z: number; w: number; d: number }): Collider => ({
  kind: 'box',
  center: [x, z],
  size: [w, d],
});

/** La bottega di Vera: serrature, permessi e la rete in miniatura. */
export default {
  id: 'sicurezza',
  areaId: 'garage-sotto',
  nameKey: 'room.sotto.sicurezza',
  center: [-9.9, -3.7],
  size: [9, 7],
  doors: [{ to: 'nodo', side: 'east', at: 0, width: 2.2 }],
  colliders: [
    ...[VAULT, LOCK_BENCH, NET_TABLE, DESK, PADLOCKS, CABINET].map(box),
    { kind: 'circle', center: [TURNSTILE.x, TURNSTILE.z], radius: TURNSTILE.radius },
  ],
  interactables: [
    {
      // La parete dei lucchetti: sempre visibile. Il favore di Vera si offre qui (activitiesAt), il portachiavi è l'azione fissa.
      id: 'padlock-wall',
      labelKey: 'station.padlock-wall',
      position: [-1.4, 0, 2.85],
      radius: 2,
      availability: 'ready',
      actions: [{ labelKey: 'station.padlock-wall.open', kind: 'activity', activityId: 'keyring' }],
    },
    {
      id: 'lock-bench',
      labelKey: 'station.lock-bench',
      position: [-0.6, 0, -2.2],
      radius: 2,
      availability: 'ready',
      actions: [{ labelKey: 'station.lock-bench.open', kind: 'activity', activityId: 'lock-strength' }],
    },
    {
      id: 'turnstile',
      labelKey: 'station.turnstile',
      position: [2.9, 0, 1.75],
      radius: 2,
      availability: 'ready',
      actions: [
        { labelKey: 'station.turnstile.night', kind: 'activity', activityId: 'night-login' },
        { labelKey: 'station.turnstile.holiday', kind: 'activity', activityId: 'vera-holiday' },
        { labelKey: 'action.play', kind: 'play', minigameId: 'chi-passa' },
      ],
    },
  ],
  npcIds: ['vera'],
} satisfies RoomDefinition;
