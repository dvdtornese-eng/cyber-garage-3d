import { expect, test, type Page } from '@playwright/test';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext };

test.describe.configure({ timeout: 300_000 });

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
      draft.settings.calm = false;
      draft.minigames['lo-specchio'] = { reached, best: [], plays: reached };
    });
    document.querySelector('.debug')?.remove();
    void garage.open({ kind: 'play', minigameId: 'lo-specchio', level: reached });
  }, level);
  await expect(page.locator('.mg-card')).toBeVisible({ timeout: 60_000 });
  return problems;
}

/** Mette le calamite che la lavagna chiede, finché non ne manca nessuna. */
async function solve(page: Page, press: (key: string) => Promise<void>): Promise<void> {
  const game = page.locator('.sp');
  for (let i = 0; i < 60; i++) {
    const next = await game.getAttribute('data-next');
    if (!next) return;
    await press(next);
  }
}

test('lo specchio: si completa il disegno con il mouse', async ({ page }, info) => {
  await page.setViewportSize({ width: 1000, height: 562 });
  const problems = await open(page, 0);
  await page.locator('.mg-card [data-key="play"]').click();
  await solve(page, (key) => page.locator(`[data-key="${key}"]`).click());
  await expect(page.getByText('Disegno completo.', { exact: false })).toBeVisible();
  await page.screenshot({ path: info.outputPath('vinta.png') });
  expect(problems).toEqual([]);
});

test('lo specchio: si gioca con la sola tastiera', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 562 });
  const problems = await open(page, 0);
  await page.locator('.mg-card [data-key="play"]').press('Enter');
  // La prima freccia porta sulla prima casella da riempire, a destra dello specchio.
  await page.keyboard.press('ArrowRight');
  const first = page.locator('[data-key="c-3"]');
  await expect(first).toBeFocused();
  await page.keyboard.press('Space');
  await expect(first).toHaveAttribute('aria-label', /calamita gialla/);
  await page.keyboard.press('Enter');
  await expect(first).toHaveAttribute('aria-label', /vuota/);
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('[data-key="c-9"]')).toBeFocused();
  expect(problems).toEqual([]);
});

test('lo specchio: a memoria il telo scende e si può sbirciare', async ({ page }, info) => {
  await page.setViewportSize({ width: 1000, height: 562 });
  const problems = await open(page, 5);
  await page.locator('.mg-card [data-key="play"]').click();
  const peek = page.locator('.sp-peek');
  await expect(peek).toBeVisible({ timeout: 40_000 });
  await page.screenshot({ path: info.outputPath('coperto.png') });
  await peek.click();
  await expect(peek).toBeHidden();
  await expect(peek).toBeVisible({ timeout: 20_000 });
  expect(problems).toEqual([]);
});

test.describe('telefono', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test('lo specchio: tutto nello schermo e grande come un dito', async ({ page }, info) => {
    const problems = await open(page, 4);
    await page.locator('.mg-card [data-key="play"]').tap();
    const cells = page.locator('.sp-cell');
    await expect(cells).toHaveCount(20);
    await expect.poll(async () => (await cells.last().boundingBox())!.width).toBeGreaterThan(0);
    for (const node of await cells.all()) {
      const box = (await node.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(844);
      expect(box.y + box.height).toBeLessThanOrEqual(390);
    }
    await page.screenshot({ path: info.outputPath('telefono.png') });
    await solve(page, (key) => page.locator(`[data-key="${key}"]`).tap());
    await expect(page.locator('.mg-line-result')).toContainText('Disegno completo');
    expect(problems).toEqual([]);
  });
});
