import { expect, test, type Page } from '@playwright/test';
import words from '../../src/content/texts/it/minigame-quattro-famiglie';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext };

test.describe.configure({ timeout: 600_000 });

const families = Object.entries(words as Record<string, string>)
  .filter(([key]) => key.startsWith('mg.famiglie.w.'))
  .map(([, value]) => value.split(' '));

async function open(page: Page, level: number): Promise<string[]> {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden({ timeout: 60_000 });
  await page.evaluate((reached) => {
    const garage = (window as unknown as Handle).cyberGarage;
    garage.save.update((draft) => {
      draft.settings.quality = 'low';
      draft.minigames['quattro-famiglie'] = { reached, best: [], plays: reached };
    });
    document.querySelector('.debug')?.remove();
    void garage.open({ kind: 'play', minigameId: 'quattro-famiglie', level: reached });
  }, level);
  await expect(page.locator('.mg-card')).toBeVisible({ timeout: 60_000 });
  return problems;
}

/** I biglietti sul pannello, famiglia per famiglia: si riconoscono dalle parole. */
async function sorted(page: Page): Promise<string[][]> {
  await expect(page.locator('.qf-card').first()).toBeVisible();
  const board = await page
    .locator('.qf-card')
    .evaluateAll((nodes) =>
      nodes.map((node) => [node.getAttribute('aria-label')!, node.getAttribute('data-key')!] as const),
    );
  const keys = new Map(board);
  return families
    .filter((family) => family.every((word) => keys.has(word)))
    .map((family) => family.map((word) => keys.get(word)!));
}

test('quattro famiglie: si legano tutte con il mouse', async ({ page }, info) => {
  await page.setViewportSize({ width: 1000, height: 562 });
  const problems = await open(page, 2);
  await page.locator('.mg-card [data-key="play"]').click();
  const board = await sorted(page);
  expect(board).toHaveLength(4);
  for (const family of board) for (const key of family) await page.locator(`[data-key="${key}"]`).click();
  await expect(page.locator('.mg-line-result')).toContainText('Nemmeno uno sbaglio', { timeout: 60_000 });
  await page.screenshot({ path: info.outputPath('vinta.png') });
  expect(problems).toEqual([]);
});

test('quattro famiglie: al quinto sbaglio si perde, e le famiglie si vedono', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 562 });
  const problems = await open(page, 3);
  await page.locator('.mg-card [data-key="play"]').click();
  const board = await sorted(page);
  const mixed = [...board[0]!.slice(0, 3), board[1]![0]!];
  for (let i = 1; i <= 5; i++) {
    for (const key of mixed) await page.locator(`[data-key="${key}"]`).click();
    await expect(page.locator('.qf-count')).toContainText(`Sbagli: ${i} di 4`);
  }
  await expect(page.locator('.mg-line-result')).toContainText('Legate da te: 0 di 4', { timeout: 60_000 });
  expect(problems).toEqual([]);
});

test('quattro famiglie: si gioca con la sola tastiera', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 562 });
  const problems = await open(page, 0);
  await page.locator('.mg-card [data-key="play"]').press('Enter');
  const board = await sorted(page);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.qf-card:focus')).toHaveCount(1);
  for (const family of board)
    for (const key of family) {
      const target = page.locator(`[data-key="${key}"]`);
      for (let i = 0; i < 8 && !(await target.evaluate((node) => node === document.activeElement)); i++)
        await page.keyboard.press('ArrowRight');
      await page.keyboard.press('Space');
    }
  await expect(page.locator('.mg-line-result')).toBeVisible({ timeout: 60_000 });
  expect(problems).toEqual([]);
});

test.describe('telefono', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test('quattro famiglie: sedici biglietti nello schermo e grandi come un dito', async ({ page }, info) => {
    const problems = await open(page, 5);
    await page.locator('.mg-card [data-key="play"]').tap();
    const cards = page.locator('.qf-card');
    await expect(cards).toHaveCount(16);
    const board = await sorted(page);
    for (const node of await cards.all()) {
      const box = (await node.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(844);
      expect(box.y + box.height).toBeLessThanOrEqual(390);
    }
    await page.screenshot({ path: info.outputPath('telefono.png') });
    for (const family of board) for (const key of family) await page.locator(`[data-key="${key}"]`).tap();
    await expect(page.locator('.mg-line-result')).toContainText('Nemmeno uno sbaglio', { timeout: 60_000 });
    expect(problems).toEqual([]);
  });
});
