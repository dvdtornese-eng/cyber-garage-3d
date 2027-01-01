import { expect, test } from '@playwright/test';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext };

test('i giochi nascosti si trovano, si aprono e restano nel salvataggio', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.locator('.cg-minimap')).toBeVisible({ timeout: 90_000 });

  for (const [minigameId, title] of [
    ['byte-sequence', 'La sequenza di BYTE'],
    ['untangle', 'Sbroglia i cavi'],
  ] as const) {
    const arrived = await page.evaluate(
      (id) => (window as unknown as Handle).cyberGarage.goTo({ kind: 'play', minigameId: id }),
      minigameId,
    );
    expect(arrived).toBe(true);
    await expect(page.getByText('Premi E per giocare')).toBeVisible();
    await page.keyboard.press('e');
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
    await page.waitForTimeout(500);
    await page.screenshot({ path: test.info().outputPath(`${minigameId}.png`) });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => (window as unknown as Handle).cyberGarage.mode === 'world');
  }
  const found = await page.evaluate(() =>
    Object.keys((window as unknown as Handle).cyberGarage.save.state.minigames),
  );
  expect(found).toEqual(['byte-sequence', 'untangle']);
  expect(problems).toEqual([]);
});
