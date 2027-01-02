/** Chiacchiere nel Campus. I testi sono `conv.<id>.<n>`, a turno a partire dal primo nome. */

import { script, type ConversationDefinition } from '../../npc/logic/conversation';

export default [
  script('miro-amal-cappello', ['miro', 'amal'], 5),
  script('miro-amal-schizzo', ['amal', 'miro'], 6),
  script('pixel-nives', ['pixel', 'nives'], 5),
  script('tullio-nives', ['tullio', 'nives'], 5),
  script('pixel-miro', ['pixel', 'miro'], 5),
  script('tullio-miro', ['miro', 'tullio'], 5),
  script('pixel-tullio', ['tullio', 'pixel'], 5),
  script('pixel-amal', ['pixel', 'amal'], 5),
] satisfies ConversationDefinition[];
