/** Vera ed Elio, quando si incrociano nel Nodo. I testi sono `conv.<id>.<n>`, a turno a partire dal primo nome. */

import { script, type ConversationDefinition } from '../../npc/logic/conversation';

export default [
  script('vera-elio-archivio', ['vera', 'elio'], 3),
  script('vera-elio-chiave', ['elio', 'vera'], 3),
  script('vera-elio-caffe', ['vera', 'elio'], 4),
] satisfies ConversationDefinition[];
