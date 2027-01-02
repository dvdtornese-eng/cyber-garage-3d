import { expect, test, type Locator, type Page } from '@playwright/test';

interface Handle {
  cyberGarage: { open(target: object): Promise<void> };
}

// Un telefono tenuto di traverso.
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

/** Ciò che si tocca è tutto nello schermo e grande almeno quanto un dito. */
async function fits(items: Locator): Promise<void> {
  await expect(items.first()).toBeVisible();
  for (const item of await items.all()) {
    await expect(item).toBeInViewport({ ratio: 0.99 });
    const box = (await item.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
  }
}

/** Un dito vero che trascina: il mouse di prova non lo è. */
async function swipe(page: Page, from: Locator, to: Locator): Promise<void> {
  const centre = async (locator: Locator) => {
    const box = (await locator.boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const [a, b] = [await centre(from), await centre(to)];
  const finger = await page.context().newCDPSession(page);
  await finger.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [a] });
  for (let i = 1; i <= 8; i++)
    await finger.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: a.x + ((b.x - a.x) * i) / 8, y: a.y + ((b.y - a.y) * i) / 8 }],
    });
  await finger.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await finger.detach();
}

test('telefono: nel secondo cervello si raccoglie, si taglia e si tira il filo col dito', async ({
  page,
}, info) => {
  const problems = await open(page, 'second-brain');
  const note = (id: string) => page.locator(`[data-card="${id}"] .studio-note`);

  await fits(page.locator('.studio-tray .studio-note'));
  await swipe(page, note('orari'), page.locator('.studio-board'));
  await expect(page.locator('.studio-board [data-card="orari"]')).toBeVisible();
  await note('posti').tap();
  await note('abitudini').tap();
  // Finita la raccolta il cassetto lascia il posto alla bacheca.
  await expect(page.locator('.studio-tray')).toBeHidden();
  await fits(page.locator('.studio-scissors'));
  await page.screenshot({ path: info.outputPath('taglia.png') });
  await page.locator('[data-key="cut-1"]').tap();
  await page.locator('[data-key="cut-2"]').tap();
  await fits(page.locator('.studio-board .studio-note'));
  await swipe(page, page.locator('[data-card="abitudini"] .studio-pin'), note('rocco'));
  await expect(page.locator('.studio-yarn')).toHaveCount(1);
  await page.screenshot({ path: info.outputPath('filo.png') });
  expect(problems).toEqual([]);
});

test('telefono: la mappa si compone toccando le carte, e le forbici sono grandi', async ({ page }, info) => {
  const problems = await open(page, 'concept-map');
  const note = (id: string) => page.locator(`[data-card="${id}"] .studio-note`);
  const word = (name: string) => page.getByRole('button', { name, exact: true });

  await fits(page.locator('.studio-tray .studio-note'));
  await swipe(page, note('domanda'), page.locator('.studio-board'));
  await fits(page.locator('.studio-tray .studio-note'));
  for (const id of ['posti', 'occupati', 'liberi', 'cartello']) await note(id).tap();
  await fits(page.locator('.studio-board .studio-note'));
  for (const [name, a, b] of [
    ['meno', 'posti', 'occupati'],
    ['dà', 'occupati', 'liberi'],
    ['mostra', 'cartello', 'liberi'],
  ] as const) {
    await word(name).tap();
    await note(a).tap();
    await note(b).tap();
  }
  await fits(page.locator('.studio-snip'));
  await page.screenshot({ path: info.outputPath('forbici.png') });
  await page.locator('[data-key="wire-zaino>liberi"]').tap();
  await expect(page.locator('.studio-tag')).toHaveCount(3);
  expect(problems).toEqual([]);
});

test('telefono: il cartello si costruisce e si prova toccando carte e posti', async ({ page }, info) => {
  const problems = await open(page, 'vibe-coding');
  const card = (id: string) => page.locator(`[data-key="card-${id}"]`);
  const cards = page.locator('.vibe-cards .studio-note');

  await fits(cards);
  await card('chiara').tap();
  await fits(cards);
  for (const id of ['conta', 'togli', 'decidi']) await card(id).tap();
  await fits(page.locator('.vibe-seat'));
  for (const i of [0, 1, 2, 3, 3]) await page.locator(`[data-key="seat-${i}"]`).tap();
  await expect(page.locator('.vibe-free.vibe-on')).toHaveCount(1);
  await fits(cards);
  await page.screenshot({ path: info.outputPath('errore.png') });
  expect(problems).toEqual([]);
});
