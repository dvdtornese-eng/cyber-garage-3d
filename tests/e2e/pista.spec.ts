import { expect, test } from '@playwright/test';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext };

test.use({ viewport: { width: 640, height: 360 } });

test('la pista: con il mouse la macchina parte, e rallentando in curva si arriva al traguardo', async ({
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
    game.open({ kind: 'play', minigameId: 'la-pista' });
  });
  await page.getByRole('button', { name: 'Comincia', exact: true }).click();
  const count = page.locator('.pi-count');
  await expect(count).toHaveAttribute('data-phase', 'play');
  await page.mouse.move(320, 220);
  await page.mouse.down();
  await expect(async () => {
    expect(Number(await count.getAttribute('data-speed'))).toBeGreaterThan(2);
  }).toPass({ intervals: [100], timeout: 60_000 });
  await page.mouse.up();
  // Un giocatore dentro la pagina: tiene premuto finché la curva non comincia a tirare.
  await count.evaluate((node) => {
    const host = node.parentElement!;
    let held = false;
    const look = () => {
      if (!node.isConnected) return;
      const { strain, speed } = (node as HTMLElement).dataset;
      const go = Number(strain) < 0.5 && Number(speed) < 9;
      if (go !== held) {
        held = go;
        host.dispatchEvent(new KeyboardEvent(go ? 'keydown' : 'keyup', { code: 'Space', bubbles: true }));
      }
      requestAnimationFrame(look);
    };
    look();
  });
  await expect(count).not.toHaveAttribute('data-phase', 'play', { timeout: 150_000 });
  await page.screenshot({ path: info.outputPath('pista.png') });
  const result = page.locator('.mg-result');
  await expect(result).toBeVisible({ timeout: 60_000 });
  await expect(result).toContainText('guide di metallo');
  await page.keyboard.press('Escape');
  await expect(page.locator('.mg')).toHaveCount(0);
  expect(problems).toEqual([]);
});
