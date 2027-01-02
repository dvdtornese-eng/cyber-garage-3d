import type { NpcDefinition } from '../../contracts';

// Schede delle guide dei corsi (Macchine che non dormono, Da dove arriva la corrente, Mondi che stanno in piedi,
// Un messaggio nell'aria). Modelli e posti sono provvisori: i Modelli danno i corpi, i Personaggi gli orari
// e i posti nelle stanze. Le battute le scrive il Progetto: qui non ce ne sono ancora.
export default [
  {
    id: 'irene',
    nameKey: 'npc.irene.name',
    roleKey: 'npc.irene.role',
    modelId: 'npc-lina',
    start: { position: [0, 0, 0], heading: 0 },
    routine: [],
  },
  {
    id: 'nives-energia',
    nameKey: 'npc.nives-energia.name',
    roleKey: 'npc.nives-energia.role',
    modelId: 'npc-miro',
    start: { position: [2, 0, 0], heading: 0 },
    routine: [],
  },
  {
    id: 'amal-virtuale',
    nameKey: 'npc.amal-virtuale.name',
    roleKey: 'npc.amal-virtuale.role',
    modelId: 'npc-amal',
    start: { position: [4, 0, 0], heading: 0 },
    routine: [],
  },
  {
    id: 'tullio-radio',
    nameKey: 'npc.tullio-radio.name',
    roleKey: 'npc.tullio-radio.role',
    modelId: 'npc-tullio',
    start: { position: [6, 0, 0], heading: 0 },
    routine: [],
  },
] satisfies NpcDefinition[];
