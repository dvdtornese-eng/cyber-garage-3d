import { expect, test, type Page } from '@playwright/test';
import type { GameContext } from '../../src/contracts';
import { LEVELS, createGame } from '../../src/minigames/la-combinazione/logic';

type Handle = { cyberGarage: GameContext };

/** Il numero a caso fissato nella pagina, e il seme che ne esce: così la combinazione si conosce. */
const SEED = Math.floor(0.5 * 0x7fffffff);

test.describe.configure({ timeout: 120_000 });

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
      draft.minigames['la-combinazione'] = { reached, best: [], plays: reached };
    });
    void garage.open({ kind: 'play', minigameId: 'la-combinazione', level: reached });
    Math.random = () => 0.5;
  }, level);
  await expect(page.locator('.mg-card')).toBeVisible({ timeout: 60_000 });
  await page.evaluate(() => document.querySelector('.debug')?.remove());
  return problems;
}

test('la combinazione: si apre con la sola tastiera', async ({ page }, info) => {
  await page.setViewportSize({ width: 1000, height: 562 });
  const problems = await open(page, 0);
  await page.locator('.mg-card [data-key="play"]').click();
  const { secret, wheels } = createGame(0, SEED, false);
  for (let roll = 0; roll < secret.length; roll++) {
    for (let k = 0; k < (secret[roll]! - wheels[roll]! + LEVELS[0]!.symbols) % LEVELS[0]!.symbols; k++)
      await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowRight');
  }
  await page.keyboard.press('Enter');
  await expect(page.getByText('Aperta al primo colpo.', { exact: false })).toBeVisible();
  await page.screenshot({ path: info.outputPath('aperta.png') });
  await page.keyboard.press('Escape');
  await expect(page.locator('.mg')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('la combinazione: finiti i tentativi si blocca e si può riprovare', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 562 });
  const problems = await open(page, 1);
  await page.locator('.mg-card [data-key="play"]').click();
  for (let i = 0; i < LEVELS[1]!.tries; i++) await page.locator('.cb-lever').click();
  await expect(page.getByText('La serratura si blocca.', { exact: false })).toBeVisible();
  await page.locator('.mg-result [data-key="again"]').click();
  await expect(page.locator('.cb-tries')).toHaveText('Tentativi: 0 di 6');
  expect(problems).toEqual([]);
});

test.describe('telefono', () => {
  test.use({ viewport: { width: 740, height: 360 }, hasTouch: true, isMobile: true });

  test('la combinazione: la prova guidata col dito, con tutto nello schermo', async ({ page }, info) => {
    const problems = await open(page, 0);
    await page.locator('.mg-card [data-key="trial"]').tap();
    await expect(page.locator('.bf-trial')).toContainText('(1/3)');
    for (const part of await page.locator('.cb-turn, .cb-roll, .cb-lever').all()) {
      const box = (await part.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(740);
      expect(box.y + box.height).toBeLessThanOrEqual(360);
    }
    // Un dito vero che striscia sul primo rullo.
    const roll = (await page.locator('.cb-roll').first().boundingBox())!;
    const x = roll.x + roll.width / 2;
    const y = roll.y + roll.height - 4;
    const session = await page.context().newCDPSession(page);
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: number) =>
      session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: at === undefined ? [] : [{ x, y: at }],
      });
    await send('touchStart', y);
    for (let i = 1; i <= 8; i++) await send('touchMove', y - i * 10);
    await send('touchEnd');
    await expect(page.locator('.bf-trial')).toContainText('(2/3)');
    await page.locator('.cb-lever').tap();
    await expect(page.locator('.cb-strip')).toHaveCount(1);
    await expect(page.locator('.bf-trial.bf-over')).toBeVisible({ timeout: 30_000 });
    await page.screenshot({ path: info.outputPath('telefono.png') });
    expect(await page.locator('.mg').innerText()).not.toMatch(
      /mouse|\bclic|\btasti\b|frecc|Spazio|Invio|Maiusc|\bprem/i,
    );
    expect(problems).toEqual([]);
  });
});
