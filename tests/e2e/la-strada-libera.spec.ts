import { expect, test, type Page } from '@playwright/test';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext };

test.describe.configure({ timeout: 600_000 });

async function open(page: Page, level: number, calm = true): Promise<string[]> {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden({ timeout: 60_000 });
  await page.evaluate(
    ([reached, slow]) => {
      const garage = (window as unknown as Handle).cyberGarage;
      garage.save.update((draft) => {
        draft.settings.quality = 'low';
        draft.settings.calm = slow;
        draft.minigames['la-strada-libera'] = { reached, best: [], plays: reached };
      });
      document.querySelector('.debug')?.remove();
      void garage.open({ kind: 'play', minigameId: 'la-strada-libera', level: reached });
    },
    [level, calm] as const,
  );
  await expect(page.locator('.mg-card')).toBeVisible({ timeout: 60_000 });
  return problems;
}

/** «Più lento»: gira ciò che serve e dà il via, finché arriva l'esito. */
async function solve(page: Page, press: (key: string) => Promise<void>): Promise<void> {
  const game = page.locator('.sl');
  for (let i = 0; i < 300; i++) {
    await expect(page.locator('.mg-result, .sl-go:enabled').first()).toBeVisible({ timeout: 60_000 });
    if (await page.locator('.mg-result').isVisible()) return;
    for (let next = await game.getAttribute('data-next'); next; next = await game.getAttribute('data-next')) {
      await press(next);
      // La leva si muove per mezzo secondo.
      await page.waitForTimeout(100);
    }
    await press('sl-go');
  }
}

test('la strada libera: più lento, si vince con il mouse', async ({ page }, info) => {
  await page.setViewportSize({ width: 1000, height: 562 });
  const problems = await open(page, 0);
  await page.locator('.mg-card [data-key="play"]').click();
  await solve(page, (key) => page.locator(`[data-key="${key}"]`).click());
  await expect(page.getByText('Capsule consegnate: 8.', { exact: false })).toBeVisible();
  await page.screenshot({ path: info.outputPath('vinta.png') });
  expect(problems).toEqual([]);
});

test('la strada libera: a partita finita l’aiuto non resta sopra l’esito', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 562 });
  // Al primo livello le capsule non si esauriscono prima di mezzo minuto: l'aiuto arriva prima.
  await open(page, 0, false);
  await page.locator('.mg-card [data-key="play"]').click();
  // Senza toccare niente compare l'aiuto; poi la partita si chiude da sola.
  await expect(page.locator('.mg-stuck')).toBeVisible({ timeout: 90_000 });
  await expect(page.locator('.mg-result')).toBeVisible({ timeout: 120_000 });
  await expect(page.locator('.mg-stuck')).toHaveCount(0);
});

test('la strada libera: si gioca con la sola tastiera', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 562 });
  const problems = await open(page, 0);
  await page.locator('.mg-card [data-key="play"]').press('Enter');
  const first = page.locator('[data-key="sw-0-0"]');
  await page.keyboard.press('ArrowDown');
  await expect(first).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('[data-key="sw-1-0"]')).toBeFocused();
  const before = await page.locator('[data-key="sw-1-0"]').getAttribute('aria-label');
  await page.keyboard.press('Space');
  await expect(page.locator('[data-key="sw-1-0"]')).not.toHaveAttribute('aria-label', before!);
  await expect(page.locator('.sl-go')).toBeEnabled({ timeout: 60_000 });
  const held = await page.locator('.sl').getAttribute('data-held');
  await page.keyboard.press('Enter');
  await expect(page.locator('.sl')).not.toHaveAttribute('data-held', held!);
  expect(problems).toEqual([]);
});

test.describe('telefono', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test('la strada libera: quattro righe, tutto nello schermo e grande come un dito', async ({
    page,
  }, info) => {
    const problems = await open(page, 5);
    await page.locator('.mg-card [data-key="play"]').tap();
    const switches = page.locator('.sl-switch');
    await expect(switches).toHaveCount(12);
    await expect(page.locator('.sl-go')).toBeEnabled({ timeout: 60_000 });
    for (const node of await page.locator('.sl-switch, .sl-go').all()) {
      const box = (await node.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(844);
      expect(box.y + box.height).toBeLessThanOrEqual(390);
    }
    await page.screenshot({ path: info.outputPath('telefono.png') });
    await solve(page, (key) => page.locator(`[data-key="${key}"]`).tap());
    await expect(page.locator('.mg-line-result')).toContainText('Capsule consegnate');
    expect(problems).toEqual([]);
  });
});
