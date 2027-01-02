import type { NpcDefinition, Pose, RoomDefinition, RoutineStep, Vec3 } from '../../contracts';
import { post, type Post } from '../../animation/gesture';
import indagini, { STATIONS as CLUES } from '../rooms/garage-sotto-indagini';
import sicurezza, { STATIONS as LOCKS } from '../rooms/garage-sotto-sicurezza';

// Le giornate di Vera ed Elio: dal loro banco agli altri posti della stanza, poi un momento nel Nodo, dove si
// incrociano e si parlano. I due giri durano uguale, così l'incontro torna. I modelli sono provvisori.
const WEST = -Math.PI / 2;
const NORTH = Math.PI;

/** Una postazione detta a partire dal centro della sua stanza, come nella pianta. */
const inRoom = ({ center: [cx, cz] }: RoomDefinition, [x, , z]: Vec3): Vec3 => [cx + x, 0, cz + z];
const LOCK_BENCH = inRoom(sicurezza, LOCKS['lock-bench']);
const NET_MODEL = inRoom(sicurezza, LOCKS['net-model']);
const PADLOCKS = inRoom(sicurezza, LOCKS['padlock-wall']);
const TURNSTILE = inRoom(sicurezza, LOCKS.turnstile);
const LIGHT_TABLE = inRoom(indagini, CLUES['light-table']);
const BOARD = inRoom(indagini, CLUES['evidence-board']);
const COPY_BENCH = inRoom(indagini, CLUES['copy-bench']);
const DRAWERS = inRoom(indagini, CLUES['card-drawers']);
/** Nel Nodo, fra il Pozzo e le porte delle due stanze, uno di fronte all'altro. */
const HALL_VERA: Vec3 = [-3.2, 0, -0.9];
const HALL_ELIO: Vec3 = [-3.2, 0, 0.3];

const to = ([x, , z]: Vec3): RoutineStep => ({ kind: 'walk', to: [x, 0, z] });
const stay = (animation: 'work' | 'idle', seconds: number, heading: number): RoutineStep => ({
  kind: 'stay',
  seconds,
  animation,
  heading,
});
const work = (seconds: number, heading: number) => stay('work', seconds, heading);

const VERA: Pose = { position: LOCK_BENCH, heading: NORTH };
const ELIO: Pose = { position: LIGHT_TABLE, heading: NORTH };

/** Le mani raccontano il posto: Vera prova chiavi e lucchetti, Elio sposta foto e appunta fogli. */
export const POSTS: readonly Post[] = [
  post('vera', LOCK_BENCH, 'solder'),
  post('vera', NET_MODEL, 'assemble'),
  post('vera', PADLOCKS, 'press'),
  post('vera', TURNSTILE, 'count'),
  post('elio', LIGHT_TABLE, 'assemble'),
  post('elio', BOARD, 'press'),
  post('elio', COPY_BENCH, 'type'),
  post('elio', DRAWERS, 'press'),
];

/** Chi porta un foglio in mano, e fin dove. */
export const CARRIES: readonly { npc: string; to: Vec3 }[] = [{ npc: 'elio', to: BOARD }];

export default [
  {
    id: 'vera',
    nameKey: 'npc.vera.name',
    roleKey: 'npc.vera.role',
    modelId: 'npc-ada',
    start: VERA,
    routine: [
      work(28, NORTH),
      to(NET_MODEL),
      work(16, NORTH),
      to(PADLOCKS),
      work(20, 0),
      to(TURNSTILE),
      work(12, 0),
      to(HALL_VERA),
      stay('idle', 22, 0),
      to(LOCK_BENCH),
    ],
    dialogueId: 'vera',
  },
  {
    id: 'elio',
    nameKey: 'npc.elio.name',
    roleKey: 'npc.elio.role',
    modelId: 'npc-teo',
    start: ELIO,
    routine: [
      work(24, NORTH),
      to(BOARD),
      work(12, WEST),
      to(COPY_BENCH),
      work(16, NORTH),
      to(DRAWERS),
      work(16, 0),
      to(HALL_ELIO),
      stay('idle', 22, NORTH),
      to(LIGHT_TABLE),
    ],
    dialogueId: 'elio',
  },
] satisfies NpcDefinition[];
