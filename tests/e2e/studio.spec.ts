import { expect, test, type Page } from '@playwright/test';

interface Handle {
  cyberGarage: { open(target: object): Promise<void> };
}

async function open(page: Page, activityId: string): Promise<string[]> {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  await page.evaluate(
    (id) => (window as unknown as Handle).cyberGarage.open({ kind: 'activity', activityId: id }),
    activityId,
  );
  await page.getByRole('button', { name: 'Comincia', exact: true }).click();
  return problems;
}

test('il second brain si fa con le mani: appunti, forbici, fili e risposta', async ({ page }, info) => {
  const problems = await open(page, 'second-brain');
  const note = (id: string) => page.locator(`[data-card="${id}"] .studio-note`);
  const board = page.locator('.studio-board');

  // Un appunto si trascina, gli altri si toccano; quello che non serve torna nel cassetto.
  await note('orari').dragTo(board, { targetPosition: { x: 190, y: 120 } });
  await note('rumore').click();
  await expect(page.getByText('Lascialo nel cassetto')).toBeVisible();
  await note('posti').click();
  await note('abitudini').press('Enter');
  await page.screenshot({ path: info.outputPath('appunti.png') });

  await page.locator('[data-key="cut-1"]').click();
  await page.locator('[data-key="cut-2"]').press('Enter');
  await expect(note('rocco')).toBeVisible();

  // Un filo si tira dalla puntina, l'altro toccando le due note.
  const pin = (id: string) => page.locator(`[data-card="${id}"] .studio-pin`);
  await pin('abitudini').dragTo(note('rocco'));
  await note('posti').click();
  await note('zaino').click();
  await expect(page.locator('.studio-yarn')).toHaveCount(2);

  await note('posti').click();
  await note('zaino').click();
  await page.getByRole('button', { name: '3 posti' }).click();
  await expect(page.getByRole('heading', { name: 'Hai finito' })).toBeVisible();
  await expect(page.locator('[data-key="finale-exit"]')).toBeFocused();
  await expect(page.getByText('Adesso sai')).toBeVisible();
  await page.screenshot({ path: info.outputPath('second-brain.png') });
  await page.getByRole('button', { name: 'Resto a provare' }).click();
  await expect(page.locator('.cg-activity-module[aria-current]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Ho finito' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('la mappa concettuale: domanda, concetti, fili scritti e correzione', async ({ page }, info) => {
  const problems = await open(page, 'concept-map');
  const card = (id: string) => page.locator(`[data-card="${id}"] .studio-note`);
  const word = (name: string) => page.getByRole('button', { name, exact: true });

  await card('garage').click();
  await expect(page.getByText('domanda troppo grande')).toBeVisible();
  await card('domanda').dragTo(page.locator('.studio-board'), { targetPosition: { x: 400, y: 70 } });
  for (const id of ['posti', 'occupati', 'liberi', 'cartello']) await card(id).click();

  await card('posti').click();
  await card('occupati').click();
  await expect(page.getByText('Prima scegli la parola')).toBeVisible();
  await word('meno').click();
  await card('posti').click();
  await card('occupati').click();
  await word('dà').click();
  await page.locator('[data-card="occupati"] .studio-pin').dragTo(card('liberi'));
  await word('mostra').click();
  await card('cartello').press('Enter');
  await card('liberi').press('Enter');
  await page.screenshot({ path: info.outputPath('da-correggere.png') });

  await page.locator('[data-key="wire-zaino>liberi"]').click();
  await word('è fra i').click();
  await card('zaino').click();
  await card('occupati').click();
  await expect(page.locator('.studio-tag')).toHaveCount(4);
  await expect(page.getByRole('heading', { name: 'Hai finito' })).toBeVisible();
  await page.screenshot({ path: info.outputPath('mappa.png') });
  await page.keyboard.press('e');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('vibe coding: il cartello sbaglia, si corregge la richiesta e cambia davvero', async ({
  page,
}, info) => {
  const problems = await open(page, 'vibe-coding');
  const card = (id: string) => page.locator(`[data-key="card-${id}"]`);
  const seat = (i: number) => page.locator(`[data-key="seat-${i}"]`);
  const free = page.locator('.vibe-free.vibe-on');
  const busy = page.locator('.vibe-busy.vibe-on');

  await card('vaga').click();
  await expect(page.getByText('Non si capisce che cosa fare')).toBeVisible();
  await card('chiara').click();
  await card('conta').dragTo(page.locator('.vibe-screen'));
  await card('togli').click();
  await card('decidi').press('Enter');

  for (const i of [0, 1, 2]) await seat(i).click();
  // Il quarto posto: vuoto, persona, zaino.
  await seat(3).click();
  await seat(3).press('Enter');
  await expect(free).toHaveCount(1);
  await page.screenshot({ path: info.outputPath('errore.png') });
  await card('zaino').click();
  await card('zaini').click();
  await expect(busy).toHaveCount(1);
  await seat(3).click();
  await expect(free).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Hai finito' })).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: info.outputPath('cartello.png') });
  expect(problems).toEqual([]);
});

test('uscire a metà lascia detto da dove si riprende', async ({ page }) => {
  const problems = await open(page, 'concept-map');
  await page.getByRole('button', { name: 'Completalo per me' }).click();
  await page.getByRole('button', { name: 'Chiudi', exact: true }).click();
  await expect(page.getByText('Il lavoro resta qui. Riprendi da:')).toBeVisible();
  expect(problems).toEqual([]);
});
