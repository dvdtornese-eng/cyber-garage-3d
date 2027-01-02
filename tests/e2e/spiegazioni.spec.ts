import { expect, test } from '@playwright/test';

// La finestra più bassa che si vuole servire bene.
test.use({ viewport: { width: 1000, height: 562 } });

test('spiegazioni: l’obiettivo si legge senza scorrere e la prova sta nella barra', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  await page.evaluate(() =>
    (window as unknown as { cyberGarage: { open(request: unknown): Promise<void> } }).cyberGarage.open({
      kind: 'play',
      minigameId: 'chi-ha-bussato',
    }),
  );
  await expect(page.locator('.bf-goal')).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Comincia', exact: true })).toBeInViewport({ ratio: 1 });
  const hidden = await page.locator('.mg-card').evaluate((card) => card.scrollHeight - card.clientHeight);
  expect(hidden).toBe(0);
  // Il livello sta nella barra del titolo, mai sopra la scena.
  await expect(page.locator('.experience > header .mg-bar')).toContainText('Livello 1');
  await expect(page.locator('.mg .mg-bar')).toHaveCount(0);

  await page.getByRole('button', { name: 'Prova guidata' }).click();
  await expect(page.locator('.mg-bar .bf-trial')).toBeVisible();
  await expect(page.locator('.mg-view .bf-trial')).toHaveCount(0);
});
