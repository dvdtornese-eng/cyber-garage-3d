import { expect, test } from '@playwright/test';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext };

test.use({ viewport: { width: 640, height: 360 } });

test('somma le onde: alzo il primo cursore finché le due righe coincidono, solo con i tasti', async ({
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
    game.open({ kind: 'play', minigameId: 'somma-le-onde' });
  });
  await page.getByRole('button', { name: 'Comincia', exact: true }).click();
  const count = page.locator('.so-count');
  await expect(count).toContainText('0%');
  // Col primo cursore, tacca per tacca, fino al valore giusto.
  const value = Number((await count.getAttribute('data-answer'))!.split(' ')[0]);
  await page.keyboard.press('ArrowRight');
  for (let i = 0; i < value; i++) await page.keyboard.press('ArrowUp');
  await expect(count).toContainText('100%');
  await page.screenshot({ path: info.outputPath('onde.png') });
  const result = page.locator('.mg-result');
  await expect(result).toBeVisible({ timeout: 60_000 });
  await expect(result).toContainText('ampiezza');
  await page.keyboard.press('Escape');
  await expect(page.locator('.mg')).toHaveCount(0);
  expect(problems).toEqual([]);
});
