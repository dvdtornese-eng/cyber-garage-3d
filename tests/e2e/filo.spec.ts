import { expect, test } from '@playwright/test';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext };

// La piazza vera pesa: senza scheda grafica si prova in una finestra piccola e in qualità bassa.
test.use({ viewport: { width: 640, height: 360 } });

test('il filo di PIXEL: il primo disegno si finisce, anche alzando la matita', async ({ page }, info) => {
  // Un disegno intero, al passo della mano da tastiera.
  test.slow();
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
  // Il gioco è nascosto: prima si trova il quaderno di PIXEL.
  await page.evaluate(() => (window as unknown as Handle).cyberGarage.discover('il-quaderno-di-pixel'));
  await page.evaluate(() =>
    (window as unknown as Handle).cyberGarage.open({ kind: 'play', minigameId: 'il-filo-di-pixel' }),
  );
  await page.getByRole('button', { name: 'Comincia' }).click();
  const hud = page.locator('.fp-hud');
  await expect(hud).toContainText('Sbavature: 0 di 5');

  // Col mouse, lontano dalla punta non si comincia.
  await page.locator('.mg-view').click({ position: { x: 40, y: 120 } });
  await expect(page.locator('.mg-hint')).toContainText('Riparti dalla punta');
  await expect(hud).toContainText('Pulito: 0 cm');

  // Da tastiera: Spazio posa la matita, che avanza da sola; Spazio la alza.
  const clean = async () => Number(/Pulito: (\d+) cm/.exec((await hud.textContent())!)![1]);
  await page.keyboard.press('Space');
  await expect.poll(clean).toBeGreaterThanOrEqual(3);
  await page.keyboard.press('Space');
  const lifted = await clean();
  await page.keyboard.press('Space');
  await expect.poll(clean).toBeGreaterThan(lifted);
  await page.screenshot({ path: info.outputPath('filo.png') });
  await expect(page.getByText('PIXEL approva', { exact: false })).toBeVisible({ timeout: 300_000 });
  await page.keyboard.press('Escape');
  await expect(page.locator('.mg')).toHaveCount(0);
  expect(problems).toEqual([]);
});
