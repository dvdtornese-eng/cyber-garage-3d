import type { ModelDefinition } from '../../contracts';
import url from '../../assets/models/npc-vera.glb?url';

export default {
  id: 'npc-vera',
  url,
  kind: 'character',
  credit: {
    author: 'Corpo MakeHuman e movimenti Mesh2Motion (CC0), vestiti e capelli originali',
    license: 'CC0-1.0',
    source: 'https://github.com/Mesh2Motion/mesh2motion-app',
  },
  budget: { triangles: 14000, kilobytes: 800, textureSize: 1024 },
  animations: [
    'idle',
    'walk',
    'talk',
    'wave',
    'work',
    'sit',
    'sit-talk',
    'sit-down',
    'stand-up',
    'turn-left',
    'turn-right',
  ],
} satisfies ModelDefinition;
