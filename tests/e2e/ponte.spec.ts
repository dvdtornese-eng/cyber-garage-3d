import { expect, test } from '@playwright/test';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext };

test.use({ viewport: { width: 640, height: 360 } });

test('il ponte storto: chi gira il mondo trova il punto da cui i capi si toccano e il robottino passa', async ({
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
    game.open({ kind: 'play', minigameId: 'il-ponte-storto' });
  });
  await page.getByRole('button', { name: 'Comincia', exact: true }).click();
  const hint = page.locator('.mg-hint');
  await expect(hint).toContainText('Trascina il mondo');
  // Si trascina a tratti nello stesso verso: prima o poi i due cerchi si passano sopra, e lasciando si agganciano.
  await expect(async () => {
    await page.mouse.move(250, 230);
    await page.mouse.down();
    await page.mouse.move(272, 230, { steps: 3 });
    await page.mouse.up();
    await page.waitForTimeout(500);
    await expect(hint).toContainText('Uniti', { timeout: 100 });
  }).toPass({ timeout: 90_000, intervals: [50] });
  await page.screenshot({ path: info.outputPath('ponte.png') });
  await expect(hint).toContainText('Arrivato', { timeout: 30_000 });
  await expect(page.locator('.mg-result')).toContainText('Con due occhi', { timeout: 30_000 });
  await page.keyboard.press('Escape');
  await expect(page.locator('.mg')).toHaveCount(0);
  expect(problems).toEqual([]);
});
