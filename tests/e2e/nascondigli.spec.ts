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

test('il canestro di carta: raccolta la palla, il cestino si apre e si tira da tastiera', async ({
  page,
}) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.locator('.cg-minimap')).toBeVisible({ timeout: 90_000 });

  expect(
    await page.evaluate(() =>
      (window as unknown as Handle).cyberGarage.goTo({ kind: 'discover', discoveryId: 'la-palla-di-carta' }),
    ),
  ).toBe(true);
  await page.keyboard.press('e');
  await page.waitForFunction(() => {
    const game = (window as unknown as Handle).cyberGarage;
    return 'la-palla-di-carta' in game.save.state.discoveries;
  });
  expect(
    await page.evaluate(() =>
      (window as unknown as Handle).cyberGarage.goTo({ kind: 'play', minigameId: 'canestro-di-carta' }),
    ),
  ).toBe(true);
  await expect(page.getByText('Premi E per giocare')).toBeVisible();
  await page.keyboard.press('e');
  await expect(page.getByRole('heading', { name: 'Canestro di carta' })).toBeVisible();
  await page.getByRole('button', { name: /Comincia/ }).click();
  const hint = page.locator('.mg-hint');
  await expect(hint).toContainText('Tira indietro');
  await page.keyboard.down('Space');
  await expect(hint).toContainText('Pallina 1 di 6', { timeout: 180_000 });
  // La forza cresce a ogni fotogramma: si contano quelli, non i secondi, perché il motore rallenta senza scheda grafica.
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        let frames = 0;
        const tick = () => (++frames > 30 ? done() : requestAnimationFrame(tick));
        tick();
      }),
  );
  await page.keyboard.up('Space');
  await expect(hint).toContainText(/Dentro!|Troppo lunga|Troppo corta/, { timeout: 180_000 });
  await page.screenshot({ path: test.info().outputPath('canestro.png') });
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => (window as unknown as Handle).cyberGarage.mode === 'world');
  expect(problems).toEqual([]);
});

test('la moneta: guardata dietro il vetro, il distributore si apre e si gioca da tastiera', async ({
  page,
}) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.locator('.cg-minimap')).toBeVisible({ timeout: 90_000 });

  expect(
    await page.evaluate(() =>
      (window as unknown as Handle).cyberGarage.goTo({
        kind: 'discover',
        discoveryId: 'la-moneta-incastrata',
      }),
    ),
  ).toBe(true);
  await page.keyboard.press('e');
  await page.waitForFunction(() => {
    const game = (window as unknown as Handle).cyberGarage;
    return 'la-moneta-incastrata' in game.save.state.discoveries;
  });
  expect(
    await page.evaluate(() =>
      (window as unknown as Handle).cyberGarage.goTo({ kind: 'play', minigameId: 'la-moneta' }),
    ),
  ).toBe(true);
  await expect(page.getByText('Premi E per giocare')).toBeVisible();
  await page.keyboard.press('e');
  await expect(page.getByRole('heading', { name: 'La moneta' })).toBeVisible();
  await page.getByRole('button', { name: /Comincia/ }).click();
  const hint = page.locator('.mg-hint');
  await expect(hint).toContainText('i puntini mostrano dove cade');
  await page.keyboard.press('ArrowLeft');
  await expect(hint).toContainText('Fessura');
  await page.keyboard.press('Space');
  await expect(page.locator('.mg-line-result').or(hint.filter({ hasText: 'Caduta' }))).toBeVisible({
    timeout: 180_000,
  });
  await page.screenshot({ path: test.info().outputPath('moneta.png') });
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => (window as unknown as Handle).cyberGarage.mode === 'world');
  expect(problems).toEqual([]);
});
