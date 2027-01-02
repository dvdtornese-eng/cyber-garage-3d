import { expect, test } from '@playwright/test';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext };

test.use({ viewport: { width: 640, height: 360 } });

test('il bancone: tre persone servite con le frecce e la barra', async ({ page }, info) => {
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
    game.open({ kind: 'play', minigameId: 'il-bancone' });
  });
  await page.getByRole('button', { name: 'Comincia', exact: true }).click();
  const count = page.locator('.bc-count');
  await expect(count).toHaveAttribute('data-phase', 'play');
  // Si serve ciò che è pronto e qualcuno aspetta; se non c'è niente, si fa partire il caffè.
  await expect(async () => {
    const [chosen, posts, open] = await count.evaluate(
      (node) =>
        [
          Number(node.dataset.chosen),
          node.dataset.posts!.split(' '),
          node.dataset.open!.split(' ').map(Number),
        ] as const,
    );
    const next = open[0] ? 0 : open[1] && posts[1] !== 'busy' ? 1 : -1;
    if (next >= 0) await page.keyboard.press(next === chosen ? 'Space' : 'ArrowRight');
    expect(await count.getAttribute('data-phase')).not.toBe('play');
  }).toPass({ intervals: [60], timeout: 200_000 });
  await page.screenshot({ path: info.outputPath('bancone.png') });
  const result = page.locator('.mg-result');
  await expect(result).toBeVisible({ timeout: 60_000 });
  await expect(result).toContainText('Ogni richiesta è una lista');
  await page.keyboard.press('Escape');
  await expect(page.locator('.mg')).toHaveCount(0);
  expect(problems).toEqual([]);
});
