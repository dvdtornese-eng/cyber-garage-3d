import { expect, test } from '@playwright/test';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext };

test.use({ viewport: { width: 640, height: 360 } });

test('dischi al volo: chi cambia i dischi con la spia ambra non perde nessun dato', async ({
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
    game.open({ kind: 'play', minigameId: 'dischi-al-volo' });
  });
  await page.getByRole('button', { name: 'Comincia', exact: true }).click();
  const board = page.locator('.dv-board');
  const result = page.locator('.mg-result');
  await expect(board).toHaveAttribute('data-disks', 'wwww');
  // La prima freccia mostra il cursore sul primo disco: poi si va su quello rotto o vuoto e si preme Invio.
  await page.keyboard.press('ArrowRight');
  let at = 0;
  await expect(async () => {
    if (await result.isVisible()) return;
    const disks = (await board.getAttribute('data-disks')) ?? '';
    const target = disks.search(/[be]/);
    if (target >= 0) {
      for (; at < target; at += 1) await page.keyboard.press('ArrowRight');
      for (; at > target; at -= 1) await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('Enter');
    }
    await expect(result).toBeVisible({ timeout: 200 });
  }).toPass({ timeout: 120_000, intervals: [50] });
  await page.screenshot({ path: info.outputPath('dischi.png') });
  await expect(result).toContainText('Nessun dato perso');
  await page.keyboard.press('Escape');
  await expect(page.locator('.mg')).toHaveCount(0);
  expect(problems).toEqual([]);
});
