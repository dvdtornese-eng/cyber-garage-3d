import { expect, test } from '@playwright/test';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext };

test.use({ viewport: { width: 640, height: 360 } });

test('a tempo: chi colpisce quando l’anello si chiude prende quasi tutti i blocchi', async ({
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
    game.open({ kind: 'play', minigameId: 'a-tempo' });
  });
  await page.getByRole('button', { name: 'Comincia', exact: true }).click();
  await expect(page.locator('.at-board')).toHaveText('Presi 0 di 16');
  // Il giocatore vive nella pagina: da fuori, su una macchina lenta, arriverebbe sempre tardi.
  await page.evaluate(() => {
    const host = document.querySelector('.mg-surface')!;
    window.setInterval(() => {
      const left = Number(document.querySelector<HTMLElement>('.at-board')?.dataset.next?.split(':')[2] ?? 9);
      if (left < 0.1) host.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowUp', bubbles: true }));
    }, 20);
  });
  const result = page.locator('.mg-result');
  await expect(result).toBeVisible({ timeout: 90_000 });
  await page.screenshot({ path: info.outputPath('tempo.png') });
  await expect(result).toContainText('Vedere, sentire e muoversi');
  const caught = Number((await page.locator('.at-board').textContent())!.match(/\d+/)![0]);
  expect(caught).toBeGreaterThan(8);
  await page.keyboard.press('Escape');
  await expect(page.locator('.mg')).toHaveCount(0);
  expect(problems).toEqual([]);
});
