import type { NpcDefinition, Pose, RoomDefinition, RoutineStep, Vec3 } from '../../contracts';
import { SEATS } from '../rooms/garage-break';
import { post, type Post } from '../../animation/gesture';
import drones, { BUILD_BENCH, CONSOLE } from '../rooms/garage-drones';
import ideas, { CHAIRS, TABLE } from '../rooms/garage-ideas';
import network, { NET_BENCH, PEDESTAL } from '../rooms/garage-network';
import printing, { TEST_BENCH as PRINT_BENCH } from '../rooms/garage-printing';
import robotics, { CELL, TEST_BENCH } from '../rooms/garage-robotics';

const EAST = Math.PI / 2;
const WEST = -EAST;
const NORTH = Math.PI;

// Le mete sono in coordinate dell'area: la strada la trova il percorso, tra muri, porte e arredi.
const to = (x: number, z: number): RoutineStep => ({ kind: 'walk', to: [x, 0, z] });
const work = (seconds: number, heading: number): RoutineStep => ({
  kind: 'stay',
  seconds,
  animation: 'work',
  heading,
});
const wait = (seconds: number, heading: number): RoutineStep => ({
  kind: 'stay',
  seconds,
  animation: 'idle',
  heading,
});
const sit = (seconds: number, seat: Pose): RoutineStep => ({
  kind: 'stay',
  seconds,
  animation: 'sit',
  heading: seat.heading,
});
const go = ({ position: [x, , z] }: Pose) => to(x, z);

const TABLE_SEAT = SEATS[0].host;
const SOFA_SEAT = SEATS[1].host;
const at = (x: number, z: number): Vec3 => [x, 0, z];
/** Un punto detto a partire dal centro della stanza, come nella sua pianta. */
const inRoom = ({ center: [cx, cz] }: RoomDefinition, x: number, z: number): Vec3 => at(cx + x, cz + z);
const step = ([x, , z]: Vec3) => to(x, z);

/** Sedia alla scrivania dello studio, rivolta verso il muro nord. */
const DESK_SEAT: Pose = { position: inRoom(ideas, ...CHAIRS[0]), heading: NORTH };

// Davanti ai banchi e agli oggetti delle stanze, dove si sta in piedi.
/** Dal bordo del banco a chi ci lavora: abbastanza vicino da arrivarci con le mani. */
const REACH = 0.38;
const ARM_BENCH = inRoom(robotics, TEST_BENCH.x + 0.6, TEST_BENCH.z + TEST_BENCH.d / 2 + REACH);
const ARM_CELL = inRoom(robotics, CELL.x + 0.8, CELL.z + CELL.d / 2 + 0.7);
/** Davanti alla porta di Robotica, dall'hangar. */
const ARM_DOOR = at(6.9, -6.7);
const NET_TABLE = inRoom(network, NET_BENCH.x - 1.05, NET_BENCH.z);
const LOCK = inRoom(network, PEDESTAL.x - 1.5, PEDESTAL.z);
const TEST_PRINTS = inRoom(printing, PRINT_BENCH.x, PRINT_BENCH.z - PRINT_BENCH.d / 2 - REACH);
const DRONE_BENCH = inRoom(drones, BUILD_BENCH.x + 0.8, BUILD_BENCH.z + BUILD_BENCH.d / 2 + REACH);
const PILOT = inRoom(drones, CONSOLE.x - 1.1, CONSOLE.z);
/** Accanto alla porta dei Droni, dalla Stampa 3D, e a quella della Stampa 3D, dallo Studio. */
const DRONE_DOOR = at(-16.6, -15.6);
const PRINT_DOOR = at(-19.4, -5);
/** Davanti alla porta di Sicurezza e reti, da Robotica. */
const NET_DOOR = at(9.7, -11.2);
const WALL_MAP = at(-19.1, -0.6);
const BRAIN = inRoom(ideas, TABLE.x + TABLE.radius + 0.6, TABLE.z + 0.9);
const CODE_DESK = inRoom(ideas, CHAIRS[1][0], CHAIRS[1][1] + 0.75);
/** Davanti al distributore e al bancone dell'area pausa. */
const VENDING = at(14.3, -4.4);
const COUNTER_SPOT = at(15.9, -4.4);

/** Dove ognuno sta quando fa qualcosa di preciso: le mani raccontano il lavoro di quel posto. */
export const POSTS: readonly Post[] = [
  post('byte', at(-4, 3.5), 'count'),
  post('byte', at(-4, -1.5), 'scan'),
  post('byte', at(-15, 2.2), 'scan'),
  post('byte', at(-4, 0), 'scan'),
  post('ada', at(-5.7, -15), 'solder'),
  post('ada', VENDING, 'press'),
  post('ada', at(13.6, -0.6), 'sip'),
  post('rocco', ARM_BENCH, 'assemble'),
  post('rocco', ARM_CELL, 'press'),
  post('rocco', at(-2, -5.2), 'assemble'),
  post('amal-studio', WALL_MAP, 'draw'),
  post('amal-studio', CODE_DESK, 'type'),
  post('miro-rete', NET_TABLE, 'assemble', 'work'),
  post('miro-rete', LOCK, 'press'),
  post('lina', COUNTER_SPOT, 'press'),
  post('lina', DESK_SEAT.position, 'type', 'sit-work'),
  post('teo', TEST_PRINTS, 'assemble'),
  post('teo', VENDING, 'press'),
  post('tullio-droni', DRONE_BENCH, 'assemble', 'work'),
  post('tullio-droni', PILOT, 'pilot'),
];

/** Aspetto di chi usa il modello degli avatar: capelli e colori dei materiali. */
export const STYLES: Readonly<Record<string, string>> = { lina: 'ponytail', teo: 'curly' };

export default [
  {
    id: 'byte',
    nameKey: 'npc.byte.name',
    roleKey: 'npc.byte.role',
    modelId: 'byte',
    start: { position: at(-4, 0), heading: 0 },
    routine: [
      to(-4, 3.5),
      wait(8, EAST),
      to(-4, -1.5),
      wait(10, NORTH),
      // Un salto nello studio a guardare la rete di appunti.
      to(-15, 2.2),
      wait(12, -2.8),
      to(-4, 0),
      wait(8, 0),
    ],
    dialogueId: 'byte',
  },
  {
    id: 'ada',
    nameKey: 'npc.ada.name',
    roleKey: 'npc.ada.role',
    modelId: 'npc-ada',
    // Lavora al banco del LED, poi va a prendersi da bere nell'area pausa.
    start: { position: at(-5.7, -15), heading: NORTH },
    routine: [work(30, NORTH), step(VENDING), work(5, NORTH), to(13.6, -0.6), wait(14, -EAST), to(-5.7, -15)],
    dialogueId: 'ada',
  },
  {
    id: 'rocco',
    nameKey: 'npc.rocco.name',
    roleKey: 'npc.rocco.role',
    modelId: 'npc-rocco',
    // In Robotica; fa un salto da Gino nell'hangar. Finché la porta è chiusa aspetta lì davanti.
    start: { position: ARM_BENCH, heading: NORTH },
    routine: [
      work(34, NORTH),
      step(ARM_CELL),
      wait(12, NORTH),
      step(at(-2, -5.2)),
      work(14, 0),
      step(ARM_DOOR),
      wait(14, NORTH),
      step(ARM_BENCH),
    ],
    dialogueId: 'rocco',
  },
  {
    id: 'amal-studio',
    nameKey: 'npc.amal.name',
    roleKey: 'npc.amal.role',
    modelId: 'npc-amal',
    // Gira fra la parete delle mappe, il tavolo degli appunti e la scrivania del codice.
    start: { position: WALL_MAP, heading: WEST },
    routine: [
      work(26, WEST),
      step(BRAIN),
      wait(14, WEST),
      step(CODE_DESK),
      work(18, NORTH),
      step(at(-8.2, 2.4)),
      wait(8, WEST),
      step(WALL_MAP),
    ],
    dialogueId: 'amal-studio',
  },
  {
    id: 'miro-rete',
    nameKey: 'npc.miro.name',
    roleKey: 'npc.miro.role',
    modelId: 'npc-miro',
    // Al tavolo delle reti; quando la porta è chiusa lo si trova lì davanti o nell'hangar.
    start: { position: NET_TABLE, heading: EAST },
    routine: [
      wait(36, EAST),
      step(LOCK),
      wait(14, EAST),
      step(NET_DOOR),
      wait(8, EAST),
      step(at(3.6, -6.6)),
      wait(7, 0),
      step(NET_TABLE),
    ],
    dialogueId: 'miro-rete',
  },
  {
    id: 'lina',
    nameKey: 'npc.lina.name',
    roleKey: 'npc.lina.role',
    modelId: 'npc-lina',
    colors: { skin: '#c98f6b', hair: '#3a2418', shirt: '#d9772f', trousers: '#3b4356', shoes: '#e8ecf2' },
    start: TABLE_SEAT,
    routine: [
      sit(45, TABLE_SEAT),
      step(COUNTER_SPOT),
      work(5, NORTH),
      // Un po' di codice alla scrivania dello studio.
      go(DESK_SEAT),
      sit(35, DESK_SEAT),
      go(TABLE_SEAT),
    ],
    dialogueId: 'lina',
  },
  {
    id: 'teo',
    nameKey: 'npc.teo.name',
    roleKey: 'npc.teo.role',
    modelId: 'npc-teo',
    colors: { skin: '#e3b391', hair: '#8a4b25', shirt: '#4f7d52', trousers: '#2b303c', shoes: '#22262f' },
    // La giornata comincia sul divano, dove lo si trova subito; poi le prove in Stampa 3D. Se è chiusa resta
    // nell'area pausa.
    start: { position: SOFA_SEAT.position, heading: SOFA_SEAT.heading },
    routine: [
      sit(40, SOFA_SEAT),
      step(VENDING),
      work(4, NORTH),
      step(TEST_PRINTS),
      work(45, 0),
      go(SOFA_SEAT),
    ],
    dialogueId: 'teo',
  },
  {
    id: 'tullio-droni',
    nameKey: 'npc.tullio.name',
    roleKey: 'npc.tullio.role',
    modelId: 'npc-tullio',
    // Al banco dei droni e al pulpito di volo; a porta chiusa aspetta fuori e dice come si apre.
    start: { position: DRONE_BENCH, heading: NORTH },
    routine: [
      wait(36, NORTH),
      step(PILOT),
      wait(14, EAST),
      step(DRONE_DOOR),
      wait(8, NORTH),
      step(PRINT_DOOR),
      wait(8, NORTH),
      step(DRONE_BENCH),
    ],
    dialogueId: 'tullio-droni',
  },
] satisfies NpcDefinition[];
