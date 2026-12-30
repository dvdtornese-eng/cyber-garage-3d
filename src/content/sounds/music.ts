// Scritto da scripts/audio/generate.mjs: si modifica lì.
import type { SoundDefinition } from '../../contracts';
import musicCampus from '../../assets/audio/music-campus.mp3?url';
import musicGarage from '../../assets/audio/music-garage.mp3?url';
import musicActivity from '../../assets/audio/music-activity.mp3?url';

export default [
  {
    id: 'music-campus',
    channel: 'music',
    url: musicCampus,
    loop: true,
    gain: 1,
    credit: {
      author: 'Musica originale; strumenti: MuseScore General di S. Christian Collins',
      license: 'MIT',
      source: 'https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/',
    },
  },
  {
    id: 'music-garage',
    channel: 'music',
    url: musicGarage,
    loop: true,
    gain: 1,
    credit: {
      author: 'Musica originale; strumenti: MuseScore General di S. Christian Collins',
      license: 'MIT',
      source: 'https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/',
    },
  },
  {
    id: 'music-activity',
    channel: 'music',
    url: musicActivity,
    loop: true,
    gain: 1,
    credit: {
      author: 'Musica originale; strumenti: MuseScore General di S. Christian Collins',
      license: 'MIT',
      source: 'https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/',
    },
  },
] satisfies SoundDefinition[];
