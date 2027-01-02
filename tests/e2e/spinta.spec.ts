import { expect, test } from '@playwright/test';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext };

test.use({ viewport: { width: 640, height: 360 } });

test('il volano: chi preme mentre il pedale scende lo fa dondolare fino al verde', async ({ page }, info) => {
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
    game.open({ kind: 'play', minigameId: 'la-spinta-giusta' });
  });
  await page.getByRole('button', { name: 'Comincia', exact: true }).click();
  const count = page.locator('.sg-count');
  await expect(count).toContainText('Lancetta sul verde');

  // Una mano che guarda solo il pedale: Spazio giù quando scende, su quando risale.
  await page.evaluate(() => {
    const surface = document.querySelector('.mg-surface')!;
    const label = document.querySelector<HTMLElement>('.sg-count')!;
    let held = false;
    const watch = () => {
      if (document.querySelector('.mg-result')) return;
      const down = label.dataset.pedal === 'down';
      if (down !== held) {
        held = down;
        surface.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { key: ' ', bubbles: true }));
      }
      requestAnimationFrame(watch);
    };
    watch();
  });
  await expect(page.locator('.mg-result')).toContainText('Spinte piccole', { timeout: 120_000 });
  await page.screenshot({ path: info.outputPath('volano.png') });
  await page.keyboard.press('Escape');
  await expect(page.locator('.mg')).toHaveCount(0);
  expect(problems).toEqual([]);
});
