// Scritto da scripts/audio/ambience.mjs: si modifica lì.
import type { SoundDefinition } from '../../contracts';
import ambienceBirds from '../../assets/audio/ambience-birds.mp3?url';
import ambienceWater from '../../assets/audio/ambience-water.mp3?url';
import ambienceRoom from '../../assets/audio/ambience-room.mp3?url';
import ambienceRadio from '../../assets/audio/ambience-radio.mp3?url';

export default [
  {
    id: 'ambience-birds',
    channel: 'ambience',
    url: ambienceBirds,
    loop: true,
    credit: {
      author: 'isaiah658',
      license: 'CC0-1.0',
      source: 'https://opengameart.org/content/ambient-bird-sounds',
    },
  },
  {
    id: 'ambience-water',
    channel: 'ambience',
    url: ambienceWater,
    loop: true,
    credit: {
      author: 'rubberduck',
      license: 'CC0-1.0',
      source: 'https://opengameart.org/content/100-cc0-sfx-2',
    },
  },
  {
    id: 'ambience-room',
    channel: 'ambience',
    url: ambienceRoom,
    loop: true,
    credit: {
      author: 'original',
      license: 'original',
      source: 'https://github.com/dvdtornese-eng/cyber-garage-3d/blob/main/scripts/audio/ambience.mjs',
    },
  },
  {
    id: 'ambience-radio',
    channel: 'ambience',
    url: ambienceRadio,
    loop: true,
    credit: {
      author: 'original',
      license: 'original',
      source: 'https://github.com/dvdtornese-eng/cyber-garage-3d/blob/main/scripts/audio/ambience.mjs',
    },
  },
] satisfies SoundDefinition[];
