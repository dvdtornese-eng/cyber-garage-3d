// L'esperienza «minigioco»: trova i giochi dalle cartelle e li monta nel guscio comune.

import type { ExperienceFactory } from '../contracts';
import { newProgress, type MinigameProgress } from './shell/progress';
import { createShell } from './shell/shell';
import type { Minigame } from './shell/types';

const games = import.meta.glob<Minigame>('./*/index.ts', { eager: true, import: 'default' });

/** In attesa del salvataggio comune: i risultati restano finché la pagina è aperta. */
const results = new Map<string, MinigameProgress>();

const minigames: ExperienceFactory = async ({ game, targetId, panel, models }) => {
  const minigame = games[`./${targetId}/index.ts`];
  if (!minigame) throw new Error(`Manca il minigioco «${targetId}»`);
  panel.setTitle(game.text(minigame.titleKey));
  return createShell(panel.body, {
    game,
    models,
    minigame,
    progress: results.get(targetId) ?? newProgress(),
    onProgress: (progress) => void results.set(targetId, progress),
    onExit: () => panel.close(),
  });
};

export default minigames;
