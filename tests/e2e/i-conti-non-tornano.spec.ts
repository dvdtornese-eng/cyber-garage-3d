import { expect, test, type Page } from '@playwright/test';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext };

test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

async function open(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).tap();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  await page.evaluate(() => {
    const game = (window as unknown as Handle).cyberGarage;
    game.save.update((draft) => {
      draft.settings.quality = 'low';
    });
    document.querySelector('.debug')?.remove();
    return game.open({ kind: 'play', minigameId: 'i-conti-non-tornano' });
  });
  await page.getByRole('button', { name: 'Comincia', exact: true }).tap();
}

/** La coppia che si smentisce, letta dalle carte del primo livello: stessa persona e ora, posti diversi. */
const pair = (page: Page) =>
  page.locator('.cn-card').evaluateAll((cards) => {
    const read = cards.map((card) =>
      ['.cn-who', '.cn-time', '.cn-where'].map((part) => card.querySelector(part)!.textContent),
    );
    for (const [i, a] of read.entries())
      for (const [j, b] of read.entries())
        if (j > i && a[0] === b[0] && a[1] === b[1] && a[2] !== b[2]) return [i, j] as const;
    throw new Error('Nessuna coppia');
  });

test('i conti non tornano: col dito si toccano le due prove e il filo le lega', async ({ page }, info) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  await open(page);
  const cards = page.locator('.cn-card');
  await expect(cards).toHaveCount(5);
  for (const card of await cards.all()) {
    const box = (await card.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    expect(box.x + box.width).toBeLessThanOrEqual(844);
    expect(box.y + box.height).toBeLessThanOrEqual(390);
  }
  await expect(page.locator('.mg-hint')).not.toContainText(/mouse|clic|Spazio|Invio|frecce/i);
  const [a, b] = await pair(page);
  await cards.nth(a).tap();
  await cards.nth(b).tap();
  await expect(page.locator('.cn-threads .cn-wool')).toHaveCount(1);
  await expect(page.locator('.mg-line-result')).toContainText('non poteva essere');
  await page.screenshot({ path: info.outputPath('conti.png') });
  expect(problems).toEqual([]);
});

test('i conti non tornano: si risolve con la sola tastiera', async ({ page }) => {
  await open(page);
  const [a, b] = await pair(page);
  const cards = page.locator('.cn-card');
  for (const at of [a, b]) {
    await cards.nth(at).focus();
    await page.keyboard.press('Enter');
  }
  await expect(page.locator('.cn-threads .cn-wool')).toHaveCount(1);
  await expect(page.locator('.mg-result')).toBeVisible();
});
