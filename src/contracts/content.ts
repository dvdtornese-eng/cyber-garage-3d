import type { ActivityDefinition } from './activity';
import type { ModelDefinition } from './assets';
import type { SoundDefinition } from './audio';
import type { Id, TextKey } from './common';
import type { ExplorableObject } from './explorer';
import type { DialogueDefinition, NpcDefinition } from './npc';
import type { Simulation } from './simulation';
import type { AreaDefinition } from './world';

export interface GameContent {
  areas: ReadonlyMap<Id, AreaDefinition>;
  objects: ReadonlyMap<Id, ExplorableObject>;
  activities: ReadonlyMap<Id, ActivityDefinition>;
  simulations: ReadonlyMap<Id, Simulation>;
  npcs: ReadonlyMap<Id, NpcDefinition>;
  dialogues: ReadonlyMap<Id, DialogueDefinition>;
  models: ReadonlyMap<Id, ModelDefinition>;
  sounds: ReadonlyMap<Id, SoundDefinition>;
  texts: ReadonlyMap<TextKey, string>;
}
