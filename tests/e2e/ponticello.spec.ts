import { expect, test } from '@playwright/test';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext };

test.use({ viewport: { width: 640, height: 360 } });

test('il ponticello: due bastoncini nel muro e il carrello passa, solo con i tasti', async ({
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
    game.open({ kind: 'play', minigameId: 'il-ponticello' });
  });
  await page.getByRole('button', { name: 'Comincia', exact: true }).click();
  const count = page.locator('.pz-count');
  await expect(count).toHaveAttribute('data-rods', '0');
  // Si parte dall'angolo in alto a sinistra: dal foro nel muro alla strada, poi lo stesso dall'altra parte.
  const press = async (...keys: string[]) => {
    for (const key of keys) await page.keyboard.press(key);
  };
  await press('ArrowDown', 'ArrowDown', 'Enter', 'ArrowRight', 'ArrowUp', 'Enter');
  await expect(count).toHaveAttribute('data-rods', '1');
  await press('ArrowRight', 'Enter', 'ArrowRight', 'ArrowDown', 'Enter');
  await expect(count).toHaveAttribute('data-rods', '2');
  await page.screenshot({ path: info.outputPath('ponte.png') });
  await press('Space');
  const result = page.locator('.mg-result');
  await expect(result).toBeVisible({ timeout: 60_000 });
  await expect(result).toContainText('porta il peso fino al muro');
  await page.keyboard.press('Escape');
  await expect(page.locator('.mg')).toHaveCount(0);
  expect(problems).toEqual([]);
});
