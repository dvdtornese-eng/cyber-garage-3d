import type { DiscoveryDefinition } from '../../contracts';

const theDrain: DiscoveryDefinition = {
  id: 'la-canalina',
  titleKey: 'disc-drain.title',
  clueKey: 'disc-drain.clue',
  storyKey: 'disc-drain.story',
  trigger: { kind: 'found' },
  opens: { kind: 'play', minigameId: 'salta-la-canalina' },
};

export default theDrain;
