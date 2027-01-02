import type { DiscoveryDefinition } from '../../contracts';
import { layout } from '../areas/campus';

const [x, z] = layout.secrets.totem;

const brokenMap: DiscoveryDefinition = {
  id: 'la-mappa-a-pezzi',
  titleKey: 'disc-totem.title',
  clueKey: 'disc-totem.clue',
  storyKey: 'disc-totem.story',
  // Basta fermarsi davanti: si vede il buco nello schermo.
  trigger: { kind: 'stay', areaId: 'campus', position: [x, 0, z], radius: 1.4, seconds: 0.5 },
  opens: { kind: 'play', minigameId: 'il-totem-scombinato' },
};

export default brokenMap;
