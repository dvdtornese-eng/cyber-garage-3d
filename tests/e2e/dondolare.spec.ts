import { expect, test } from '@playwright/test';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext };

// La stanza vera pesa: senza scheda grafica si prova in una finestra piccola e in qualità bassa.
test.use({ viewport: { width: 640, height: 360 } });

test('il peso del braccio: si trova a braccio finito, il peso dondola e si posa', async ({ page }, info) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  const open = () =>
    page.evaluate(() =>
      (window as unknown as Handle).cyberGarage.open({ kind: 'play', minigameId: 'non-farlo-dondolare' }),
    );

  // Con lo sblocco acceso il gioco si apre anche prima del braccio: le regole vere le prova la prova unitaria.
  await open();
  await expect(page.getByRole('button', { name: 'Comincia', exact: true })).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('.mg')).toHaveCount(0);
  await page.evaluate(() =>
    (window as unknown as Handle).cyberGarage.save.update((draft) => {
      draft.settings.quality = 'low';
      for (const id of ['led-circuit', 'robot-arm'])
        draft.activities[id] = {
          activityVersion: 1,
          simulationVersion: 1,
          completed: true,
          completedModules: [],
        } as unknown as (typeof draft.activities)[string];
    }),
  );

  // «Più lento»: il peso si calma prima. Il carrello va piano verso la cassa e lo si posa.
  await open();
  await page.getByRole('checkbox', { name: 'Più lento' }).check();
  await page.getByRole('button', { name: 'Comincia', exact: true }).click();
  const count = page.locator('.sw-count');
  await expect(count).toContainText('Casse: 0 di 3');
  await page.keyboard.down('ArrowRight');
  await expect(count).toHaveAttribute('data-swing', 'near');
  await page.keyboard.up('ArrowRight');
  await page.screenshot({ path: info.outputPath('dondola.png') });
  const box = (await page.locator('canvas').first().boundingBox())!;
  /** Dove sta sullo schermo un punto del binario, in metri dal centro. */
  const at = (meters: number) =>
    box.x + box.width / 2 + (meters / (2 * 7.8 * Math.tan(Math.PI / 12))) * box.height;
  await page.mouse.move(at(1.2), box.y + box.height * 0.6);
  // Il peso ci mette a calmarsi: senza scheda grafica il tempo del gioco va più piano, vale l'attesa della configurazione.
  await expect(count).toContainText('Casse: 1 di 3', { timeout: 180_000 });
  await page.screenshot({ path: info.outputPath('posato.png') });
  await page.keyboard.press('Escape');
  await expect(page.locator('.mg')).toHaveCount(0);
  expect(problems).toEqual([]);
});
