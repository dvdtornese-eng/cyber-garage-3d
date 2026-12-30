import type { NpcDefinition } from '../../contracts';

const EAST = Math.PI / 2;

export default [
  {
    id: 'byte',
    nameKey: 'npc.byte.name',
    roleKey: 'npc.byte.role',
    modelId: 'byte',
    start: { position: [-4, 0, 0], heading: 0 },
    routine: [
      { kind: 'walk', to: [-4, 0, 3.5] },
      { kind: 'stay', seconds: 8, animation: 'idle', heading: EAST },
      { kind: 'walk', to: [-4, 0, 0] },
      { kind: 'stay', seconds: 14, animation: 'idle', heading: 0 },
    ],
    dialogueId: 'byte',
  },
  {
    id: 'ada',
    nameKey: 'npc.ada.name',
    roleKey: 'npc.ada.role',
    modelId: 'npc-ada',
    // Lavora dietro il banco elettronica, poi fa il giro fino alla corsia.
    start: { position: [-6, 0, -5.2], heading: 0 },
    routine: [
      { kind: 'stay', seconds: 22, animation: 'work', heading: 0 },
      { kind: 'walk', to: [-4, 0, -5.2] },
      { kind: 'walk', to: [-4, 0, -2] },
      { kind: 'stay', seconds: 8, animation: 'idle', heading: 0 },
      { kind: 'walk', to: [-4, 0, -5.2] },
      { kind: 'walk', to: [-6, 0, -5.2] },
    ],
    dialogueId: 'ada',
  },
  {
    id: 'rocco',
    nameKey: 'npc.rocco.name',
    roleKey: 'npc.rocco.role',
    modelId: 'npc-rocco',
    start: { position: [-2, 0, -5.2], heading: 0 },
    routine: [
      { kind: 'stay', seconds: 18, animation: 'work', heading: 0 },
      { kind: 'walk', to: [0, 0, -5.2] },
      { kind: 'walk', to: [0, 0, -2] },
      { kind: 'stay', seconds: 6, animation: 'idle', heading: 0 },
      { kind: 'walk', to: [0, 0, -5.2] },
      { kind: 'walk', to: [-2, 0, -5.2] },
    ],
    dialogueId: 'rocco',
  },
] satisfies NpcDefinition[];
