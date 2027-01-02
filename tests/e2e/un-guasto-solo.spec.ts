import { expect, test } from '@playwright/test';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext };

// La stanza vera pesa: senza scheda grafica si prova in una finestra piccola e in qualità bassa.
test.use({ viewport: { width: 640, height: 360 } });

test('un guasto solo: al primo livello si trova il pezzo con la sola tastiera', async ({ page }, info) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  await page.evaluate(() => {
    const garage = (window as unknown as Handle).cyberGarage;
    garage.save.update((draft) => {
      draft.settings.quality = 'low';
      draft.discoveries['l-oscilloscopio-saluta'] = 1;
    });
    void garage.open({ kind: 'play', minigameId: 'un-guasto-solo' });
  });
  await page.getByRole('button', { name: 'Comincia' }).click();
  const count = page.locator('.gf-count');
  await expect(count).toContainText('Ricambi: senza fine');
  await page.screenshot({ path: info.outputPath('guasto.png') });

  // Al primo livello si è rotta una delle due scatole: una freccia a destra dall'alimentatore, Invio, e se
  // non era quella si passa all'altra.
  await page.keyboard.press('ArrowRight');
  await expect(count).toHaveAttribute('data-cursor', /^[12]$/);
  const before = await count.getAttribute('data-cursor');
  await page.keyboard.press('Enter');
  const done = page.locator('.mg-line-result');
  // L'esito può arrivare un poco dopo la scena: si aspetta quello, o la frase «era buona».
  await expect(done.or(page.locator('.mg-hint', { hasText: 'era buona' }))).toBeVisible();
  if (!(await done.isVisible())) {
    await page.keyboard.press(before === '1' ? 'ArrowDown' : 'ArrowUp');
    await page.keyboard.press('Enter');
  }
  await expect(done).toContainText('cose ferme');
  await page.keyboard.press('Escape');
  await expect(page.locator('.mg')).toHaveCount(0);
  expect(problems).toEqual([]);
});
