import type { Collider, RoomDefinition } from '../../contracts';

// Pianta in metri dal centro della stanza, usata sia dagli ostacoli sia dalla scena: così non possono divergere.
/** Il vano tondo di vetro da cui scendono i cavi, nella colonna di luce. */
export const WELL = { x: 0, z: -1.2, radius: 1.5 };
/** Le porte, nella parete sud. */
export const LIFT = { x: 0, z: 7.2, width: 2.2 };
/** Le panche lungo i fianchi, fra una porta e l'altra. */
export const BENCHES = [
  { x: -4.55, z: 0, w: 0.7, d: 2 },
  { x: 4.55, z: 0, w: 0.7, d: 2 },
] as const;

const box = ({ x, z, w, d }: { x: number; z: number; w: number; d: number }): Collider => ({
  kind: 'box',
  center: [x, z],
  size: [w, d],
});

/** L'atrio del piano di sotto: ogni stanza si affaccia qui e dichiara lei la sua porta. */
export default {
  id: 'nodo',
  areaId: 'garage-sotto',
  nameKey: 'room.sotto.nodo',
  center: [0, 0],
  size: [10, 14.4],
  doors: [],
  colliders: [{ kind: 'circle', center: [WELL.x, WELL.z], radius: WELL.radius }, ...BENCHES.map(box)],
  interactables: [
    {
      id: 'ascensore-su',
      labelKey: 'station.ascensore',
      position: [LIFT.x, 0, LIFT.z - 0.5],
      radius: 1.4,
      labelHeight: 2.4,
      highlightNode: 'ascensore',
      availability: 'ready',
      actions: [{ labelKey: 'action.up', kind: 'travel', areaId: 'garage', spawnId: 'ascensore' }],
    },
  ],
  npcIds: [],
} satisfies RoomDefinition;
