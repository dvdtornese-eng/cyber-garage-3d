// Le attività fatte di cose da toccare sopra la stanza, con lo stesso pannello guidato: Studio, robotica e reti.

import type { ExperienceFactory } from '../../contracts';
import { createSafety } from '../network/safety';
import { createArm } from '../robotics/arm';
import { createBrain } from './brain';
import { createMap } from './map';
import { createVibe } from './vibe';

const STUDIO = {
  'second-brain': createBrain,
  'concept-map': createMap,
  'vibe-coding': createVibe,
  'robot-arm': createArm,
  'network-safety': createSafety,
} as const;

const studio: ExperienceFactory = async ({ game, targetId, panel, models }) => {
  const activity = game.content.activities.get(targetId);
  const create = activity && STUDIO[activity.simulationId as keyof typeof STUDIO];
  if (!create) throw new Error(`Manca lo studio per «${targetId}»`);
  panel.setTitle(game.text(activity.titleKey));
  return create(panel.body, game, targetId, models);
};

export default studio;
