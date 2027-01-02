/** Chiacchiere nel Garage, e quelle buone per qualsiasi coppia. I testi sono `conv.<id>.<n>`, a turno a partire dal primo nome. */

import { ANYONE, script, type ConversationDefinition } from '../../npc/logic/conversation';

export default [
  script('byte-ada', ['byte', 'ada'], 5),
  script('byte-lina', ['lina', 'byte'], 5),
  script('ada-rocco', ['ada', 'rocco'], 6),
  script('lina-teo', ['teo', 'lina'], 5),
  script('amal-studio-byte', ['amal-studio', 'byte'], 5),
  script('miro-rete-rocco', ['miro-rete', 'rocco'], 5),
  script('teo-ada', ['ada', 'teo'], 5),
  script('tullio-droni-teo', ['teo', 'tullio-droni'], 5),
  script('rocco-tullio-droni', ['rocco', 'tullio-droni'], 5),
  script('amal-studio-lina', ['lina', 'amal-studio'], 5),
  script('byte-rocco', ['rocco', 'byte'], 5),
  script('miro-rete-byte', ['miro-rete', 'byte'], 5),
  script('anyone-pausa', ANYONE, 6),
  script('anyone-idea', ANYONE, 5),
  script('anyone-prova', ANYONE, 5),
] satisfies ConversationDefinition[];
