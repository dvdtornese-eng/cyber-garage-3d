// Dal telefono: levetta, sguardo col dito e «Usa», con tocchi veri.

import { expect, test, type Page } from '@playwright/test';
import type { Game } from '../../src/app/game';

test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
// Senza scheda grafica ogni fotogramma è lento.
test.setTimeout(240_000);

type Debug = { cyberGarage: Game };

const feet = (page: Page) =>
  page.evaluate(() => (window as unknown as Debug).cyberGarage.locate({ kind: 'player' })!);
const camera = (page: Page) =>
  page.evaluate(() => (window as unknown as Debug).cyberGarage.camera.position.x);

test('si cammina, si guarda e si parla con le dita', async ({ page, context }) => {
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).tap();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden({ timeout: 120_000 });
  await expect(page.locator('html')).toHaveAttribute('data-input', 'touch');
  // La scheda di benvenuto parla di levetta e «Usa», non di tasti; sta intera nello schermo e un tocco la chiude.
  const welcome = page.locator('.cg-welcome');
  await expect(welcome).toContainText('levetta');
  await expect(welcome).not.toContainText('premi E');
  await expect(welcome.getByRole('button', { name: 'Cominciamo', exact: true })).toBeInViewport({ ratio: 1 });
  await welcome.tap();
  await expect(welcome).toHaveCount(0);
  await expect(page.locator('.cg-keys')).toContainText('Levetta', { useInnerText: true });
  await expect(page.locator('.cg-keys-board')).toBeHidden();

  const cdp = await context.newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...points: [number, number, number][]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([id, x, y]) => ({ id, x, y })) });

  const stick = (await page.locator('.cg-stick').boundingBox())!;
  const x = stick.x + stick.width / 2;
  const y = stick.y + stick.height / 2;
  const up = y - stick.height / 2;
  const [, , before] = await feet(page);
  await touch('touchStart', [1, x, y]);
  await touch('touchMove', [1, x, up]);
  await expect.poll(async () => before - (await feet(page))[2], { timeout: 60_000 }).toBeGreaterThan(1);
  await expect(page.locator('.cg-keys')).toBeHidden();

  // Un secondo dito guarda mentre si cammina.
  const side = await camera(page);
  await touch('touchStart', [1, x, up], [2, 460, 160]);
  await touch('touchMove', [1, x, up], [2, 640, 160]);
  await expect
    .poll(async () => Math.abs((await camera(page)) - side), { timeout: 60_000 })
    .toBeGreaterThan(0.5);
  await touch('touchEnd');

  await page.evaluate(() => {
    const game = (window as unknown as Debug).cyberGarage;
    const [at, , to] = game.locate({ kind: 'npc', id: 'pixel' })!;
    game.events.emit('player:place', { position: [at, 0, to + 1.1], heading: Math.PI });
  });
  await expect(page.getByText('Tocca «Usa» per parlare')).toBeVisible({ timeout: 60_000 });
  await page.locator('.cg-touch-use').tap();
  await expect(page.locator('.cg-touch')).toBeHidden({ timeout: 60_000 });
  await expect(page.getByRole('button', { name: /Dove vado/ })).toBeVisible({ timeout: 60_000 });
});

test('sul telefono il Libretto lascia alla pagina più di metà schermo', async ({ page }) => {
  await page.goto('/apps/cyber-garage-3d/');
  await page.getByRole('button', { name: 'Nuova partita' }).tap();
  await page.locator('.cg-welcome').tap({ timeout: 120_000 });
  await page.locator('.cg-journal-button').tap();
  const sheet = (await page.locator('.cg-journal-page').boundingBox())!;
  expect(sheet.height).toBeGreaterThan(195);
});
