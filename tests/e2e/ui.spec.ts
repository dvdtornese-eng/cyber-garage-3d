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
