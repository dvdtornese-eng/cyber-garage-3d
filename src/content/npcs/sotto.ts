import type { NpcDefinition, Pose } from '../../contracts';

// Posti provvisori: il centro della stanza più la postazione del banco (piano sotto, stanze sicurezza e indagini).
// Lo sguardo e gli orari li definiranno i Personaggi; i modelli sono provvisori, da sostituire con quelli dei Modelli.
const VERA: Pose = { position: [-10.5, 0, -6], heading: 0 };
const ELIO: Pose = { position: [-10.5, 0, 4.85], heading: 0 };

export default [
  {
    id: 'vera',
    nameKey: 'npc.vera.name',
    roleKey: 'npc.vera.role',
    modelId: 'npc-ada',
    start: VERA,
    routine: [],
    dialogueId: 'vera',
  },
  {
    id: 'elio',
    nameKey: 'npc.elio.name',
    roleKey: 'npc.elio.role',
    modelId: 'npc-teo',
    start: ELIO,
    routine: [],
    dialogueId: 'elio',
  },
] satisfies NpcDefinition[];
