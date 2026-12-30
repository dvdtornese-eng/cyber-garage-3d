import type { ModelDefinition } from '../../contracts';
import url from '../../assets/models/npc-nives.glb?url';

export default {
  id: 'npc-nives',
  url,
  kind: 'character',
  credit: {
    author: 'Kay Lousberg (animazioni KayKit), modello originale',
    license: 'CC0-1.0',
    source: 'https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0',
  },
  budget: { triangles: 4500, kilobytes: 200, textureSize: 512 },
  nodes: ['hair-medium'],
  animations: ['idle', 'walk', 'wave', 'talk', 'work'],
} satisfies ModelDefinition;
