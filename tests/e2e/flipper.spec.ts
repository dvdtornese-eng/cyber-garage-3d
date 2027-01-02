import { expect, test } from '@playwright/test';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext };

test.use({ viewport: { width: 640, height: 360 } });

test('il flipper: ogni metà alza la sua paletta, e con le palette si accendono le lampadine', async ({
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
    game.open({ kind: 'play', minigameId: 'il-flipper' });
  });
  await page.getByRole('button', { name: 'Comincia', exact: true }).click();
  const count = page.locator('.fl-count');
  await expect(count).toHaveAttribute('data-phase', 'play');
  for (const [x, up] of [
    [120, '10'],
    [520, '01'],
  ] as const) {
    await page.mouse.move(x, 200);
    await page.mouse.down();
    await expect(count).toHaveAttribute('data-up', up);
    await page.mouse.up();
    await expect(count).toHaveAttribute('data-up', '00');
  }
  await page.keyboard.down('Space');
  await expect(count).toHaveAttribute('data-up', '11');
  await page.keyboard.up('Space');
  // Un giocatore dentro la pagina: preme la freccia quando la pallina arriva sulla paletta.
  await count.evaluate((node) => {
    const host = node.parentElement!;
    const held = [false, false];
    const look = () => {
      if (!node.isConnected) return;
      const balls = ((node as HTMLElement).dataset.balls ?? '')
        .split(' ')
        .filter(Boolean)
        .map((ball) => ball.split(',').map(Number) as [number, number, number, number]);
      [4.2, 9.8].forEach((pivot, side) => {
        const hot = balls.some(([x, y, vx, vy]) => {
          const along = (x + vx * 0.05 - pivot) * (side ? -1 : 1);
          const high = y + vy * 0.05;
          return along > 0.7 && along < 2.5 && high < 2.5 - along * 0.25 && high > 0.1 && vy < 3;
        });
        if (hot === held[side]) return;
        held[side] = hot;
        const code = side ? 'ArrowRight' : 'ArrowLeft';
        host.dispatchEvent(new KeyboardEvent(hot ? 'keydown' : 'keyup', { code, bubbles: true }));
      });
      requestAnimationFrame(look);
    };
    look();
  });
  await expect(count).not.toHaveAttribute('data-phase', 'play', { timeout: 150_000 });
  await page.screenshot({ path: info.outputPath('flipper.png') });
  const result = page.locator('.mg-result');
  await expect(result).toBeVisible({ timeout: 60_000 });
  await expect(result).toContainText('compensato');
  await page.keyboard.press('Escape');
  await expect(page.locator('.mg')).toHaveCount(0);
  expect(problems).toEqual([]);
});
