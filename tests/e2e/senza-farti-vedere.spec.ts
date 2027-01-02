import { expect, test } from '@playwright/test';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext };

// La stanza vera pesa: senza scheda grafica si prova in una finestra piccola e in qualità bassa.
test.use({ viewport: { width: 640, height: 360 } });

test('senza farti vedere: seguendo la strada buona si esce con il rapporto, con la sola tastiera', async ({
  page,
}, info) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  await page.evaluate(() => {
    const game = (window as unknown as Handle).cyberGarage;
    game.save.update((draft) => {
      draft.settings.quality = 'low';
    });
    void game.open({ kind: 'play', minigameId: 'senza-farti-vedere' });
  });
  await page.getByRole('button', { name: 'Comincia', exact: true }).click();
  const count = page.locator('.un-count');
  await expect(count).toHaveAttribute('data-moves', '0');
  await page.screenshot({ path: info.outputPath('senza-farti-vedere.png') });

  // La prima mossa si può riprendere.
  await page.keyboard.press((await count.getAttribute('data-next'))!);
  await expect(count).toHaveAttribute('data-moves', '1');
  await page.keyboard.press('KeyZ');

  for (let turn = 0; turn < 20 && !(await page.getByText('Rapporto per Vera').isVisible()); turn++) {
    const before = await count.getAttribute('data-moves');
    await page.keyboard.press((await count.getAttribute('data-next'))!);
    await expect(count).not.toHaveAttribute('data-moves', before!);
  }
  await expect(page.getByText('Password sul foglietto: cambiata.')).toBeVisible();
  await expect(page.getByText('Vera firma', { exact: false })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.mg')).toHaveCount(0);
  expect(problems).toEqual([]);
});
