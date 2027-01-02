import { expect, test, type Page } from '@playwright/test';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext };

test.describe.configure({ timeout: 600_000 });

const LONG = { timeout: 120_000 };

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
      draft.minigames['lo-scambio'] = { reached, best: [], plays: 1 };
    });
    document.querySelector('.debug')?.remove();
    void garage.open({ kind: 'play', minigameId: 'lo-scambio', level: reached });
  }, level);
  await expect(page.locator('.mg-card')).toBeVisible({ timeout: 60_000 });
  return problems;
}

/** Cambia gli scambi finché la partenza è quella giusta. */
async function prepare(page: Page, press: (key: string) => Promise<void>): Promise<void> {
  const game = page.locator('.sc');
  await expect(game).toHaveAttribute('data-state', 'ready');
  for (let i = 0; i < 8; i++) {
    const next = await game.getAttribute('data-next');
    if (!next) return;
    await press(next);
  }
}

test('lo scambio: con il mouse si preparano le leve e si vince al primo avvio', async ({ page }, info) => {
  await page.setViewportSize({ width: 1000, height: 562 });
  const problems = await open(page, 0);
  await page.locator('.mg-card [data-key="play"]').click();
  await prepare(page, (key) => page.locator(`[data-key="${key}"]`).click());
  await page.screenshot({ path: info.outputPath('pronto.png') });
  await page.locator('[data-key="sc-go"]').click();
  await expect(page.locator('.mg-line-result')).toContainText('Tutti a posto al primo avvio.', LONG);
  await page.screenshot({ path: info.outputPath('vinta.png') });
  expect(problems).toEqual([]);
});

test('lo scambio: al primo livello non si perde, i pacchi tornano in fila', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 562 });
  const problems = await open(page, 0);
  await page.locator('.mg-card [data-key="play"]').click();
  await page.locator('[data-key="sc-go"]').click();
  await expect(page.locator('.sc')).toHaveAttribute('data-state', 'running');
  await expect(page.locator('.sc')).toHaveAttribute('data-state', 'ready', LONG);
  await expect(page.locator('.sc-chip.sc-no')).toHaveCount(3);
  await expect(page.locator('.mg-hint')).toContainText('ha sbagliato cassa');
  await expect(page.locator('.mg-result')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('lo scambio: dal secondo livello gli avvii sono tre', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 562 });
  const problems = await open(page, 2);
  await page.locator('.mg-card [data-key="play"]').click();
  for (let left = 2; left > 0; left--) {
    await page.locator('[data-key="sc-go"]').click();
    await expect(page.locator('.sc')).toHaveAttribute('data-state', 'ready', LONG);
    await expect(page.locator('.sc-note')).toContainText(`Avvii rimasti: ${left}`);
  }
  await page.locator('[data-key="sc-go"]').click();
  await expect(page.locator('.mg-line-result')).toContainText('cercava', LONG);
  expect(problems).toEqual([]);
});

test('lo scambio: si gioca con la sola tastiera', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 562 });
  const problems = await open(page, 0);
  await page.locator('.mg-card [data-key="play"]').press('Enter');
  const first = page.locator('[data-key="sw-0"]');
  await page.keyboard.press('ArrowRight');
  await expect(first).toBeFocused();
  const before = await first.getAttribute('aria-label');
  await page.keyboard.press('Space');
  await expect(first).not.toHaveAttribute('aria-label', before!);
  await expect(page.locator('.sc')).toHaveAttribute('data-next', '');
  await page.keyboard.press('Enter');
  await expect(page.locator('.mg-line-result')).toContainText('Tutti a posto', LONG);
  expect(problems).toEqual([]);
});

test.describe('telefono', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test('lo scambio: l’ultimo livello sta nello schermo ed è grande come un dito', async ({ page }, info) => {
    const problems = await open(page, 5);
    await page.locator('.mg-card [data-key="play"]').tap();
    await expect(page.locator('.sc-switch')).toHaveCount(5);
    await expect(page.locator('.sc-chip')).toHaveCount(8);
    for (const node of await page.locator('.sc-switch, .sc-go, .sc-strip').all()) {
      const box = (await node.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(844);
      expect(box.y + box.height).toBeLessThanOrEqual(390);
    }
    await page.screenshot({ path: info.outputPath('telefono.png') });
    await prepare(page, (key) => page.locator(`[data-key="${key}"]`).tap());
    await page.locator('.sc-go').tap();
    await expect(page.locator('.mg-line-result')).toContainText('Tutti a posto', LONG);
    expect(problems).toEqual([]);
  });
});
