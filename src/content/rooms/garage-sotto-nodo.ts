import type { Collider, RoomDefinition } from '../../contracts';

// Pianta in metri dal centro della stanza, usata sia dagli ostacoli sia dalla scena: così non possono divergere.
/** Il vano tondo di vetro da cui scendono i cavi, nella colonna di luce. */
export const WELL = { x: 0, z: 0, radius: 1.5 };
/** Le porte, nella parete sud. */
export const LIFT = { x: 0, z: 7.2, width: 2.2 };
/** Le due panche curve ai lati del vano: cerchi lungo l'arco, a questi gradi dall'asse est-ovest. */
export const BENCHES = { radius: 2.95, seat: 0.28, angles: [-26, -13, 0, 13, 26] } as const;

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

const benches = [-1, 1].flatMap((side) =>
  BENCHES.angles.map((degrees) => {
    const turn = (degrees * Math.PI) / 180;
    return circle(side * BENCHES.radius * Math.cos(turn), BENCHES.radius * Math.sin(turn), BENCHES.seat);
  }),
);

/** Ciò che sta lungo le pareti: armadietti, casse, attrezzi e i pilastri negli angoli tagliati. */
const edges = [
  box(-4.75, 0, 0.5, 3),
  box(4.65, -0.55, 0.5, 4.1),
  box(0, -6.95, 3, 0.3),
  box(-4.1, -6.2, 1.6, 1.8),
  box(3.3, 5.6, 1.4, 1),
  circle(4.6, -6.8, 0.8),
  circle(4.6, 6.8, 0.8),
  circle(-4.6, 6.8, 0.8),
];

/** L'atrio del piano di sotto: ogni stanza si affaccia qui e dichiara lei la sua porta. */
export default {
  id: 'nodo',
  areaId: 'garage-sotto',
  nameKey: 'room.sotto.nodo',
  center: [0, 0],
  size: [10, 14.4],
  doors: [],
  colliders: [circle(WELL.x, WELL.z, WELL.radius), ...benches, ...edges],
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
