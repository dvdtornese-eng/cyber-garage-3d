import { expect, test } from '@playwright/test';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext };

test.use({ viewport: { width: 640, height: 360 } });

test('il quartiere in miniatura: il forno lavora col sole e la sera le luci restano accese', async ({
  page,
}, info) => {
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
    game.open({ kind: 'play', minigameId: 'sole-e-vento' });
  });
  await page.getByRole('button', { name: 'Comincia', exact: true }).click();
  const hint = page.locator('.mg-hint');
  await expect(hint).toContainText('È presto');
  await expect(hint).toContainText('Avanza corrente', { timeout: 60_000 });
  const oven = page.getByRole('button', { name: 'Forno' });
  await oven.click();
  await expect(oven).toHaveAttribute('aria-pressed', 'true');
  await page.screenshot({ path: info.outputPath('forno.png') });
  await expect(hint).toContainText('Fatto tutto', { timeout: 90_000 });
  await expect(page.locator('.mg-result')).toContainText('Tutti hanno cenato', { timeout: 90_000 });
  await page.keyboard.press('Escape');
  await expect(page.locator('.mg')).toHaveCount(0);
  expect(problems).toEqual([]);
});
