import type { NpcDefinition } from '../../contracts';

// Schede delle guide dei corsi (Macchine che non dormono, Da dove arriva la corrente, Mondi che stanno in piedi,
// Un messaggio nell'aria). Modelli e posti sono provvisori: i Modelli danno i corpi, i Personaggi gli orari
// e i posti nelle stanze. Le battute sono in dialogues/guide.ts e le rilegge il Progetto.
export default [
  {
    id: 'irene',
    nameKey: 'npc.irene.name',
    roleKey: 'npc.irene.role',
    modelId: 'npc-lina',
    start: { position: [0, 0, 0], heading: 0 },
    routine: [],
    dialogueId: 'irene',
  },
  {
    id: 'nives-energia',
    nameKey: 'npc.nives-energia.name',
    roleKey: 'npc.nives-energia.role',
    modelId: 'npc-miro',
    start: { position: [2, 0, 0], heading: 0 },
    routine: [],
    dialogueId: 'nives-energia',
  },
  {
    id: 'amal-virtuale',
    nameKey: 'npc.amal-virtuale.name',
    roleKey: 'npc.amal-virtuale.role',
    modelId: 'npc-amal',
    start: { position: [4, 0, 0], heading: 0 },
    routine: [],
    dialogueId: 'amal-virtuale',
  },
  {
    id: 'tullio-radio',
    nameKey: 'npc.tullio-radio.name',
    roleKey: 'npc.tullio-radio.role',
    modelId: 'npc-tullio',
    start: { position: [6, 0, 0], heading: 0 },
    routine: [],
    dialogueId: 'tullio-radio',
  },
] satisfies NpcDefinition[];
