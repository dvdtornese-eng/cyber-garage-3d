import type { MinigameDefinition } from '../../minigames/types';

const cables: MinigameDefinition = {
  id: 'sbroglia-cavi',
  titleKey: 'mg.cables.title',
  ruleKey: 'mg.cables.rule',
  engineId: 'sbroglia-cavi',
  levels: [
    { nodes: 5, cables: 6, seed: 11 },
    { nodes: 6, cables: 8, seed: 23 },
    { nodes: 7, cables: 10, seed: 37 },
    { nodes: 8, cables: 12, seed: 41 },
    { nodes: 9, cables: 14, seed: 53 },
    { nodes: 10, cables: 17, seed: 67 },
  ],
};

export default cables;
