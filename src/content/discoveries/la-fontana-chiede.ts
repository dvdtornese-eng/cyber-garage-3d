import type { DiscoveryDefinition } from '../../contracts';

const fountainAsks: DiscoveryDefinition = {
  id: 'la-fontana-chiede',
  titleKey: 'disc-jets.title',
  clueKey: 'disc-jets.clue',
  storyKey: 'disc-jets.story',
  trigger: { kind: 'found' },
  opens: { kind: 'play', minigameId: 'getti-a-tempo' },
};

export default fountainAsks;
