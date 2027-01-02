import { expect, test } from '@playwright/test';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext };

// La stanza vera pesa: senza scheda grafica si prova in una finestra piccola e in qualità bassa.
test.use({ viewport: { width: 640, height: 360 } });

test('strato su strato: si trova alla stampante, si posa uno strato, si esce', async ({ page }, info) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  await page.evaluate(() =>
    (window as unknown as Handle).cyberGarage.save.update((draft) => {
      draft.settings.quality = 'low';
    }),
  );
  await page.evaluate(() =>
    (window as unknown as Handle).cyberGarage.open({ kind: 'play', minigameId: 'strato-su-strato' }),
  );
  await page.getByRole('checkbox', { name: 'Più lento' }).check();
  await page.getByRole('button', { name: 'Comincia', exact: true }).click();
  const count = page.locator('.ly-count');
  await expect(count).toHaveText('Strato 1 di 8 · allineati di fila: 0');

  // Il carro va e viene: si preme finché uno strato si posa (o il primo manca il pezzo e lo si dice).
  const result = page.locator('.mg-result');
  await expect
    .poll(
      async () => {
        await page.keyboard.press('Space');
        if (await result.isVisible()) return true;
        return !(await count.textContent())!.startsWith('Strato 1 ');
      },
      { intervals: [700, 900, 1100] },
    )
    .toBe(true);
  await page.screenshot({ path: info.outputPath('strato.png') });
  await page.keyboard.press('Escape');
  await expect(page.locator('.mg')).toHaveCount(0);
  expect(problems).toEqual([]);
});
