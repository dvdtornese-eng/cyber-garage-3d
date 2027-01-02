import { expect, test } from '@playwright/test';

interface Handle {
  cyberGarage: { open(target: object): Promise<void> };
}

// La finestra più bassa che si vuole servire bene.
test.use({ viewport: { width: 1000, height: 562 } });

test('finestra bassa: nelle attività dello Studio le carte da scegliere si vedono tutte', async ({
  page,
}) => {
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  for (const [activityId, count] of [
    ['vibe-coding', 3],
    ['second-brain', 4],
    ['concept-map', 3],
  ] as const) {
    const cards = page.locator('.studio-tray .studio-note:visible');
    // Chi chiude mentre si sta ancora aprendo trova il gioco occupato: la richiesta si ripete.
    await expect(async () => {
      await page.evaluate(
        (id) => (window as unknown as Handle).cyberGarage.open({ kind: 'activity', activityId: id }),
        activityId,
      );
      await expect(cards).toHaveCount(count, { timeout: 1000 });
    }).toPass();
    for (const card of await cards.all()) await expect(card).toBeInViewport({ ratio: 1 });
    await page.getByRole('button', { name: 'Chiudi' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
});
