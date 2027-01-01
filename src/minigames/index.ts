// L'esperienza «minigioco»: trova giochi e livelli da soli e li monta nel pannello del motore.

import type { ExperienceFactory } from '../contracts';
import { mountMinigame } from './engine';
import { newProgress, type MinigameProgress } from './progress';
import type { MinigameDefinition, MinigameEngine } from './types';

const engines = import.meta.glob<MinigameEngine>('./games/*/index.ts', { eager: true, import: 'default' });
const definitions = Object.values(
  import.meta.glob<MinigameDefinition>('../content/minigames/*.ts', { eager: true, import: 'default' }),
);

/** In attesa del salvataggio comune: i risultati restano finché la pagina è aperta. */
const results = new Map<string, MinigameProgress>();

const minigames: ExperienceFactory = async ({ game, targetId, panel }) => {
  const definition = definitions.find((item) => item.id === targetId);
  const engine = definition && engines[`./games/${definition.engineId}/index.ts`];
  if (!definition || !engine) throw new Error(`Manca il minigioco «${targetId}»`);
  panel.setTitle(game.text(definition.titleKey));
  return mountMinigame(panel.body, {
    game,
    definition,
    engine,
    progress: results.get(definition.id) ?? newProgress(),
    onProgress: (progress) => void results.set(definition.id, progress),
    onExit: () => panel.close(),
  });
};

export default minigames;
