import { expect, test } from '@playwright/test';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext };

// La stanza vera pesa: senza scheda grafica si prova in una finestra piccola e in qualità bassa.
test.use({ viewport: { width: 640, height: 360 } });

test('spegni le spie: seguendo il consiglio si arriva al buio con la sola tastiera', async ({
  page,
}, info) => {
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
    (window as unknown as Handle).cyberGarage.open({ kind: 'play', minigameId: 'spegni-le-spie' }),
  );
  await page.getByRole('checkbox', { name: 'Più lento' }).check();
  await page.getByRole('button', { name: 'Comincia', exact: true }).click();
  await expect(page.locator('.lo-count')).toHaveAttribute('data-moves', '0');
  await page.screenshot({ path: info.outputPath('spie.png') });

  // Al primo livello bastano due mosse: si va al tasto consigliato con le frecce.
  const hint = page.locator('.mg-hint');
  let row = 1;
  let col = 1;
  // Senza aver toccato i tasti la riga dice come si gioca, non dove si è.
  await expect(hint).toContainText('Spegni tutto: ogni tasto cambia anche i vicini.');
  for (let move = 0; move < 2; move++) {
    await expect(hint).toContainText('Prova la riga');
    const [, toRow, toCol] = /Prova la riga (\d), colonna (\d)/
      .exec((await hint.textContent())!)!
      .map(Number);
    for (; row < toRow!; row++) await page.keyboard.press('ArrowDown');
    for (; row > toRow!; row--) await page.keyboard.press('ArrowUp');
    for (; col < toCol!; col++) await page.keyboard.press('ArrowRight');
    for (; col > toCol!; col--) await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Space');
    await expect(page.locator('.lo-count')).toHaveAttribute('data-moves', `${move + 1}`);
  }
  await expect(page.getByText('2 mosse, buio completo.', { exact: false })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.mg')).toHaveCount(0);
  expect(problems).toEqual([]);
});
