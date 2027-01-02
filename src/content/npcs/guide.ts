import type { NpcDefinition, RoomDefinition, RoutineStep, Vec3 } from '../../contracts';
import { post, type GestureName, type Post } from '../../animation/gesture';
import energia, * as power from '../rooms/garage-sotto-energia';
import server, * as racks from '../rooms/garage-sotto-server';
import radio, * as waves from '../rooms/garage-sotto-radio';
import virtuale, * as vr from '../rooms/garage-sotto-virtuale';

// Le guide dei corsi (Macchine che non dormono, Da dove arriva la corrente, Mondi che stanno in piedi, Un messaggio
// nell'aria). Ognuna fa il giro delle postazioni della sua stanza. I modelli sono provvisori; le battute le scrive
// il Progetto: qui non ce ne sono ancora.

/** Una tappa: dove si sta, verso che cosa si guarda, che gesto si fa e per quanti secondi. */
interface Stop {
  at: Vec3;
  heading: number;
  gesture: GestureName;
  seconds: number;
}

const stop = (
  { center: [cx, cz] }: RoomDefinition,
  [x, , z]: Vec3,
  thing: { x: number; z: number },
  gesture: GestureName,
  seconds: number,
): Stop => ({ at: [cx + x, 0, cz + z], heading: Math.atan2(thing.x - x, thing.z - z), gesture, seconds });

const IRENE = [
  stop(server, racks.STATIONS['server-desk'], racks.DESK, 'sip', 18),
  stop(server, racks.STATIONS['server-aisle'], racks.ROW_WEST, 'scan', 14),
  stop(server, racks.STATIONS['cable-board'], racks.CABLES, 'assemble', 16),
  stop(server, racks.STATIONS.granny, racks.GRANNY, 'press', 10),
];
const NIVES = [
  stop(energia, power.STATIONS['energy-meter'], power.METER_BENCH, 'count', 18),
  stop(energia, power.STATIONS.batteries, power.BATTERIES, 'scan', 14),
  stop(energia, power.STATIONS.flywheel, power.FLYWHEEL, 'press', 10),
  stop(energia, power.STATIONS.town, power.TOWN, 'tend', 20),
];
const AMAL = [
  stop(virtuale, vr.STATIONS['eye-cameras'], vr.CAMERAS, 'assemble', 20),
  stop(virtuale, vr.STATIONS['vr-ring'], vr.RING, 'pilot', 18),
  stop(virtuale, vr.STATIONS['vr-wall'], vr.WARDROBE, 'press', 12),
];
const TULLIO = [
  stop(radio, waves.STATIONS['radio-scope'], waves.SCOPE_BENCH, 'solder', 20),
  stop(radio, waves.STATIONS.dish, waves.DISH, 'assemble', 18),
  stop(radio, waves.STATIONS['antenna-rack'], waves.ANTENNAS, 'measure', 10),
  stop(radio, waves.STATIONS['key-booth'], waves.KEY_BOOTH, 'type', 14),
];

const day = (stops: readonly Stop[]) => ({
  start: { position: stops[0]!.at, heading: stops[0]!.heading },
  routine: stops.flatMap<RoutineStep>(({ heading, seconds }, i) => [
    { kind: 'stay', seconds, animation: 'work', heading },
    { kind: 'walk', to: stops[(i + 1) % stops.length]!.at },
  ]),
});

export const POSTS: readonly Post[] = Object.entries({
  irene: IRENE,
  'nives-energia': NIVES,
  'amal-virtuale': AMAL,
  'tullio-radio': TULLIO,
}).flatMap(([npc, stops]) => stops.map(({ at, gesture }) => post(npc, at, gesture)));

export default [
  {
    id: 'irene',
    nameKey: 'npc.irene.name',
    roleKey: 'npc.irene.role',
    modelId: 'npc-lina',
    ...day(IRENE),
  },
  {
    id: 'nives-energia',
    nameKey: 'npc.nives-energia.name',
    roleKey: 'npc.nives-energia.role',
    modelId: 'npc-miro',
    ...day(NIVES),
  },
  {
    id: 'amal-virtuale',
    nameKey: 'npc.amal-virtuale.name',
    roleKey: 'npc.amal-virtuale.role',
    modelId: 'npc-amal',
    ...day(AMAL),
  },
  {
    id: 'tullio-radio',
    nameKey: 'npc.tullio-radio.name',
    roleKey: 'npc.tullio-radio.role',
    modelId: 'npc-tullio',
    ...day(TULLIO),
  },
] satisfies NpcDefinition[];
