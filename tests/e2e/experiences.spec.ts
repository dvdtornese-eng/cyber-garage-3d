import { expect, test, type Page } from '@playwright/test';

interface Handle {
  cyberGarage: {
    mode: string;
    open(target: object): Promise<void>;
    stats(): { calls: number; triangles: number; geometries: number; textures: number };
  };
}

const handle = (page: Page) => ({
  open: (target: object) =>
    page.evaluate((value) => (window as unknown as Handle).cyberGarage.open(value), target),
  stats: () => page.evaluate(() => (window as unknown as Handle).cyberGarage.stats()),
});

async function start(page: Page): Promise<string[]> {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  return problems;
}

test('la scheda si smonta, si interroga e si richiude senza lasciare risorse', async ({ page }, info) => {
  const problems = await start(page);
  const game = handle(page);
  const visit = async () => {
    await game.open({ kind: 'explore', objectId: 'electronics-board' });
    await page.getByRole('button', { name: 'Mostra struttura' }).click();
    await page.getByRole('button', { name: 'Processore', exact: true }).first().click();
    await page.getByRole('button', { name: /energia/ }).click();
    await page.waitForTimeout(1500);
    const stats = await game.stats();
    await page.screenshot({ path: info.outputPath('scheda.png') });
    await page.getByRole('button', { name: 'Fine' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    return stats;
  };
  const stats = await visit();
  expect(stats.calls).toBeLessThanOrEqual(120);
  await page.waitForTimeout(200);
  const first = await game.stats();
  await visit();
  await page.waitForTimeout(200);
  const second = await game.stats();
  expect([second.geometries, second.textures]).toEqual([first.geometries, first.textures]);
  expect(problems).toEqual([]);
});

test('il circuito si completa con l’aiuto e il LED si accende', async ({ page }, info) => {
  const problems = await start(page);
  await handle(page).open({ kind: 'activity', activityId: 'led-circuit' });
  const help = page.getByRole('button', { name: 'Completalo per me' });
  for (let step = 0; step < 9; step++) await help.click();
  await expect(help).toHaveCount(0);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: info.outputPath('led.png') });
  expect((await handle(page).stats()).calls).toBeLessThanOrEqual(120);
  // Poi la scheda finale, con il tasto per uscire già scelto.
  await expect(page.locator('[data-key="finale-exit"]')).toBeFocused();
  await page.screenshot({ path: info.outputPath('led-finale.png') });
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(problems).toEqual([]);
});
