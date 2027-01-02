import { expect, test, type Page } from '@playwright/test';
import type { GameContext } from '../../src/contracts';
import { announced, createGame, place, pull } from '../../src/minigames/tieni-acceso-il-garage/logic';

type Handle = { cyberGarage: GameContext };

/** Il numero a caso fissato nella pagina, e il seme che ne esce: così gli attacchi si conoscono. */
const SEED = Math.floor(0.5 * 0x7fffffff);

test.describe.configure({ timeout: 180_000 });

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
      draft.minigames['tieni-acceso-il-garage'] = { reached, best: [], plays: reached };
    });
    void garage.open({ kind: 'play', minigameId: 'tieni-acceso-il-garage', level: reached });
    Math.random = () => 0.5;
  }, level);
  await expect(page.locator('.mg-card')).toBeVisible({ timeout: 60_000 });
  await page.evaluate(() => document.querySelector('.debug')?.remove());
  return problems;
}

const door = (page: Page, at: number) => page.locator(`.tg-door[data-door="${at}"]`);

test('tieni acceso il garage: si vince con la sola tastiera', async ({ page }, info) => {
  await page.setViewportSize({ width: 1000, height: 562 });
  const problems = await open(page, 0);
  await page.locator('.mg-card [data-key="play"]').click();
  const game = createGame(0, SEED, false);
  let selected = 0;
  for (let turn = 0; turn < game.rules.turns; turn++) {
    await expect(page.locator('.tg-readout strong')).toHaveText(`Turno ${turn + 1} di 5`);
    const { at } = announced(game)[0]!;
    await page.keyboard.press('1');
    for (; selected !== at; selected = (selected + 1) % 3) await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    place(game, 'scudo', at);
    await page.keyboard.press('Space');
    pull(game);
  }
  await expect(page.getByText('Il Garage è rimasto acceso.', { exact: false })).toBeVisible();
  // L'esito non copre gli sportelli.
  const card = (await page.locator('.mg-result').boundingBox())!;
  for (const at of [0, 1, 2]) {
    const box = (await door(page, at).boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(card.y);
  }
  await page.screenshot({ path: info.outputPath('acceso.png') });
  await page.keyboard.press('Escape');
  await expect(page.locator('.mg')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('tieni acceso il garage: col mouse si trascina, e si può cambiare idea', async ({ page }, info) => {
  await page.setViewportSize({ width: 1000, height: 562 });
  const problems = await open(page, 3);
  await page.locator('.mg-card [data-key="play"]').click();
  const drag = async (move: string, at: number) => {
    const from = (await page.locator(`[data-key="move-${move}"]`).boundingBox())!;
    const onto = (await door(page, at).boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(onto.x + onto.width / 2, onto.y + onto.height / 2, { steps: 5 });
    await page.mouse.up();
  };
  await drag('copia', 0);
  await expect(door(page, 0)).toHaveAttribute('aria-label', /Mosse pronte: Copia/);
  // Di nuovo nello stesso posto: resta.
  await drag('copia', 0);
  await expect(door(page, 0)).toHaveAttribute('aria-label', /Mosse pronte: Copia/);
  await drag('scudo', 1);
  await expect(page.locator('.tg-left')).toHaveText('Mosse: 0 di 2');
  // Un tocco sulla stessa mossa e sullo stesso sportello la toglie.
  await page.locator('[data-key="move-scudo"]').click();
  await door(page, 1).click();
  await expect(page.locator('.tg-left')).toHaveText('Mosse: 1 di 2');
  await page.screenshot({ path: info.outputPath('mosse.png') });
  await page.locator('.tg-lever').click();
  await expect(page.locator('.tg-readout strong')).toHaveText('Turno 2 di 7');
  await expect(door(page, 0)).toHaveAttribute('aria-label', /Ha la copia\./);
  await page.screenshot({ path: info.outputPath('copia.png') });
  expect(problems).toEqual([]);
});

test.describe('telefono', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test('tieni acceso il garage: la prova guidata col dito, con tutto nello schermo', async ({
    page,
  }, info) => {
    const problems = await open(page, 0);
    await page.locator('.mg-card [data-key="trial"]').tap();
    await expect(page.locator('.bf-trial')).toContainText('(1/3)');
    for (const part of await page.locator('.tg button').all()) {
      const box = (await part.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(844);
      expect(box.y + box.height).toBeLessThanOrEqual(390);
    }
    await expect(page.locator('.bf-trial')).toContainText('(2/3)', { timeout: 30_000 });
    // Un dito vero che porta lo scudo sullo sportello col gettone.
    const from = (await page.locator('[data-key="move-scudo"]').boundingBox())!;
    const onto = (await page.locator('.tg-door:has(.tg-coming:not([hidden]))').boundingBox())!;
    const session = await page.context().newCDPSession(page);
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: { x: number; y: number }) =>
      session.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [at] : [] });
    const a = { x: from.x + from.width / 2, y: from.y + from.height / 2 };
    const b = { x: onto.x + onto.width / 2, y: onto.y + onto.height / 2 };
    await send('touchStart', a);
    for (let i = 1; i <= 8; i++)
      await send('touchMove', { x: a.x + ((b.x - a.x) * i) / 8, y: a.y + ((b.y - a.y) * i) / 8 });
    await send('touchEnd');
    await expect(page.locator('.tg-left')).toHaveText('Mosse: 2 di 3');
    await page.screenshot({ path: info.outputPath('prova.png') });
    await page.locator('.tg-lever').tap();
    await expect(page.locator('.bf-trial.bf-over')).toBeVisible();
    expect(await page.locator('.mg').innerText()).not.toMatch(
      /mouse|\bclic|\btasti\b|frecc|Spazio|Invio|Maiusc|\bprem/i,
    );
    expect(problems).toEqual([]);
  });
});
