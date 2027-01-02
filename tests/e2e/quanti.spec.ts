import { expect, test } from '@playwright/test';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext };

test.use({ viewport: { width: 640, height: 360 } });

test('quanti sono: tre casse contate giuste, solo con i tasti', async ({ page }, info) => {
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
    game.open({ kind: 'play', minigameId: 'quanti-sono' });
  });
  await page.getByRole('button', { name: 'Comincia', exact: true }).click();
  const count = page.locator('.qs-count');
  for (let crate = 0; crate < 3; crate++) {
    await expect(count).toContainText(`Cassa ${crate + 1} di 3`);
    await expect(count).toHaveAttribute('data-phase', 'guess', { timeout: 60_000 });
    const many = Number(await count.getAttribute('data-count'));
    for (let i = 0; i < many; i++) await page.keyboard.press('ArrowRight');
    await expect(count).toHaveAttribute('data-value', String(many));
    await page.keyboard.press('Space');
    await expect(count).toHaveAttribute('data-phase', 'show', { timeout: 60_000 });
    if (!crate) await page.screenshot({ path: info.outputPath('cassa.png') });
  }
  const result = page.locator('.mg-result');
  await expect(result).toBeVisible({ timeout: 60_000 });
  await expect(result).toContainText('Fino a quattro cose');
  await page.keyboard.press('Escape');
  await expect(page.locator('.mg')).toHaveCount(0);
  expect(problems).toEqual([]);
});
