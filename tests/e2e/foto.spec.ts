import { expect, test, type Page } from '@playwright/test';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext };

// La piazza pesa: senza scheda grafica si prova in una finestra piccola e in qualità bassa.
test.use({ viewport: { width: 1000, height: 562 } });

test('la foto giusta: si cammina, da lontano dice che cosa non torna, dal punto giusto si trova', async ({
  page,
}, info) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  await page.locator('.cg-welcome button').click();
  const open = async () => {
    await page.evaluate(() =>
      (window as unknown as Handle).cyberGarage.open({ kind: 'play', minigameId: 'la-foto-giusta' }),
    );
    await page.getByRole('button', { name: 'Comincia', exact: true }).click();
    await expect(page.locator('.walk .fg-print canvas')).toBeVisible();
  };
  await page.evaluate(() =>
    (window as unknown as Handle).cyberGarage.save.update((draft) => {
      draft.settings.quality = 'low';
    }),
  );
  await open();

  // Dalla partenza il posto è sbagliato: camminando si resta in gioco e E risponde.
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(600);
  await page.keyboard.up('KeyW');
  await page.keyboard.press('KeyE');
  await expect(page.locator('.mg-hint')).toContainText('Nella foto');
  await expect(page.locator('.walk')).toHaveCount(1);

  // La foto si ingrandisce con F o con un clic, e un passo la richiude.
  await page.keyboard.press('KeyF');
  await expect(page.locator('.fg-big')).toBeVisible();
  await page.keyboard.press('KeyF');
  await expect(page.locator('.fg-big')).toHaveCount(0);
  await page.locator('.walk .fg-print').click();
  await expect(page.locator('.fg-big')).toBeVisible();
  await page.keyboard.down('KeyS');
  await expect(page.locator('.fg-big')).toHaveCount(0);
  await page.keyboard.up('KeyS');

  // Con la mappa aperta il riquadro si fa da parte, poi torna com'era.
  await page.keyboard.press('KeyM');
  await expect(page.locator('.walk')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.locator('.walk .fg-print canvas')).toBeVisible();

  // Si riparte dal punto dello scatto del primo livello, girati come la foto.
  await page.keyboard.press('Escape');
  await expect(page.locator('.walk')).toHaveCount(0);
  await page.evaluate(async () => {
    const game = (window as unknown as Handle).cyberGarage;
    game.save.update((draft) => {
      draft.location = { areaId: 'campus', position: [15, 0, 9], heading: Math.atan2(2 - 15, -12 - 9) };
    });
    await (game as unknown as { resume(): Promise<void> }).resume();
  });
  await open();
  await page.screenshot({ path: info.outputPath('foto.png') });
  await page.getByRole('button', { name: 'Da qui (E)' }).click();
  await expect(page.getByText('Era proprio qui.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Da qui (E)' })).toBeHidden();
  await page.screenshot({ path: info.outputPath('foto-trovata.png') });
  await page.locator('.mg-result').getByRole('button', { name: 'Esci' }).click();
  await expect(page.locator('.walk')).toHaveCount(0);

  // Anche «Portami lì» verso un altro posto chiude il riquadro: la stampa è della piazza.
  await open();
  // La notizia resta pochi secondi e il primo disegno del posto nuovo può durare di più: la si annota quando compare.
  await page.evaluate(() => {
    new MutationObserver((_, watch) => {
      if (!document.body.textContent?.includes('Gioco chiuso: si riprende dal suo posto.')) return;
      document.body.dataset.told = 'si';
      watch.disconnect();
    }).observe(document.body, { subtree: true, childList: true });
    return (window as unknown as Handle).cyberGarage.goTo({ kind: 'activity', activityId: 'led-circuit' });
  });
  await expect(page.locator('.walk')).toHaveCount(0);
  await expect(page.locator('body')).toHaveAttribute('data-told', 'si');
  expect(problems).toEqual([]);
});

/** Mette chi gioca in un punto della piazza, girato verso un altro. */
const stand = (page: Page, x: number, z: number, toX: number, toZ: number) =>
  page.evaluate(
    async ([x, z, toX, toZ]) => {
      const game = (window as unknown as Handle).cyberGarage;
      game.save.update((draft) => {
        draft.location = {
          areaId: 'campus',
          position: [x!, 0, z!],
          heading: Math.atan2(toX! - x!, toZ! - z!),
        };
      });
      await (game as unknown as { resume(): Promise<void> }).resume();
    },
    [x, z, toX, toZ],
  );

test('la foto giusta: E è solo «da qui», e al livello 3 ci si accovaccia senza chiudere', async ({
  page,
}) => {
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  await page.evaluate(() =>
    (window as unknown as Handle).cyberGarage.save.update((draft) => {
      draft.settings.quality = 'low';
      draft.minigames['la-foto-giusta'] = { reached: 2, best: [], plays: 2 };
      draft.discoveries['il-drone-in-ronda'] = 1;
    }),
  );
  const play = async () => {
    await page.evaluate(() =>
      (window as unknown as Handle).cyberGarage.open({ kind: 'play', minigameId: 'la-foto-giusta' }),
    );
    await page.getByRole('button', { name: 'Livello 3 di 6' }).click();
    await page.getByRole('button', { name: 'Comincia', exact: true }).click();
    await expect(page.locator('.walk .fg-print canvas')).toBeVisible();
  };
  const said = page.locator('.mg-hint');

  // Vicino alla stampa c'è il suo cartellino; col gioco aperto sparisce ed E risponde soltanto.
  await stand(page, 9.9, -4.4, 9, -5);
  await expect(page.locator('.cg-prompt')).toBeVisible();
  await play();
  await expect(page.locator('.cg-prompt')).toBeHidden();
  await expect(said).not.toContainText('dal basso');
  await page.keyboard.press('KeyE');
  await expect(said).toContainText('La foto è scattata dal basso: con C ti accovacci.');
  await expect(page.locator('.walk')).toHaveCount(1);
  await expect(page.locator('.mg')).toHaveCount(1);
  await page.keyboard.press('Escape');

  // Dal punto giusto, in piedi, manca solo l'altezza: C funziona col gioco aperto.
  await stand(page, -15, -11, -9, -18);
  await play();
  await page.keyboard.press('KeyE');
  await expect(said).toContainText('Il posto è giusto.');
  await page.keyboard.press('KeyC');
  // Ci si abbassa al fotogramma dopo il tasto.
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  await page.keyboard.press('KeyE');
  await expect(page.getByText('Era proprio qui', { exact: false })).toBeVisible();
});
