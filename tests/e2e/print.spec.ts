import { expect, test } from '@playwright/test';

interface Handle {
  cyberGarage: { open(target: object): Promise<void> };
}

test('la stampa 3D: strati, scelte, stampa e due difetti da correggere', async ({ page }, info) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  await page.evaluate(() =>
    (window as unknown as Handle).cyberGarage.open({ kind: 'activity', activityId: 'print-3d' }),
  );
  await page.getByRole('button', { name: 'Comincia', exact: true }).click();

  const key = (id: string) => page.locator(`.bench [data-key="${id}"]`);
  const done = (text: string) => expect(page.getByText(text).first()).toBeVisible();
  const shot = (name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) });
  const press = async (...ids: string[]) => {
    for (const id of ids) await key(id).click();
  };

  await press('slice');
  await shot('strati');
  await press('layer-up', 'layer-up', 'layer-up', 'layer-up', 'layer-up');
  await done('Ecco tutti gli strati');

  await press('height-coarse');
  await done('si vedono i gradini');
  await shot('gradini');
  await press('height-medium', 'infill-none');
  await done('si schiaccia');
  await shot('vuoto');
  await press('infill-light');
  await done('robusto e senza sprechi');
  await shot('cedimento');
  await press('supports-yes');
  await done('il braccio resta dritto');

  await press('start');
  await done('Prima pulisci il piatto');
  await press('clean', 'load', 'start');
  await done('il gancio è finito');
  await press('take');
  await done('piatto e ugello scottano');
  await shot('stampa');
  await press('cool', 'take');
  await done('senza scottature');

  // Prima si tocca il punto: la correzione non è ancora chiesta.
  await expect(key('fix-bed')).toHaveCount(0);
  await shot('angoli');
  await press('spot-top');
  await done('Guarda dove tocca il piatto');
  await press('spot-corners');
  await done('piegati in su');
  await expect(key('spot-corners')).toHaveCount(0);
  await shot('correzione');
  await press('fix-faster');
  await done('gli angoli restano su');
  await press('fix-bed');
  await done('la base aderisce tutta');
  await shot('fili');
  await press('spot-gap', 'fix-cooler');
  await done('Pezzo pulito, senza fili');
  await shot('finito');
  expect(problems).toEqual([]);
});
