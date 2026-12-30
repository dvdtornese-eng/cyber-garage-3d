import type { ModelDefinition } from '../../contracts';
import url from '../../assets/models/npc-tullio.glb?url';

export default {
  id: 'npc-tullio',
  url,
  kind: 'character',
  credit: {
    author: 'Kay Lousberg (animazioni KayKit), modello originale',
    license: 'CC0-1.0',
    source: 'https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0',
  },
  budget: { triangles: 4500, kilobytes: 200, textureSize: 512 },
  nodes: ['hair-short'],
  animations: ['idle', 'sit', 'walk', 'wave', 'talk'],
} satisfies ModelDefinition;
