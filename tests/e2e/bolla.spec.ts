import { expect, test } from '@playwright/test';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext };

test.use({ viewport: { width: 640, height: 360 } });

test('la bolla: con le frecce arriva nel cerchio e ci resta', async ({ page }, info) => {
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
    game.open({ kind: 'play', minigameId: 'la-bolla' });
  });
  await page.getByRole('button', { name: 'Comincia', exact: true }).click();
  const count = page.locator('.bo-count');
  await expect(count).toHaveAttribute('data-phase', 'play');
  // Si guarda dov'è la bolla e si tiene premuta la freccia che la porta al cerchio; da vicino si lascia andare.
  const [goalX, goalZ] = [0.27, 0];
  const held = new Set<string>();
  const hold = async (key: string, on: boolean) => {
    if (on === held.has(key)) return;
    if (on) held.add(key);
    else held.delete(key);
    await page.keyboard[on ? 'down' : 'up'](key);
  };
  let [lastX, lastZ] = [0, 0];
  await expect(async () => {
    const [x, z] = (await count.getAttribute('data-bubbles'))!.split(',').map(Number) as [number, number];
    const pull = [(goalX - x) * 5 - (x - lastX) * 14, (goalZ - z) * 5 - (z - lastZ) * 14];
    [lastX, lastZ] = [x, z];
    await hold('ArrowRight', pull[0]! > 0.2);
    await hold('ArrowLeft', pull[0]! < -0.2);
    await hold('ArrowDown', pull[1]! > 0.2);
    await hold('ArrowUp', pull[1]! < -0.2);
    expect(await count.getAttribute('data-phase')).not.toBe('play');
  }).toPass({ intervals: [40], timeout: 60_000 });
  await page.screenshot({ path: info.outputPath('bolla.png') });
  const result = page.locator('.mg-result');
  await expect(result).toBeVisible({ timeout: 60_000 });
  await expect(result).toContainText('la bolla sale sempre');
  await page.keyboard.press('Escape');
  await expect(page.locator('.mg')).toHaveCount(0);
  expect(problems).toEqual([]);
});
