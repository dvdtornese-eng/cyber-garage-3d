import { devices, expect, test, type Page } from '@playwright/test';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext };

// I giochi della piazza sul telefono in orizzontale, solo col dito. La prova guidata dice dove toccare.
const { viewport, userAgent, isMobile, hasTouch } = devices['iPhone 13 landscape'];
// Senza scheda grafica i tre pixel per punto del telefono vero rallenterebbero troppo.
test.use({ viewport, userAgent, isMobile, hasTouch, deviceScaleFactor: 1 });

async function trial(page: Page, id: string, discoveryId?: string) {
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).tap();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden({ timeout: 120_000 });
  // I giochi nascosti prima si trovano.
  if (discoveryId)
    await page.evaluate((x) => (window as unknown as Handle).cyberGarage.discover(x), discoveryId);
  await page.evaluate(
    (x) => (window as unknown as Handle).cyberGarage.open({ kind: 'play', minigameId: x }),
    id,
  );
  await page.getByRole('button', { name: 'Prova guidata' }).tap();
}

/** Il centro del cerchio che indica dove toccare. */
async function spot(page: Page) {
  const ring = page.locator('.bf-spot');
  await expect(ring).toBeVisible({ timeout: 60_000 });
  const box = (await ring.boundingBox())!;
  const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  // Lì sotto c'è il gioco, non la barra in alto né le targhette.
  await expect
    .poll(() =>
      page.evaluate(({ x, y }) => !document.elementFromPoint(x, y)?.closest('.mg-bar, .mg-hint'), at),
    )
    .toBe(true);
  return at;
}

const tapSpot = async (page: Page) => {
  const { x, y } = await spot(page);
  await page.touchscreen.tap(x, y);
};

/** Il dito che resta giù o si muove: Playwright da solo sa solo toccare. */
async function finger(page: Page) {
  const screen = await page.context().newCDPSession(page);
  return (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) =>
    screen.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
}

test('col dito: la lampadina si prova', async ({ page }) => {
  test.slow();
  await trial(page, 'la-lampadina-colpevole', 'la-fila-spenta');
  await tapSpot(page);
  await expect(page.getByText('Prove rimaste: 4')).toBeVisible();
});

test('col dito: una linea sola si percorre', async ({ page }) => {
  test.slow();
  await trial(page, 'una-linea-sola', 'il-giro-del-robot');
  await expect(page.getByText('Strade 0 di 7')).toBeVisible();
  await tapSpot(page);
  await expect(page.getByText('Ora tocca quello vicino.')).toBeVisible();
  // Il cerchio si sposta al fotogramma dopo: un tocco partito prima si ripete.
  await expect(async () => {
    await tapSpot(page);
    await expect(page.getByText('Strade 1 di 7')).toBeVisible({ timeout: 1_000 });
  }).toPass();
});

test('col dito: i getti si prendono', async ({ page }) => {
  test.slow();
  await trial(page, 'getti-a-tempo', 'la-fontana-chiede');
  await expect(page.getByText('(2/2)')).toBeVisible();
  await tapSpot(page);
  await expect(page.locator('.bf-trial.bf-over')).toBeVisible();
});

test('col dito: il filo si tiene premuto', async ({ page }) => {
  test.slow();
  const touch = await finger(page);
  await trial(page, 'il-filo-di-pixel', 'il-quaderno-di-pixel');
  const start = await spot(page);
  await touch('touchStart', start.x, start.y);
  await page.waitForTimeout(900);
  await touch('touchEnd');
  await expect(page.getByText('(2/2)')).toBeVisible();
});

test('col dito: la manopola della radio si gira', async ({ page }) => {
  test.slow();
  const touch = await finger(page);
  await trial(page, 'radio-tuner');
  const knob = await spot(page);
  await touch('touchStart', knob.x + 30, knob.y);
  for (let i = 1; i <= 12; i++)
    await touch('touchMove', knob.x + 30 * Math.cos(i / 4), knob.y + 30 * Math.sin(i / 4));
  await touch('touchEnd');
  await expect(page.getByText('(2/3)')).toBeVisible();
});
