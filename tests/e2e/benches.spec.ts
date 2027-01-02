import { expect, test, type Page } from '@playwright/test';

interface Handle {
  cyberGarage: { open(target: object): Promise<void> };
}

async function open(page: Page, activityId: string): Promise<string[]> {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  await page.evaluate(
    (id) => (window as unknown as Handle).cyberGarage.open({ kind: 'activity', activityId: id }),
    activityId,
  );
  await page.getByRole('button', { name: 'Comincia', exact: true }).click();
  return problems;
}

test('Smista: i LED per colore e per verso, da tastiera', async ({ page }, info) => {
  const problems = await open(page, 'led-drawer');
  const key = (id: string) => page.locator(`[data-key="${id}"]`);
  await page.screenshot({ path: info.outputPath('cassetto.png') });

  await key('item-a').press('Enter');
  await key('bin-green').press('Enter');
  await expect(page.getByText('Guarda il colore')).toBeVisible();
  // Il pezzo resta in mano: basta il cassetto giusto.
  await key('bin-red').press('Enter');
  for (const [item, bin] of Object.entries({
    b: 'green',
    c: 'yellow',
    d: 'green',
    e: 'red',
    f: 'yellow',
  })) {
    await key(`item-${item}`).press('Enter');
    await key(`bin-${bin}`).press('Enter');
  }
  await page.screenshot({ path: info.outputPath('colori.png') });
  for (const item of ['b', 'e']) {
    await key(`item-${item}`).press('Enter');
    await key('turn').press('Enter');
  }
  await expect(page.getByRole('heading', { name: 'Hai finito' })).toBeVisible();
  await page.screenshot({ path: info.outputPath('ordinato.png') });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('Decidi: il basilico, con una scelta sbagliata e poi quella giusta', async ({ page }, info) => {
  const problems = await open(page, 'basil-water');
  const key = (id: string) => page.locator(`[data-key="${id}"]`);

  await key('read-soil').click();
  await key('read-sky').click();
  await page.screenshot({ path: info.outputPath('letture.png') });
  await key('choose-bucket').click();
  await expect(page.getByText('L’acqua ristagna')).toBeVisible();
  await expect(page.locator('.bench-view[data-mood="flooded"]')).toBeVisible();
  await page.screenshot({ path: info.outputPath('allagato.png') });
  await key('choose-glass').click();
  await expect(page.getByRole('heading', { name: 'Hai finito' })).toBeVisible();
  await page.screenshot({ path: info.outputPath('bene.png') });
  expect(problems).toEqual([]);
});

test('«Completalo per me» ripremuto mentre stampa salta alla fine senza andare avanti', async ({ page }) => {
  const problems = await open(page, 'print-3d');
  const help = page.locator('[data-key="mode-assisted"]');
  const removing = page.getByText('Aspetta che si raffreddi, poi prendi il gancio.').first();
  // Sei passi: il sesto avvia la stampa, che cresce strato per strato.
  for (let i = 0; i < 6; i++) await help.click();
  await expect(removing).toBeVisible();
  await help.click();
  await expect(removing).toBeVisible();
  await help.click();
  await expect(removing).toBeHidden();
  expect(problems).toEqual([]);
});

test('Che cos’è un’onda: il banco mostra il titolo dell’attività nella sua scheda', async ({ page }) => {
  const problems = await open(page, 'radio-wave');
  // Il titolo sta nella barra in alto: senza, il banco non si presenta.
  await expect(page.getByText('Che cos’è un’onda').first()).toBeVisible();
  expect(problems).toEqual([]);
});
