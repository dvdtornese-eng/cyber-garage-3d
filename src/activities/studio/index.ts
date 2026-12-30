// Le attività dello «Studio idee e codice»: cose da toccare sopra la stanza, con lo stesso pannello guidato.

import type { ExperienceFactory } from '../../contracts';
import { createBrain } from './brain';

const studio: ExperienceFactory = async ({ game, targetId, panel }) => {
  const activity = game.content.activities.get(targetId);
  if (activity?.simulationId !== 'second-brain') throw new Error(`Manca lo studio per «${targetId}»`);
  panel.setTitle(game.text(activity.titleKey));
  return createBrain(panel.body, game, targetId);
};

export default studio;
