import { expect, test, type Locator, type Page } from '@playwright/test';

interface Handle {
  cyberGarage: { open(target: object): Promise<void> };
}

test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

async function openActivity(page: Page, activityId: string): Promise<string[]> {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.emulateMedia({ reducedMotion: 'reduce' });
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

/** Grande almeno quanto un dito e tutto sullo schermo; poi si tocca. */
async function finger(target: Locator): Promise<void> {
  await expect(target).toBeInViewport({ ratio: 1 });
  const box = (await target.boundingBox())!;
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
  await target.tap();
}

const done = (page: Page, text: string) => expect(page.getByText(text).first()).toBeVisible();

test('col dito: il drone, dai pezzi alle eliche', async ({ page }, info) => {
  const problems = await openActivity(page, 'drone-build');
  const press = async (...ids: string[]) => {
    for (const id of ids) await finger(page.locator(`.bench [data-key="${id}"]`));
  };

  await press('part-radio', 'part-receiver', 'part-flight-controller', 'part-esc', 'part-motor');
  await done(page, 'Il comando arriva al motore');
  await press('part-battery', 'part-esc', 'part-motor');
  await done(page, 'si incontrano nel regolatore');
  await press('spin-cw', 'corner-fl', 'corner-rr', 'spin-ccw', 'corner-fr', 'corner-rl');
  await done(page, 'Quattro eliche al posto giusto');
  await page.screenshot({ path: info.outputPath('drone.png') });
  await press('unmount');
  await done(page, 'il banco è sicuro');
  expect(problems).toEqual([]);
});

test('col dito: la stampa 3D, dal taglio alle scelte', async ({ page }, info) => {
  const problems = await openActivity(page, 'print-3d');
  const press = async (...ids: string[]) => {
    for (const id of ids) await finger(page.locator(`.bench [data-key="${id}"]`));
  };

  await press('slice', 'layer-up', 'layer-up', 'layer-up', 'layer-up', 'layer-up');
  await done(page, 'Ecco tutti gli strati');
  await press('height-medium', 'infill-light', 'supports-yes');
  await done(page, 'il braccio resta dritto');
  await press('clean', 'load', 'start');
  await done(page, 'il gancio è finito');
  await page.screenshot({ path: info.outputPath('stampa.png') });
  expect(problems).toEqual([]);
});

test('col dito: le reti, dal viaggio alla protezione', async ({ page }, info) => {
  const problems = await openActivity(page, 'network-safety');
  const press = async (...ids: string[]) => {
    for (const id of ids) await finger(page.locator(`.net [data-key="${id}"]`));
  };

  await press('node-router', 'node-internet', 'node-server');
  await done(page, 'Messaggio arrivato');
  await press('link-wifi', 'link-cavo', 'link-sito');
  await done(page, 'il messaggio viaggia in chiaro');
  await page.screenshot({ path: info.outputPath('in-chiaro.png') });
  await press('seal', 'router-password-strong', 'router-protection-new');
  await done(page, 'La rete è al sicuro');
  await press('password-frase', 'second');
  await done(page, 'Accesso ben protetto');
  await press('part-mittente', 'part-fretta', 'part-richiesta', 'part-link');
  await done(page, 'è una truffa');
  await page.screenshot({ path: info.outputPath('truffa.png') });
  await press('reply-segnala');
  await expect(page.getByRole('heading', { name: 'Hai finito' })).toBeVisible();
  expect(problems).toEqual([]);
});
