import { expect, test } from '@playwright/test';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext };

test.use({ viewport: { width: 640, height: 360 } });

test('codice a colori: quattro componenti presi dal nastro con le frecce', async ({ page }, info) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  await page.evaluate(() => {
    const game = (window as unknown as Handle).cyberGarage;
    game.save.update((draft) => {
      draft.settings.quality = 'low';
    });
    game.open({ kind: 'play', minigameId: 'codice-a-colori' });
  });
  await page.getByRole('button', { name: 'Comincia', exact: true }).click();
  const count = page.locator('.cc-count');
  await expect(count).toHaveAttribute('data-phase', 'play');
  // Si passa da un componente all'altro con le frecce, avanti e indietro, e si prende solo quello chiesto.
  let presses = 0;
  await expect(async () => {
    const [chosen, wanted] = await count.evaluate((node) => [node.dataset.chosen, node.dataset.wanted]);
    if (chosen === wanted) await page.keyboard.press('Space');
    else await page.keyboard.press(Math.floor(presses++ / 7) % 2 ? 'ArrowRight' : 'ArrowLeft');
    expect(await count.getAttribute('data-phase')).not.toBe('play');
  }).toPass({ intervals: [60], timeout: 200_000 });
  await expect(count).toHaveAttribute('data-got', '4');
  await page.screenshot({ path: info.outputPath('codice.png') });
  const result = page.locator('.mg-result');
  await expect(result).toBeVisible({ timeout: 60_000 });
  await expect(result).toContainText('frenano la corrente');
  await page.keyboard.press('Escape');
  await expect(page.locator('.mg')).toHaveCount(0);
  expect(problems).toEqual([]);
});
