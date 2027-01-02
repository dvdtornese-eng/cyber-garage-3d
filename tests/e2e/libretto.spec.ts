import { expect, test } from '@playwright/test';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext };
const ADDRESS = '/apps/cyber-garage-3d/?debug';

test('«Portami lì» porta davanti al banco, e una copia della partita si riprende', async ({ page }) => {
  await page.goto(ADDRESS);
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.locator('.cg-minimap')).toBeVisible({ timeout: 90_000 });

  const goTo = (activityId: string) =>
    page.evaluate(async (id) => {
      const game = (window as unknown as Handle).cyberGarage;
      const arrived = await game.goTo({ kind: 'activity', activityId: id });
      // Un fotogramma, perché il giocatore si sposti davvero.
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      return { arrived, at: game.locate({ kind: 'player' }) };
    }, activityId);

  // Dalla piazza: con lo sblocco acceso il braccio robotico si raggiunge subito.
  expect((await goTo('robot-arm')).arrived).toBe(true);
  const board = await goTo('led-circuit');
  expect(board.arrived).toBe(true);
  await page.evaluate(() =>
    (window as unknown as Handle).cyberGarage.save.update((draft) => {
      draft.activities['led-circuit'] = {
        activityVersion: 1,
        simulationVersion: 1,
        completed: true,
        times: 1,
        firstAt: 1,
        lastAt: 1,
        completedModules: [],
        completionMode: {},
        current: null,
        checkpoint: null,
      };
    }),
  );
  // Stessa area: si sposta senza ricaricarla.
  const robot = await goTo('robot-arm');
  expect(robot.arrived).toBe(true);
  expect(robot.at).not.toEqual(board.at);

  const restored = await page.evaluate(() => {
    const { save } = (window as unknown as Handle).cyberGarage;
    const copy = JSON.parse(save.copy());
    copy.exploredObjects = ['electronics-board'];
    return save.restore(JSON.stringify(copy));
  });
  expect(restored).toBe('ok');
  // Uscendo, la partita di prima prova a salvarsi: non deve coprire la copia.
  await page.goto(ADDRESS);
  await expect(page.getByRole('button', { name: 'Continua' })).toBeVisible();
  const explored = await page.evaluate(
    () => (window as unknown as Handle).cyberGarage.save.state.exploredObjects,
  );
  expect(explored).toEqual(['electronics-board']);
});

test('«Portami lì» lascia pronta la postazione chiesta, anche con qualcuno più vicino', async ({ page }) => {
  // Le postazioni sono decine e si visitano tutte.
  test.setTimeout(240_000);
  await page.goto(ADDRESS);
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.locator('.cg-minimap')).toBeVisible({ timeout: 90_000 });

  const wrong = await page.evaluate(async () => {
    const game = (window as unknown as Handle).cyberGarage;
    const activities = [...game.content.activities.values()];
    game.save.update((draft) => {
      for (const { id } of activities)
        draft.activities[id] = {
          activityVersion: 1,
          simulationVersion: 1,
          completed: true,
          times: 1,
          firstAt: 1,
          lastAt: 1,
          completedModules: [],
          completionMode: {},
          current: null,
          checkpoint: null,
        };
    });
    let focused: string | null = null;
    game.events.on('interaction:focus', ({ interactableId, npcId }) => (focused = interactableId ?? npcId));
    const found: string[] = [];
    const stations = [...game.content.areas.values()].flatMap(({ interactables }) => interactables);
    for (const { id, stationId } of activities) {
      const wanted = stations.find((station) =>
        stationId
          ? station.id === stationId
          : station.actions.some((action) => action.kind === 'activity' && action.activityId === id),
      );
      // Le postazioni delle stanze non ancora pronte non stanno nel gioco (`ready-rooms.ts`): lì l'attività si apre dal Libretto.
      if (!wanted) continue;
      // Un favore già reso toglie la sua postazione.
      if (!game.meets(wanted.requires)) continue;
      if (!(await game.goTo({ kind: 'activity', activityId: id }))) found.push(`${id}: non ci arriva`);
      // Senza scheda grafica un fotogramma dura anche un secondo: si aspetta la risposta, non un tempo fisso.
      for (let tries = 0; tries < 50 && focused !== wanted?.id; tries++)
        await new Promise((done) => setTimeout(done, 200));
      // E deve restare quella.
      await new Promise((done) => requestAnimationFrame(() => setTimeout(done, 300)));
      if (focused !== wanted?.id) found.push(`${id}: ${focused} invece di ${wanted?.id}`);
    }
    return found;
  });
  expect(wrong).toEqual([]);
});
