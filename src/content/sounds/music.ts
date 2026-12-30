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
      author: 'Loyalty Freak Music, «Yippee !»',
      license: 'CC0-1.0',
      source:
        'https://freemusicarchive.org/music/Loyalty_Freak_Music/POSITIVE_ATTITUDE_/Loyalty_Freak_Music_-_POSITIVE_ATTITUDE__-_08_Yippee_/',
    },
  },
  {
    id: 'music-garage',
    channel: 'music',
    url: musicGarage,
    loop: true,
    gain: 1,
    credit: {
      author: 'Mr Smith, «Poor Man’s Groove»',
      license: 'CC0-1.0',
      source: 'https://freemusicarchive.org/music/mr-smith/hope-lights-the-horizon/poor-mans-groove/',
    },
  },
  {
    id: 'music-activity',
    channel: 'music',
    url: musicActivity,
    loop: true,
    gain: 1,
    credit: {
      author: 'Komiku, «Champ de tournesol»',
      license: 'CC0-1.0',
      source:
        'https://freemusicarchive.org/music/Komiku/Its_time_for_adventure_/Komiku_-_Its_time_for_adventure_-_03_Champ_de_tournesol/',
    },
  },
] satisfies SoundDefinition[];
