import { expect, test, type Page } from '@playwright/test';

// Telefono di traverso, col solo dito: ogni gioco risponde a una mossa vera e parla di dita, non di mouse.
test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

type Garage = {
  save: { update(change: (data: { discoveries: Record<string, { at: number }> }) => void): void };
  events: { emit(name: string, data: unknown): void };
  open(request: unknown): Promise<void>;
};
type Point = readonly [x: number, y: number];

const LOCKS = ['la-palla-di-carta', 'la-moneta-incastrata', 'la-pallina-sparita'];
const COMPUTER = /mouse|clic|Spazio|Invio|frecce|tasti/i;

/** Apre il gioco e comincia una partita, o la prova guidata. */
async function open(page: Page, minigameId: string, button = 'Comincia') {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).tap();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  await page.evaluate(
    ([id, locks]) => {
      const game = (window as unknown as { cyberGarage: Garage }).cyberGarage;
      game.save.update((data) => {
        for (const lock of locks) data.discoveries[lock] = { at: 1 };
      });
      game.events.emit('settings:changed', {});
      document.querySelector('.debug')?.remove();
      return game.open({ kind: 'play', minigameId: id });
    },
    [minigameId, LOCKS] as const,
  );
  await page.getByRole('button', { name: button }).tap();
  await expect(page.locator('.mg-hint')).not.toBeEmpty();
  await expect(page.locator('.mg-hint')).not.toContainText(COMPUTER);
}

/** Un dito vero: si appoggia sul primo punto, passa dagli altri e si alza. */
async function finger(page: Page) {
  const device = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: Point) =>
    device.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] });
  return {
    down: (at: Point) => send('touchStart', at),
    async move(from: Point, to: Point) {
      for (let k = 1; k <= 5; k++)
        await send('touchMove', [
          from[0] + ((to[0] - from[0]) * k) / 5,
          from[1] + ((to[1] - from[1]) * k) / 5,
        ]);
    },
    up: () => send('touchEnd'),
    async tap(at: Point) {
      await send('touchStart', at);
      await send('touchEnd');
    },
  };
}

test('telefono: strato su strato si posa toccando', async ({ page }) => {
  await open(page, 'strato-su-strato');
  const touch = await finger(page);
  // Un tocco dato prima che lo strato arrivi non conta: si riprova.
  await expect(async () => {
    await touch.tap([600, 220]);
    await expect(
      page.locator('.ly-count, .mg-result').filter({ hasText: /Strato 2|Hai fermato/ }),
    ).toBeVisible({
      timeout: 2_000,
    });
  }).toPass();
});

test('telefono: nel calcio balilla il dito muove le stecche e calcia', async ({ page }) => {
  await open(page, 'table-football', 'Prova guidata');
  const touch = await finger(page);
  await touch.down([120, 180]);
  await touch.move([120, 180], [120, 270]);
  await touch.up();
  await expect(page.locator('.bf-trial')).toContainText('(2/2)');
  // Un tocco dato mentre la stecca sta ancora arrivando non calcia: si riprova.
  await expect(async () => {
    await touch.tap([700, 220]);
    await expect(page.getByRole('button', { name: 'Ora si gioca' })).toBeVisible({ timeout: 5_000 });
  }).toPass();
});

test('telefono: i cavi si spostano trascinando', async ({ page }) => {
  await open(page, 'untangle', 'Prova guidata');
  const touch = await finger(page);
  const hint = page.locator('.mg-hint');
  const crossed = async () => Number((await hint.textContent())?.match(/\d+/)?.[0]);
  const before = await crossed();
  /** Il cerchio della prova: prima sullo spinotto da prendere, poi sulla presa dove portarlo. */
  const spot = async (): Promise<Point> => {
    const box = (await page.locator('.bf-spot').boundingBox())!;
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  await expect(page.locator('.bf-spot')).toBeVisible();
  const from = await spot();
  await touch.down(from);
  await expect.poll(spot).not.toEqual(from);
  const to = await spot();
  await touch.move(from, to);
  await touch.up();
  await expect.poll(crossed).toBeLessThan(before);
});

test('telefono: la moneta si mira tenendo giù e cade alzando il dito', async ({ page }) => {
  await open(page, 'la-moneta');
  const touch = await finger(page);
  const hint = page.locator('.mg-hint');
  for (const name of ['Fessura a sinistra', 'Fessura a destra', 'Lascia cadere']) {
    const box = (await page.getByRole('button', { name }).boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  }
  await page.getByRole('button', { name: 'Fessura a sinistra' }).tap();
  await expect(hint).toContainText('Fessura');
  const area = (await page.locator('.mg-surface').boundingBox())!;
  const middle: Point = [area.x + area.width / 2, area.y + area.height / 2];
  const left: Point = [middle[0] - 55, middle[1]];
  const right: Point = [middle[0] + 55, middle[1]];
  await touch.down(left);
  await expect(hint).toContainText('Fessura 1.');
  await touch.move(left, right);
  await expect(hint).toContainText('Fessura 4.');
  // Fin qui la moneta è ancora in mano.
  await expect(hint).toContainText('Monete: 2.');
  await touch.up();
  await expect(page.locator('.mg-result').or(hint.filter({ hasText: /Caduta|Presa/ }))).toBeVisible();
});

test('telefono: la pallina di carta si tira indietro e si lascia', async ({ page }) => {
  await open(page, 'canestro-di-carta');
  const touch = await finger(page);
  const from: Point = [500, 180];
  const to: Point = [430, 260];
  await touch.down(from);
  await touch.move(from, to);
  await touch.up();
  await expect(page.locator('.mg-hint')).toContainText(/Dentro!|Troppo/);
});
