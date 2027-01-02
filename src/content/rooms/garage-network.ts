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

// Le misure sono quelle di scripts/stanze/rete.py.
/** Tavolo delle reti, sotto la finestra a est. */
export const NET_BENCH = { x: 4.2, z: -0.4, w: 0.95, d: 3 };
/** Piedistallo del lucchetto di luce. */
export const PEDESTAL = { x: 0.4, z: 1, radius: 0.72 };
/** Tre pezzi di plancia: centro, giro e larghezza. */
export const DESKS = [-1, 0, 1].map((side) => {
  const turn = 0.42;
  const width = side ? 1.25 : 1.5;
  return {
    x: 0.4 + side * (0.77 + (Math.cos(turn) * width) / 2),
    z: -1.95 + Math.abs(side) * ((Math.sin(turn) * width) / 2 + 0.02),
    turn: -side * turn,
  };
});
/** Fila degli armadi dei server. */
export const RACKS = { x: 0.7, z: 3.62, step: 0.94, count: 5 };
/** L'armadio che lampeggia a parole, col cartello della legenda sopra. */
export const SIGNAL = [RACKS.x, RACKS.z - 0.39] as const;

export default {
  id: 'network',
  areaId: 'garage',
  nameKey: 'room.garage.network',
  center: [15.65, -12.4],
  size: [9.5, 8],
  doors: [{ to: 'robotics', side: 'west', at: 1.6, width: 2 }],
  requires: [{ kind: 'activity-completed', activityId: 'robot-arm' }],
  colliders: [
    box(NET_BENCH.x, NET_BENCH.z, NET_BENCH.w, NET_BENCH.d),
    circle(PEDESTAL.x, PEDESTAL.z, PEDESTAL.radius),
    // La piastrella alzata del pavimento, col vano aperto.
    circle(-3.6, -2.1, 0.55),
    box(0.4, -1.95, 1.6, 0.9),
    box(-0.95, -1.72, 1.25, 1.2),
    box(1.75, -1.72, 1.25, 1.2),
    circle(0.05, -1.12, 0.24),
    circle(1.9, -0.86, 0.24),
    // Armadi dei server e raffreddamento.
    box(RACKS.x, RACKS.z, RACKS.step * RACKS.count, 0.76),
    box(4.05, 3.6, 1.05, 0.8),
    // Mobile basso sotto i lucchetti.
    box(-4.45, -1.75, 0.65, 2.8),
    circle(-4.4, 3.55, 0.35),
    circle(4.35, -3.55, 0.35),
  ],
  interactables: [
    {
      id: 'network-bench',
      labelKey: 'station.network-bench',
      position: [NET_BENCH.x - 0.3, 0, NET_BENCH.z],
      radius: 1.9,
      labelHeight: 1.6,
      highlightNode: 'network-bench',
      availability: 'ready',
      actions: [
        { labelKey: 'net.open', kind: 'activity', activityId: 'network-safety' },
        { labelKey: 'mg.combo.open', kind: 'play', minigameId: 'la-combinazione' },
      ],
    },
    {
      // Davanti alla plancia: qualcuno bussa.
      id: 'network-door',
      labelKey: 'station.network-door',
      position: [0.4, 0, -0.95],
      radius: 1.2,
      labelHeight: 1.7,
      availability: 'ready',
      secret: true,
      actions: [
        { labelKey: 'action.play', kind: 'play', minigameId: 'chi-ha-bussato' },
        { labelKey: 'mg-unseen.open', kind: 'play', minigameId: 'senza-farti-vedere' },
      ],
    },
    {
      id: 'server-lights',
      labelKey: 'station.server-lights',
      position: [SIGNAL[0], 0, SIGNAL[1] - 0.6],
      radius: 1.1,
      availability: 'ready',
      secret: true,
      requires: [{ kind: 'not', condition: { kind: 'discovered', discoveryId: 'le-luci-dei-server' } }],
      actions: [{ labelKey: 'action.watch-lights', kind: 'discover', discoveryId: 'le-luci-dei-server' }],
    },
  ],
  npcIds: ['miro-rete'],
} satisfies RoomDefinition;
