import { expect, test } from '@playwright/test';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext };

// La stanza vera pesa: senza scheda grafica si prova in una finestra piccola e in qualità bassa.
test.use({ viewport: { width: 640, height: 360 } });

test('chi ha bussato: si legge il cartellino, si risponde con le frecce, l’errore si spiega', async ({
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
    (window as unknown as Handle).cyberGarage.open({ kind: 'play', minigameId: 'chi-ha-bussato' }),
  );
  await page.getByRole('checkbox', { name: 'Più lento' }).check();
  await page.getByRole('button', { name: 'Comincia', exact: true }).click();

  const count = page.locator('.kn-count');
  // Al primo livello c'è una regola sola: ha il bollino CASA o resta fuori.
  for (let n = 1; n <= 10; n++) {
    await expect(count).toHaveText(`Scatola ${n} di 10`);
    const right = (await page.locator('.kn-tag dd').textContent()) === 'CASA';
    // Il primo si sbaglia apposta: la riga che decideva resta sottolineata.
    const answer = n === 1 ? !right : right;
    await page.keyboard.press(answer ? 'ArrowRight' : 'ArrowLeft');
    if (n > 1) continue;
    await expect(count).toContainText(/Poteva entrare|Non c’era scritto CASA/);
    await expect(page.locator('.kn-decided')).toHaveCount(1);
    await page.screenshot({ path: info.outputPath('errore.png') });
    // Al primo livello non si perde: la stessa scatola aspetta la risposta giusta.
    await page.keyboard.press(right ? 'ArrowRight' : 'ArrowLeft');
  }
  await expect(page.getByText('10 scatole al posto giusto. Ha detto che torna.')).toBeVisible();
  const saved = await page.evaluate(
    () => (window as unknown as Handle).cyberGarage.save.state.minigames['chi-ha-bussato'],
  );
  expect(saved).toEqual({ reached: 1, best: [9], plays: 1 });
  await page.keyboard.press('Escape');
  await expect(page.locator('.mg')).toHaveCount(0);
  expect(problems).toEqual([]);
});
