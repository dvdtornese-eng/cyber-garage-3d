import { expect, test } from '@playwright/test';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext };

test('il Libretto: si apre con L, ha quattro pagine, porta al banco e salva una copia', async ({
  page,
}, info) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.locator('.cg-minimap')).toBeVisible({ timeout: 90_000 });

  await page.keyboard.press('l');
  const journal = page.getByRole('dialog', { name: 'Libretto del Garage' });
  await expect(journal).toBeVisible();
  await expect(journal.locator('[data-key="continue"]')).toBeFocused();
  await page.screenshot({ path: info.outputPath('mappa.png') });

  // Le frecce cambiano pagina.
  await journal.getByRole('tab', { name: 'Mappa' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(journal.getByRole('tab', { name: 'Diario' })).toHaveAttribute('aria-selected', 'true');
  await journal.getByRole('tab', { name: 'Giochi e segreti' }).click();
  // Finché è tutto sbloccato ogni gioco ha il suo «Gioca», anche se non lo si è ancora trovato.
  await expect(journal.getByRole('button', { name: 'Gioca', exact: true })).toHaveCount(
    await page.evaluate(() => (window as unknown as Handle).cyberGarage.content.minigames.size),
  );
  await page.screenshot({ path: info.outputPath('giochi.png') });
  await journal.getByRole('tab', { name: 'So fare' }).click();
  await journal.getByRole('tab', { name: 'Mappa' }).click();

  const download = page.waitForEvent('download');
  await journal.getByRole('button', { name: 'Salva una copia' }).click();
  expect((await download).suggestedFilename()).toBe('cyber-garage-copia.json');

  // Seguire un corso: la scelta resta nel salvataggio.
  await journal.locator('[data-key="una-luce-che-funziona-1"]').click();
  await journal.getByRole('button', { name: 'Segui questo corso' }).click();
  expect(await page.evaluate(() => (window as unknown as Handle).cyberGarage.save.state.course)).toBe(
    'una-luce-che-funziona',
  );
  await page.screenshot({ path: info.outputPath('corso.png') });

  await journal.locator('[data-key="continue"]').click();
  await expect(journal).toHaveCount(0);
  await expect(page.locator('.cg-map-next')).toHaveCount(1);
  await page.screenshot({ path: info.outputPath('davanti.png') });

  // Dal Libretto un gioco si apre: ci si arriva e parte.
  await page.keyboard.press('l');
  await journal.getByRole('tab', { name: 'Giochi e segreti' }).click();
  await journal.getByRole('button', { name: 'Gioca', exact: true }).first().click();
  await expect(page.locator('.mg')).toBeVisible({ timeout: 90_000 });
  expect(problems).toEqual([]);
});
