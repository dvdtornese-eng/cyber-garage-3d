import type { NpcDefinition, RoutineStep, Vec3 } from '../../contracts';
import { post, type Post } from '../../animation/gesture';

const stay = (
  seconds: number,
  animation: Extract<RoutineStep, { kind: 'stay' }>['animation'],
  heading?: number,
): RoutineStep => ({ kind: 'stay', seconds, animation, ...(heading === undefined ? {} : { heading }) });
const walk = (to: Vec3): RoutineStep => ({ kind: 'walk', to });

const npc = (id: string, start: Vec3, heading: number, routine: RoutineStep[]): NpcDefinition => ({
  id,
  nameKey: `npc.${id}.name`,
  roleKey: `npc.${id}.role`,
  modelId: id === 'pixel' ? id : `npc-${id}`,
  start: { position: start, heading },
  routine,
  dialogueId: id,
});

const EAST = Math.PI / 2;
const WEST = -Math.PI / 2;

/** Dove ognuno sta quando fa qualcosa di preciso. */
export const POSTS: readonly Post[] = [
  post('pixel', [4, 0, 4], 'paint'),
  post('nives', [-9, 0, -1], 'tend'),
  post('nives', [-14, 0, -6], 'tend'),
  post('amal', [9, 0, 8], 'sketch'),
];

export default [
  // Vicino all'arrivo, appena fuori dal viale: è la prima che si incontra.
  npc('pixel', [3.5, 0, 9], 0, [
    stay(9, 'idle', 0),
    walk([4, 0, 4]),
    stay(11, 'work', EAST),
    walk([3.5, 0, 9]),
  ]),
  // Fa il giro delle piante attorno al globo.
  npc('nives', [-14, 0, -6], EAST, [
    walk([-9, 0, -1]),
    stay(10, 'work', Math.PI),
    walk([-5.5, 0, -2.5]),
    stay(5, 'idle', WEST),
    walk([-9, 0, -1]),
    walk([-14, 0, -6]),
    stay(12, 'work', EAST),
  ]),
  // Si riposa sulla panchina accanto al viale.
  npc('tullio', [5.55, 0, -8], WEST, [
    stay(45, 'sit', WEST),
    // Da seduto il bacino sta mezzo metro dietro l'origine: così è sul sedile e non oltre lo schienale.
    walk([5, 0, -8]),
    walk([5, 0, -10.5]),
    stay(6, 'idle', WEST),
    walk([5, 0, -8]),
    walk([5.55, 0, -8]),
  ]),
  // Amal disegna al suo posto; quando Miro le passa accanto si mettono a chiacchierare.
  npc('amal', [9, 0, 8], EAST, [stay(30, 'work', EAST)]),
  npc('miro', [10.4, 0, 8], WEST, [
    stay(12, 'talk', WEST),
    walk([15, 0, 5]),
    stay(6, 'idle'),
    walk([10.4, 0, 8]),
  ]),
] satisfies NpcDefinition[];
