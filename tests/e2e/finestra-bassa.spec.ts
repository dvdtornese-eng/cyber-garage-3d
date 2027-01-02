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
    await page.evaluate(
      (id) => (window as unknown as Handle).cyberGarage.open({ kind: 'activity', activityId: id }),
      activityId,
    );
    const cards = page.locator('.studio-tray .studio-note:visible');
    await expect(cards).toHaveCount(count);
    for (const card of await cards.all()) await expect(card).toBeInViewport({ ratio: 1 });
    await page.getByRole('button', { name: 'Chiudi' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
});
