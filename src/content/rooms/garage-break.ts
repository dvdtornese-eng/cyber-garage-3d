import type { Collider, Pose, RoomDefinition } from '../../contracts';

// Pianta in metri dal centro della stanza, usata sia dagli ostacoli sia dalla scena.
const CENTER = [15.4, 0] as const;
/** Distributori contro la parete nord. */
export const MACHINES = [
  { x: -1.1, z: -5.5, w: 1.3, d: 0.8 },
  { x: 0.5, z: -5.5, w: 1.3, d: 0.8 },
] as const;
export const COUNTER = { x: 4.55, z: -2.2, w: 0.8, d: 2.8 };
export const STOOLS = [
  [3.7, -3],
  [3.7, -1.4],
] as const;
export const STOOL_RADIUS = 0.25;
export const TABLES = [
  [0.2, 0.7],
  [-2.4, -2.1],
] as const;
export const TABLE_RADIUS = 0.55;
/** Due sedie per tavolino, una di fronte all'altra. */
export const CHAIRS = TABLES.flatMap(([x, z]) => [[x - 1.1, z] as const, [x + 1.1, z] as const]);
export const CHAIR_RADIUS = 0.25;
export const SOFA = { x: 2.6, z: 5.35, w: 2.8, d: 0.9 };
export const COFFEE_TABLE = { x: 2.6, z: 3.95, radius: 0.45 };
export const FOOSBALL = { x: 2.9, z: 0.95, w: 1.3, d: 0.9 };
/** La pallina persa: sotto il tavolino, dalla parte di chi arriva, fra una gamba e l'altra. */
export const BALL = [COFFEE_TABLE.x + 0.17, COFFEE_TABLE.z - 0.24] as const;
/** Il cestino di carta, accanto alla testata nord del bancone. */
export const BASKET = [3.6, -4.1] as const;
/** La palla di carta che lo ha mancato, per terra dall'altra testata. */
export const PAPER = [3.4, -0.5] as const;
/** La moneta incastrata dietro il vetro delle bevande, e dove ci si mette per guardarla. */
export const COIN = [MACHINES[0].x + 0.12, 1.3, MACHINES[0].z + MACHINES[0].d / 2] as const;
const VENDING = [MACHINES[0].x - 0.16, MACHINES[0].z + MACHINES[0].d / 2 + 0.4] as const;
/** Lo zaino lasciato a terra, accanto al primo tavolino: è nella stanza di Blender. */
export const BAG = [TABLES[0][0] - 1.55, TABLES[0][1] + 0.32] as const;
/** Il mobile dei giochi, contro la parete est: fronte a ovest. */
export const GAMES_CABINET = { x: 4.6, z: 2.6, w: 0.65, d: 0.72 };
export const PLANTS = [
  [-4.5, -5.5],
  [4.5, -5.5],
  [4.5, 5.5],
  [-4.5, 5.5],
] as const;
export const PLANT_RADIUS = 0.35;
/** Mensola dei cappotti con la panchetta sotto, sulla parete ovest. */
export const COAT_RACK = { x: -4.88, z: -2.9, w: 0.45, d: 2.1 };

/**
 * Nella posa seduta il bacino sta 0,30 m dietro l'origine del modello: chi si siede mette l'origine davanti
 * al sedile di altrettanto, meno il poco che separa il bacino dallo schienale.
 */
const SEAT_REACH = 0.25;
const seat = (x: number, z: number, heading: number): Pose => ({
  position: [
    CENTER[0] + x + Math.sin(heading) * SEAT_REACH,
    0,
    CENTER[1] + z + Math.cos(heading) * SEAT_REACH,
  ],
  heading,
});

const EAST = Math.PI / 2;
const [firstLeft, firstRight] = [seat(...CHAIRS[0]!, EAST), seat(...CHAIRS[1]!, -EAST)];
const [sofaLeft, sofaRight] = [
  seat(SOFA.x - 0.7, SOFA.z - 0.1, Math.PI),
  seat(SOFA.x + 0.7, SOFA.z - 0.1, Math.PI),
];

/** Chi si siede in `host` ha accanto il posto `guest`, per chi vuole fare due chiacchiere. */
export const SEATS = [
  // Al tavolino ci si guarda in faccia: si inquadra di lato. Sul divano si sta fianco a fianco: di fronte.
  { host: firstLeft, guest: { ...firstRight, view: Math.PI } },
  { host: sofaLeft, guest: { ...sofaRight, view: 0 } },
] as const;

const circle = (center: readonly [number, number], radius: number): Collider => ({
  kind: 'circle',
  center,
  radius,
});

export default {
  id: 'break',
  areaId: 'garage',
  nameKey: 'room.garage.break',
  center: CENTER,
  size: [10, 12],
  doors: [{ to: 'hangar', side: 'west', at: 3, width: 2.2 }],
  colliders: [
    ...[...MACHINES, COUNTER, SOFA, COAT_RACK, FOOSBALL, GAMES_CABINET].map(({ x, z, w, d }) => ({
      kind: 'box' as const,
      center: [x, z] as const,
      size: [w, d] as const,
    })),
    ...STOOLS.map((center) => circle(center, STOOL_RADIUS)),
    ...TABLES.map((center) => circle(center, TABLE_RADIUS)),
    ...CHAIRS.map((center) => circle(center, CHAIR_RADIUS)),
    circle([COFFEE_TABLE.x, COFFEE_TABLE.z], COFFEE_TABLE.radius),
    ...PLANTS.map((center) => circle(center, PLANT_RADIUS)),
    circle(BASKET, 0.2),
  ],
  interactables: [
    {
      id: 'football-empty',
      labelKey: 'station.football-empty',
      position: [FOOSBALL.x, 0, FOOSBALL.z],
      radius: 1.5,
      availability: 'ready',
      requires: [{ kind: 'not', condition: { kind: 'discovered', discoveryId: 'la-pallina-sparita' } }],
      actions: [{ labelKey: 'action.ask-lina', kind: 'talk', npcId: 'lina' }],
    },
    {
      id: 'lost-ball',
      labelKey: 'station.lost-ball',
      position: [BALL[0], 0, BALL[1]],
      radius: 1,
      availability: 'ready',
      secret: true,
      requires: [{ kind: 'not', condition: { kind: 'discovered', discoveryId: 'la-pallina-sparita' } }],
      actions: [{ labelKey: 'action.take-ball', kind: 'discover', discoveryId: 'la-pallina-sparita' }],
    },
    {
      id: 'football',
      labelKey: 'station.football',
      position: [FOOSBALL.x, 0, FOOSBALL.z],
      radius: 1.5,
      availability: 'ready',
      requires: [{ kind: 'discovered', discoveryId: 'la-pallina-sparita' }],
      actions: [{ labelKey: 'action.play-football', kind: 'play', minigameId: 'table-football' }],
    },
    {
      id: 'paper-ball',
      labelKey: 'station.paper-ball',
      position: [PAPER[0], 0, PAPER[1]],
      radius: 1,
      availability: 'ready',
      secret: true,
      requires: [{ kind: 'not', condition: { kind: 'discovered', discoveryId: 'la-palla-di-carta' } }],
      actions: [{ labelKey: 'action.take-paper', kind: 'discover', discoveryId: 'la-palla-di-carta' }],
    },
    {
      id: 'paper-basket',
      labelKey: 'station.paper-basket',
      position: [BASKET[0], 0, BASKET[1]],
      radius: 1.3,
      availability: 'ready',
      secret: true,
      requires: [{ kind: 'discovered', discoveryId: 'la-palla-di-carta' }],
      actions: [{ labelKey: 'action.play-basket', kind: 'play', minigameId: 'canestro-di-carta' }],
    },
    {
      id: 'stuck-coin',
      labelKey: 'station.stuck-coin',
      position: [VENDING[0], 0, VENDING[1]],
      radius: 1,
      availability: 'ready',
      secret: true,
      requires: [{ kind: 'not', condition: { kind: 'discovered', discoveryId: 'la-moneta-incastrata' } }],
      actions: [{ labelKey: 'action.look-coin', kind: 'discover', discoveryId: 'la-moneta-incastrata' }],
    },
    {
      id: 'vending-game',
      labelKey: 'station.vending-game',
      position: [VENDING[0], 0, VENDING[1]],
      radius: 1,
      availability: 'ready',
      secret: true,
      requires: [{ kind: 'discovered', discoveryId: 'la-moneta-incastrata' }],
      actions: [{ labelKey: 'action.play-coin', kind: 'play', minigameId: 'la-moneta' }],
    },
    {
      // Compare quando Teo ha chiesto di chi è.
      id: 'teo-backpack',
      labelKey: 'station.teo-backpack',
      position: [BAG[0], 0, BAG[1]],
      radius: 1,
      availability: 'ready',
      requires: [
        { kind: 'favour-offered', favourId: 'lo-zaino-dimenticato' },
        { kind: 'not', condition: { kind: 'activity-completed', activityId: 'forgotten-bag' } },
      ],
      actions: [{ labelKey: 'forgottenbag.title', kind: 'activity', activityId: 'forgotten-bag' }],
    },
    {
      // Compare quando Lina ha chiesto i turni.
      id: 'break-turns',
      labelKey: 'station.break-turns',
      position: [COFFEE_TABLE.x - 0.4, 0, COFFEE_TABLE.z],
      radius: 1,
      availability: 'ready',
      requires: [
        { kind: 'favour-offered', favourId: 'il-divano-occupato' },
        { kind: 'not', condition: { kind: 'activity-completed', activityId: 'break-turns' } },
      ],
      actions: [{ labelKey: 'breakturns.title', kind: 'activity', activityId: 'break-turns' }],
    },
  ],
  npcIds: ['lina', 'teo'],
} satisfies RoomDefinition;
