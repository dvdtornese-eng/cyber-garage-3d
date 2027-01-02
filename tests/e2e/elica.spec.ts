import { expect, test } from '@playwright/test';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext };

test.use({ viewport: { width: 640, height: 360 } });

test('l’elica diversa: una pesata sola fra tre eliche, solo con i tasti', async ({ page }, info) => {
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
    game.open({ kind: 'play', minigameId: 'l-elica-diversa' });
  });
  await page.getByRole('button', { name: 'Comincia', exact: true }).click();
  const count = page.locator('.ed-count');
  await expect(count).toHaveAttribute('data-doubts', '-1 -1 -1');
  // La prima sul piatto di sinistra, la seconda su quello di destra, poi si pesa.
  for (const key of ['ArrowRight', 'Space', 'ArrowRight', 'Space']) await page.keyboard.press(key);
  await expect(count).toHaveAttribute('data-left', '0');
  await expect(count).toHaveAttribute('data-right', '1');
  await page.keyboard.press('Enter');
  await expect(count).toHaveAttribute('data-phase', 'won', { timeout: 60_000 });
  await page.screenshot({ path: info.outputPath('bilancia.png') });
  const result = page.locator('.mg-result');
  await expect(result).toBeVisible({ timeout: 60_000 });
  await expect(result).toContainText('tremare tutto il drone');
  await page.keyboard.press('Escape');
  await expect(page.locator('.mg')).toHaveCount(0);
  expect(problems).toEqual([]);
});
