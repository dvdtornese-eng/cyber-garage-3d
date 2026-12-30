import { expect, test } from '@playwright/test';

interface Handle {
  cyberGarage: { open(target: object): Promise<void> };
}

test('il second brain si fa con le mani: appunti, forbici, fili e risposta', async ({ page }, info) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  await page.evaluate(() =>
    (window as unknown as Handle).cyberGarage.open({ kind: 'activity', activityId: 'second-brain' }),
  );
  const note = (id: string) => page.locator(`[data-card="${id}"] .studio-note`);
  const board = page.locator('.studio-board');

  // Un appunto si trascina, gli altri si toccano; quello che non serve torna nel cassetto.
  await note('orari').dragTo(board, { targetPosition: { x: 190, y: 120 } });
  await note('rumore').click();
  await expect(page.getByText('Lascialo nel cassetto')).toBeVisible();
  await note('posti').click();
  await note('abitudini').press('Enter');
  await page.screenshot({ path: info.outputPath('appunti.png') });

  await page.locator('[data-key="cut-1"]').click();
  await page.locator('[data-key="cut-2"]').press('Enter');
  await expect(note('rocco')).toBeVisible();

  // Un filo si tira dalla puntina, l'altro toccando le due note.
  const pin = (id: string) => page.locator(`[data-card="${id}"] .studio-pin`);
  await pin('abitudini').dragTo(note('rocco'));
  await note('posti').click();
  await note('zaino').click();
  await expect(page.locator('.studio-yarn')).toHaveCount(2);

  await note('posti').click();
  await note('zaino').click();
  await page.getByRole('button', { name: '3 posti' }).click();
  await expect(page.getByText('Attività completata')).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: info.outputPath('second-brain.png') });
  await expect(page.locator('.cg-activity-module[aria-current]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Chiudi', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(problems).toEqual([]);
});
