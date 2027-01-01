import type { MinigameDefinition } from '../../minigames/types';

const landing: MinigameDefinition = {
  id: 'atterra-punto',
  titleKey: 'mg.land.title',
  ruleKey: 'mg.land.rule',
  engineId: 'atterra-punto',
  levels: [
    { height: 4, drift: 1.6, pad: 1.8, padSpeed: 0, safe: 2.6 },
    { height: 5, drift: 2, pad: 1.5, padSpeed: 0, safe: 2.4 },
    { height: 6, drift: 2.4, pad: 1.3, padSpeed: 0, safe: 2.2 },
    { height: 6, drift: 2.4, pad: 1.3, padSpeed: 0.8, safe: 2.2 },
    { height: 7, drift: 2.8, pad: 1.1, padSpeed: 1.1, safe: 2 },
    { height: 7, drift: 3.2, pad: 0.95, padSpeed: 1.4, safe: 1.8 },
  ],
};

export default landing;
