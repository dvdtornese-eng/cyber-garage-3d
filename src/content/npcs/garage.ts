import type { NpcDefinition, Pose, RoutineStep, Vec3 } from '../../contracts';
import { SEATS } from '../rooms/garage-break';

const EAST = Math.PI / 2;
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
/** Sedia alla scrivania dello studio, rivolta verso il muro nord. */
const DESK_SEAT: Pose = { position: [-17.6, 0, -4.6], heading: NORTH };
const at = (x: number, z: number): Vec3 => [x, 0, z];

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
    routine: [
      work(30, NORTH),
      to(14.3, -4.4),
      work(5, NORTH),
      to(13.6, -0.6),
      wait(14, -EAST),
      to(-5.7, -15),
    ],
    dialogueId: 'ada',
  },
  {
    id: 'rocco',
    nameKey: 'npc.rocco.name',
    roleKey: 'npc.rocco.role',
    modelId: 'npc-rocco',
    start: { position: at(-2, -5.2), heading: 0 },
    routine: [
      work(24, 0),
      // Schizzi di Gino sulla parete delle mappe, poi al braccio robotico.
      to(-19.2, 1),
      wait(14, -EAST),
      to(6, -2.7),
      work(16, NORTH),
      to(-2, -5.2),
    ],
    dialogueId: 'rocco',
  },
  {
    id: 'lina',
    nameKey: 'npc.lina.name',
    roleKey: 'npc.lina.role',
    modelId: 'avatar-female',
    colors: { skin: '#c98f6b', hair: '#3a2418', shirt: '#d9772f', trousers: '#3b4356', shoes: '#e8ecf2' },
    start: TABLE_SEAT,
    routine: [
      sit(45, TABLE_SEAT),
      to(15.9, -4.4),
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
    modelId: 'avatar-male',
    colors: { skin: '#e3b391', hair: '#8a4b25', shirt: '#4f7d52', trousers: '#2b303c', shoes: '#22262f' },
    start: SOFA_SEAT,
    routine: [
      sit(55, SOFA_SEAT),
      // Controlla la sua stampa nell'hangar.
      to(2, -2.7),
      work(18, NORTH),
      to(14.3, -4.4),
      work(4, NORTH),
      go(SOFA_SEAT),
    ],
    dialogueId: 'teo',
  },
] satisfies NpcDefinition[];
