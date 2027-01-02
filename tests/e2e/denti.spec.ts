import { expect, test } from '@playwright/test';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext };

test.use({ viewport: { width: 640, height: 360 } });

test('denti in fila: la ruota grande porta il giro al carico, solo con i tasti', async ({ page }, info) => {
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
    game.open({ kind: 'play', minigameId: 'denti-in-fila' });
  });
  await page.getByRole('button', { name: 'Comincia', exact: true }).click();
  const board = page.locator('.df-board');
  await expect(board).toHaveAttribute('data-loads', 'still');
  // La prima della rastrelliera è la grande; presa, arriva in mezzo al pannello e la calamita fa il resto.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(board).toHaveAttribute('data-loads', 'up');
  const result = page.locator('.mg-result');
  await expect(result).toBeVisible({ timeout: 60_000 });
  await page.screenshot({ path: info.outputPath('denti.png') });
  await expect(result).toContainText('il giro arriva fino al carico');
  await page.keyboard.press('Escape');
  await expect(page.locator('.mg')).toHaveCount(0);
  expect(problems).toEqual([]);
});
