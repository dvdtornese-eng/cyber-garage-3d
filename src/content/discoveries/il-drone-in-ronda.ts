import type { DiscoveryDefinition } from '../../contracts';

const droneRound: DiscoveryDefinition = {
  id: 'il-drone-in-ronda',
  titleKey: 'disc-drone.title',
  clueKey: 'disc-drone.clue',
  storyKey: 'disc-drone.story',
  trigger: { kind: 'found' },
};

export default droneRound;
