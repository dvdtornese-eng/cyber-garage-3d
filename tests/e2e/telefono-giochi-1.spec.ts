import { expect, test, type Locator, type Page } from '@playwright/test';

// Un telefono di traverso: si gioca col solo dito.
test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

const LOCKS = ['l-anello-acceso', 'la-fila-spenta', 'il-giro-del-robot', 'il-giro-del-tavolo'];
const COMPUTER = /mouse|\bclic|\btasti\b|frecc|Spazio|Invio|Maiusc|\bprem/i;

type Garage = {
  open(request: unknown): Promise<void>;
  save: { update(change: (data: Record<string, Record<string, unknown>>) => void): void };
};

async function open(page: Page, minigameId: string, start: 'play' | 'trial' = 'play'): Promise<void> {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).tap();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden({ timeout: 60_000 });
  await page.evaluate(
    ([id, locks]) => {
      const garage = (window as unknown as { cyberGarage: Garage }).cyberGarage;
      garage.save.update((data) => {
        data.settings!.quality = 'low';
        for (const lock of locks as string[]) data.discoveries![lock] = { at: 1 };
        data.activities!['robot-arm'] = {
          activityVersion: 9,
          simulationVersion: 9,
          completed: true,
          completedModules: [],
        };
      });
      void garage.open({ kind: 'play', minigameId: id });
    },
    [minigameId, LOCKS] as const,
  );
  await page.locator(`.mg-card [data-key="${start}"]`).tap({ timeout: 60_000 });
  await page.evaluate(() => document.querySelector('.debug')?.remove());
  expect(await page.locator('.mg').innerText()).not.toMatch(COMPUTER);
}

/** Un dito vero che striscia: `page.mouse` non lo è. */
async function swipe(page: Page, from: readonly [number, number], to: readonly [number, number]) {
  const session = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: readonly [number, number]) =>
    session.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] });
  await send('touchStart', from);
  for (let i = 1; i <= 10; i++)
    await send('touchMove', [from[0] + ((to[0] - from[0]) * i) / 10, from[1] + ((to[1] - from[1]) * i) / 10]);
  await send('touchEnd');
  await session.detach();
}

/** Nessuno dei due copre l'altro. */
async function apart(one: Locator, other: Locator): Promise<void> {
  const a = (await one.boundingBox())!;
  const b = (await other.boundingBox())!;
  const over = a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  expect(over).toBe(false);
}

test('telefono: anelli in volo, il dito sposta il drone', async ({ page }) => {
  await open(page, 'anelli-in-volo', 'trial');
  await expect(page.locator('.bf-trial')).toContainText('(2/3)', { timeout: 30_000 });
  await swipe(page, [420, 200], [300, 260]);
  // Una strisciata lunga vale i due passi col dito: la prova è finita.
  await expect(page.locator('.bf-trial.bf-over')).toBeVisible();
});

test('telefono: la sequenza di BYTE, si tocca un pulsante', async ({ page }) => {
  await open(page, 'byte-sequence');
  await expect(page.locator('.mg-hint')).toHaveText('Tocca a te.', { timeout: 60_000 });
  await page.locator('.bs-pad[data-side="0"]').tap();
  await expect
    .poll(async () =>
      (await page.locator('.bs-done').count()) > 0 ? 'giusto' : await page.locator('.mg-hint').innerText(),
    )
    .not.toBe('Tocca a te.');
});

test('telefono: chi ha bussato, si risponde col dito e le regole non coprono i comandi', async ({ page }) => {
  await open(page, 'chi-ha-bussato');
  await apart(page.locator('.kn-rules'), page.locator('[data-key="out"]'));
  await apart(page.locator('.kn-rules'), page.locator('.mg-bar'));
  await page.locator('[data-key="in"]').tap();
  await expect(page.locator('.kn-count')).not.toHaveText('Scatola 1 di 10');
});

test('telefono: l’ombra giusta, si vince girando col dito', async ({ page }) => {
  await open(page, 'l-ombra-giusta');
  await swipe(page, [340, 240], [490, 240]);
  await expect(page.locator('.mg-result')).toBeVisible({ timeout: 60_000 });
});

test('telefono: non farlo dondolare, un tocco muove il carrello', async ({ page }) => {
  await open(page, 'non-farlo-dondolare');
  await expect(page.locator('.sw-count')).toHaveAttribute('data-swing', 'still');
  await page.touchscreen.tap(520, 215);
  await expect(page.locator('.sw-count')).not.toHaveAttribute('data-swing', 'still', { timeout: 30_000 });
});

test('telefono: spegni le spie, un tocco preme il tasto', async ({ page }) => {
  await open(page, 'spegni-le-spie');
  await page.touchscreen.tap(422, 215);
  await expect(page.locator('.lo-count')).toHaveAttribute('data-moves', '1');
});
