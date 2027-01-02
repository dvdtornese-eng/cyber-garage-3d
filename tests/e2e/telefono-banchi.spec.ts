import { expect, test, type Page } from '@playwright/test';

interface Handle {
  cyberGarage: { open(target: object): Promise<void> };
}

// Telefono di traverso, solo col dito.
test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

async function open(page: Page, activityId: string): Promise<string[]> {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).tap();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  await page.evaluate(
    (id) => (window as unknown as Handle).cyberGarage.open({ kind: 'activity', activityId: id }),
    activityId,
  );
  await page.getByRole('button', { name: 'Comincia', exact: true }).tap();
  return problems;
}

const key = (page: Page, id: string) => page.locator(`dialog [data-key="${id}"]`);

/** I comandi sotto la scena si vedono tutti interi e sono grandi abbastanza per un dito. */
async function reachable(page: Page): Promise<void> {
  const buttons = await page.locator('.bench-controls button:visible, .robot-controls button:visible').all();
  expect(buttons.length).toBeGreaterThan(0);
  for (const button of buttons) {
    await expect(button).toBeInViewport({ ratio: 1 });
    const box = (await button.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
  }
}

async function finished(page: Page, problems: string[]): Promise<void> {
  await expect(page.getByRole('heading', { name: 'Hai finito' })).toBeVisible();
  expect(problems).toEqual([]);
}

test('col dito: la scheda e il banco del circuito', async ({ page }, info) => {
  const problems = await open(page, 'led-circuit');
  // Il cerchio che pulsa segna il processore: lo si tocca sulla scheda.
  const spot = (await page.locator('.bf-spot').boundingBox())!;
  await page.touchscreen.tap(spot.x + spot.width / 2, spot.y + spot.height / 2);
  // Le parti piccole si scelgono anche dall'elenco, che poi resta aperto.
  await key(page, 'parts').tap();
  for (const part of ['pins', 'power']) await key(page, `part-${part}`).tap();
  await key(page, 'breadboard').tap();
  await expect(page.getByText('Metti la lucina nei due fori')).toBeVisible();
  await page.screenshot({ path: info.outputPath('circuito.png') });
  expect(problems).toEqual([]);
});

test('col dito: il braccio robotico fino a sopra il pezzo', async ({ page }, info) => {
  const problems = await open(page, 'robot-arm');
  await reachable(page);
  await key(page, 'tool').tap();
  await key(page, 'speed-slow').tap();
  await expect(page.getByText('Porta la pinza sopra il pezzo.')).toBeVisible();
  await reachable(page);
  for (const id of ['elbow-down', 'elbow-down', 'shoulder-down', 'shoulder-down']) await key(page, id).tap();
  await expect(page.getByText('Scendi e chiudi la pinza.')).toBeVisible();
  await page.screenshot({ path: info.outputPath('braccio.png') });
  expect(problems).toEqual([]);
});

test('col dito: il cassetto di LED', async ({ page }, info) => {
  const problems = await open(page, 'led-drawer');
  await reachable(page);
  await page.screenshot({ path: info.outputPath('cassetto.png') });
  const bins = { a: 'red', b: 'green', c: 'yellow', d: 'green', e: 'red', f: 'yellow' };
  for (const [item, bin] of Object.entries(bins)) {
    await key(page, `item-${item}`).tap();
    await key(page, `bin-${bin}`).tap();
  }
  await reachable(page);
  for (const item of ['b', 'e']) {
    await key(page, `item-${item}`).tap();
    await key(page, 'turn').tap();
  }
  await finished(page, problems);
});

test('col dito: i turni del divano', async ({ page }) => {
  const problems = await open(page, 'break-turns');
  await reachable(page);
  for (const [name, bin] of [
    ['Ada', 't10'],
    ['Lina', 't10'],
    ['Rocco', 't11'],
    ['Amal', 't11'],
    ['Teo', 't12'],
  ] as const) {
    await page.locator('dialog [data-key^="item-"]', { hasText: name }).tap();
    await key(page, `bin-${bin}`).tap();
  }
  await finished(page, problems);
});

for (const [activityId, readings, right] of [
  ['basil-water', ['soil', 'sky'], 'glass'],
  ['nothing-holder', ['hook', 'margin'], 'cap'],
  ['lamp-choice', ['wind', 'panel'], 'wide'],
  ['forgotten-bag', ['note', 'tie', 'badge'], 'lina'],
] as const) {
  test(`col dito: si legge e si decide (${activityId})`, async ({ page }, info) => {
    const problems = await open(page, activityId);
    await reachable(page);
    for (const id of readings) await key(page, `read-${id}`).tap();
    // Ciò che si è letto si ripete in grande sopra i comandi.
    await expect(page.locator('.bench-screen')).toBeInViewport({ ratio: 1 });
    await reachable(page);
    await page.screenshot({ path: info.outputPath(`${activityId}.png`) });
    await key(page, `choose-${right}`).tap();
    await finished(page, problems);
  });
}

test('col dito: l’elica di Gino', async ({ page }, info) => {
  const problems = await open(page, 'gino-prop');
  await reachable(page);
  await key(page, 'spin-ccw').tap();
  await key(page, 'corner-fr').tap();
  await reachable(page);
  await page.screenshot({ path: info.outputPath('gino.png') });
  for (const id of ['field', 'radio', 'battery', 'fly-up']) await key(page, id).tap();
  await finished(page, problems);
});
