import { expect, test } from '@playwright/test';

interface Handle {
  cyberGarage: { open(target: object): Promise<void> };
}

test('nel circuito l’avviso si legge intero e il pannello è alto quanto serve', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  await page.evaluate(() =>
    (window as unknown as Handle).cyberGarage.open({ kind: 'activity', activityId: 'led-circuit' }),
  );
  const side = page.locator('.workspace-side');
  const safety = page.locator('.cg-activity-safety');
  // Primo passo: niente colonna vuota sotto i comandi.
  await expect(safety).toBeInViewport({ ratio: 1 });
  const height = await side.evaluate((node) => node.getBoundingClientRect().height);
  expect(height).toBeLessThan(600);
  // Passi dei collegamenti, con il pannello più pieno.
  const help = page.getByRole('button', { name: 'Completalo per me' });
  for (let step = 0; step < 7; step++) await help.click();
  await side.evaluate((node) => (node.scrollTop = 0));
  await expect(safety).toBeInViewport({ ratio: 1 });
});

interface Traveller {
  cyberGarage: { travel(areaId: string, spawnId?: string): Promise<void> };
}

test('la mappa del campus si scopre arrivando nei posti e si ricorda', async ({ page }, info) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  const map = page.locator('.cg-bigmap');
  const zone = (id: string) => map.locator(`[data-zone="${id}"]`);

  await page.keyboard.press('m');
  await expect(map).toContainText('Zone scoperte: 1 di 7');
  await expect(zone('viale')).toHaveAttribute('data-known', 'true');
  await expect(zone('ingresso')).toHaveAttribute('data-known', 'false');
  // Ciò che sta in una zona coperta non compare.
  await expect(map).not.toContainText('Ingresso del Garage');
  await expect(map).toContainText('Stanza da scoprire');
  await page.screenshot({ path: info.outputPath('mappa-inizio.png') });
  await page.keyboard.press('m');

  // L'avviso dura pochi secondi e senza scheda grafica il primo fotogramma può durare di più: lo si aspetta dalla pagina.
  const notice = page.evaluate(
    () =>
      new Promise<void>((done) => {
        new MutationObserver((_, observer) => {
          if (!document.body.textContent.includes('Hai scoperto: Ingresso del Garage')) return;
          observer.disconnect();
          done();
        }).observe(document.body, { childList: true, subtree: true });
      }),
  );
  await page.evaluate(() => (window as unknown as Traveller).cyberGarage.travel('campus', 'from-garage'));
  await notice;
  await page.screenshot({ path: info.outputPath('scoperta.png') });
  await page.keyboard.press('m');
  await expect(map).toContainText('Zone scoperte: 2 di 7');
  await expect(zone('ingresso')).toHaveAttribute('data-known', 'true');
  await page.screenshot({ path: info.outputPath('mappa-dopo.png') });
  await page.keyboard.press('m');

  await page.waitForTimeout(800);
  await page.reload();
  await page.getByRole('button', { name: 'Continua' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  await page.keyboard.press('m');
  await expect(map).toContainText('Zone scoperte: 2 di 7');
});
