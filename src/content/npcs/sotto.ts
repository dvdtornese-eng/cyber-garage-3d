import type { NpcDefinition, Pose } from '../../contracts';

// Accolgono chi entra: di fianco al passaggio, lontani dai banchi, girati verso la porta.
// Lo sguardo e gli orari arriveranno dopo; i modelli sono provvisori, da sostituire con quelli definitivi.
const VERA: Pose = { position: [-8.2, 0, -4.9], heading: Math.PI / 2 };
const ELIO: Pose = { position: [-8.3, 0, 5.3], heading: Math.PI / 2 };

export default [
  {
    id: 'vera',
    nameKey: 'npc.vera.name',
    roleKey: 'npc.vera.role',
    modelId: 'npc-vera',
    start: VERA,
    routine: [],
    dialogueId: 'vera',
  },
  {
    id: 'elio',
    nameKey: 'npc.elio.name',
    roleKey: 'npc.elio.role',
    modelId: 'npc-elio',
    start: ELIO,
    routine: [],
    dialogueId: 'elio',
  },
] satisfies NpcDefinition[];
