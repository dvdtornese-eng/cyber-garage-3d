import { expect, test, type Page } from '@playwright/test';
import type { GameContext } from '../../src/contracts';
import { WAY, createGame, next, put, remove, replace } from '../../src/minigames/dentro-il-robottino/logic';

type Handle = { cyberGarage: GameContext };

/** Il numero a caso fissato nella pagina, e il seme che ne esce: così la partita si conosce. */
const SEED = Math.floor(0.5 * 0x7fffffff);
const ARROW = { up: 'ArrowUp', side: 'ArrowDown', back: 'ArrowLeft', turn: 'Enter' } as const;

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
      draft.minigames['dentro-il-robottino'] = { reached, best: [], plays: reached };
    });
    void garage.open({ kind: 'play', minigameId: 'dentro-il-robottino', level: reached });
    Math.random = () => 0.5;
  }, level);
  await expect(page.locator('.mg-card')).toBeVisible({ timeout: 60_000 });
  await page.evaluate(() => document.querySelector('.debug')?.remove());
  return problems;
}

test('dentro il robottino: si ripara con la sola tastiera', async ({ page }, info) => {
  await page.setViewportSize({ width: 1000, height: 562 });
  const problems = await open(page, 0);
  await page.locator('.mg-card [data-key="play"]').click();
  const layer = page.locator('.rb');
  // Con Tab si va solo sui pezzi liberi: all'inizio le due viti.
  await page.keyboard.press('Tab');
  await expect(page.locator('[data-key="bot-vite-1"]')).toBeFocused();

  const game = createGame(0, SEED);
  for (let move = next(game); move.kind !== 'power'; move = next(game)) {
    if (move.kind === 'spare') {
      replace(game, move.slot);
      await page.locator(`[data-key="bot-ricambio-${move.slot}"]`).focus();
      await page.keyboard.press('Enter');
    } else {
      const way = WAY[move.piece];
      const key = move.kind === 'put' ? 'Enter' : ARROW[way];
      if (move.kind === 'put') put(game, move.piece);
      else remove(game, move.piece);
      await page.locator(`[data-key="bot-${move.piece}"]`).focus();
      // Le viti si svitano tenendo Invio.
      if (way === 'turn') await page.keyboard.down('Enter');
      else await page.keyboard.press(key);
      await expect(layer).toHaveAttribute('data-out', String(game.out.length));
      if (way === 'turn') await page.keyboard.up('Enter');
    }
    await expect(layer).toHaveAttribute('data-out', String(game.out.length));
  }
  await page.locator('[data-key="bot-power"]').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Zero viti in più.', { exact: false })).toBeVisible();
  await page.screenshot({ path: info.outputPath('riparato.png') });
  await page.keyboard.press('Escape');
  await expect(page.locator('.mg')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test.describe('telefono', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test('dentro il robottino: la prova guidata col dito, con tutto nello schermo', async ({ page }, info) => {
    const problems = await open(page, 0);
    await page.locator('.mg-card [data-key="trial"]').tap();
    await expect(page.locator('.bf-trial')).toContainText('(1/3)');
    const layer = page.locator('.rb');
    for (const part of await page.locator('.rb-hit:visible').all()) {
      const box = (await part.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(844);
      expect(box.y + box.height).toBeLessThanOrEqual(390);
    }
    const session = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number, y?: number) =>
      session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: x === undefined ? [] : [{ x, y: y! }],
      });
    const centre = async (key: string) => {
      const box = (await page.locator(`[data-key="${key}"]`).boundingBox())!;
      return [box.x + box.width / 2, box.y + box.height / 2] as const;
    };
    const drag = async (key: string, dx: number, dy: number) => {
      const [x, y] = await centre(key);
      await touch('touchStart', x, y);
      for (let i = 1; i <= 8; i++) await touch('touchMove', x + (dx * i) / 8, y + (dy * i) / 8);
      await touch('touchEnd');
    };
    // Col dito le viti si svitano tenendo premuto.
    for (const [i, key] of ['bot-vite-1', 'bot-vite-2'].entries()) {
      await touch('touchStart', ...(await centre(key)));
      await expect(layer).toHaveAttribute('data-out', String(i + 1), { timeout: 60_000 });
      await touch('touchEnd');
    }
    await expect(page.locator('.bf-trial')).toContainText('(2/3)');
    // Il coperchio si sfila in alto, la batteria di lato.
    await drag('bot-coperchio', 0, -90);
    await expect(layer).toHaveAttribute('data-out', '3');
    await drag('bot-batteria', -20, 90);
    await expect(layer).toHaveAttribute('data-out', '4');
    await page.screenshot({ path: info.outputPath('aperto.png') });
    await expect(page.locator('.bf-trial.bf-over')).toBeVisible({ timeout: 30_000 });
    expect(await page.locator('.mg').innerText()).not.toMatch(
      /mouse|\bclic|\btasti\b|frecc|Spazio|Invio|Maiusc/i,
    );
    expect(problems).toEqual([]);
  });
});
