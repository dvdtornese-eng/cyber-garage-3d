import type { ModelDefinition } from '../../contracts';
import url from '../../assets/models/npc-miro.glb?url';

export default {
  id: 'npc-miro',
  url,
  kind: 'character',
  credit: {
    author: 'Kay Lousberg (animazioni KayKit), modello originale',
    license: 'CC0-1.0',
    source: 'https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0',
  },
  budget: { triangles: 6000, kilobytes: 250, textureSize: 512 },
  nodes: ['hair-curly'],
  animations: ['idle', 'sit', 'walk', 'wave', 'talk'],
} satisfies ModelDefinition;
