import type { DiscoveryDefinition } from '../../contracts';
import { layout } from '../areas/campus';

const [x, z] = layout.secrets.antenna;

const cracklingAntenna: DiscoveryDefinition = {
  id: 'l-antenna-che-gracchia',
  titleKey: 'disc-signal.title',
  clueKey: 'disc-signal.clue',
  storyKey: 'disc-signal.story',
  // Basta avvicinarsi: da vicino gracchia.
  trigger: { kind: 'stay', areaId: 'campus', position: [x, 0, z], radius: 1.4, seconds: 0.5 },
  opens: { kind: 'play', minigameId: 'caccia-al-segnale' },
};

export default cracklingAntenna;
