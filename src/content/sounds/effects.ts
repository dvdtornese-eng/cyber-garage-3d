// Scritto da scripts/audio/generate.mjs: si modifica lì.
import type { SoundDefinition } from '../../contracts';
import uiOpen from '../../assets/audio/ui-open.mp3?url';
import uiClose from '../../assets/audio/ui-close.mp3?url';
import uiSelect from '../../assets/audio/ui-select.mp3?url';
import promptNear from '../../assets/audio/prompt-near.mp3?url';
import footstep1 from '../../assets/audio/footstep-1.mp3?url';
import footstep2 from '../../assets/audio/footstep-2.mp3?url';
import footstep3 from '../../assets/audio/footstep-3.mp3?url';
import footstep4 from '../../assets/audio/footstep-4.mp3?url';
import partPick from '../../assets/audio/part-pick.mp3?url';
import partPlace from '../../assets/audio/part-place.mp3?url';
import explode from '../../assets/audio/explode.mp3?url';
import reassemble from '../../assets/audio/reassemble.mp3?url';
import success from '../../assets/audio/success.mp3?url';
import tryAgain from '../../assets/audio/try-again.mp3?url';
import ledOn from '../../assets/audio/led-on.mp3?url';
import dialogueLine from '../../assets/audio/dialogue-line.mp3?url';
import door from '../../assets/audio/door.mp3?url';

export default [
  {
    id: 'ui-open',
    channel: 'effects',
    url: uiOpen,
    gain: 0.45,
    credit: { author: 'Kenney', license: 'CC0-1.0', source: 'https://kenney.nl/assets/interface-sounds' },
  },
  {
    id: 'ui-close',
    channel: 'effects',
    url: uiClose,
    gain: 0.45,
    credit: { author: 'Kenney', license: 'CC0-1.0', source: 'https://kenney.nl/assets/interface-sounds' },
  },
  {
    id: 'ui-select',
    channel: 'effects',
    url: uiSelect,
    gain: 0.35,
    credit: { author: 'Kenney', license: 'CC0-1.0', source: 'https://kenney.nl/assets/interface-sounds' },
  },
  {
    id: 'prompt-near',
    channel: 'effects',
    url: promptNear,
    gain: 0.35,
    credit: {
      author: 'Musica originale; strumenti: MuseScore General di S. Christian Collins',
      license: 'MIT',
      source: 'https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/',
    },
  },
  {
    id: 'footstep-1',
    channel: 'effects',
    url: footstep1,
    gain: 0.28,
    credit: { author: 'Kenney', license: 'CC0-1.0', source: 'https://kenney.nl/assets/impact-sounds' },
  },
  {
    id: 'footstep-2',
    channel: 'effects',
    url: footstep2,
    gain: 0.28,
    credit: { author: 'Kenney', license: 'CC0-1.0', source: 'https://kenney.nl/assets/impact-sounds' },
  },
  {
    id: 'footstep-3',
    channel: 'effects',
    url: footstep3,
    gain: 0.28,
    credit: { author: 'Kenney', license: 'CC0-1.0', source: 'https://kenney.nl/assets/impact-sounds' },
  },
  {
    id: 'footstep-4',
    channel: 'effects',
    url: footstep4,
    gain: 0.28,
    credit: { author: 'Kenney', license: 'CC0-1.0', source: 'https://kenney.nl/assets/impact-sounds' },
  },
  {
    id: 'part-pick',
    channel: 'effects',
    url: partPick,
    gain: 0.6,
    credit: { author: 'Kenney', license: 'CC0-1.0', source: 'https://kenney.nl/assets/rpg-audio' },
  },
  {
    id: 'part-place',
    channel: 'effects',
    url: partPlace,
    gain: 0.6,
    credit: { author: 'Kenney', license: 'CC0-1.0', source: 'https://kenney.nl/assets/impact-sounds' },
  },
  {
    id: 'explode',
    channel: 'effects',
    url: explode,
    gain: 0.6,
    credit: { author: 'Kenney', license: 'CC0-1.0', source: 'https://kenney.nl/assets/impact-sounds' },
  },
  {
    id: 'reassemble',
    channel: 'effects',
    url: reassemble,
    gain: 0.6,
    credit: { author: 'Kenney', license: 'CC0-1.0', source: 'https://kenney.nl/assets/impact-sounds' },
  },
  {
    id: 'success',
    channel: 'effects',
    url: success,
    gain: 0.65,
    credit: {
      author: 'Musica originale; strumenti: MuseScore General di S. Christian Collins',
      license: 'MIT',
      source: 'https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/',
    },
  },
  {
    id: 'try-again',
    channel: 'effects',
    url: tryAgain,
    gain: 0.5,
    credit: {
      author: 'Musica originale; strumenti: MuseScore General di S. Christian Collins',
      license: 'MIT',
      source: 'https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/',
    },
  },
  {
    id: 'led-on',
    channel: 'effects',
    url: ledOn,
    gain: 0.75,
    credit: {
      author: 'Interruttore: Kenney (CC0). Bagliore originale con MuseScore General',
      license: 'MIT',
      source: 'https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/',
    },
  },
  {
    id: 'dialogue-line',
    channel: 'effects',
    url: dialogueLine,
    gain: 0.25,
    credit: {
      author: 'Musica originale; strumenti: MuseScore General di S. Christian Collins',
      license: 'MIT',
      source: 'https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/',
    },
  },
  {
    id: 'door',
    channel: 'effects',
    url: door,
    gain: 0.7,
    credit: { author: 'Kenney', license: 'CC0-1.0', source: 'https://kenney.nl/assets/rpg-audio' },
  },
] satisfies SoundDefinition[];
