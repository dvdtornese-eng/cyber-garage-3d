import { expect, test } from '@playwright/test';

interface Handle {
  cyberGarage: { open(target: object): Promise<void> };
}

test('il drone: pezzi, eliche, controlli al banco, volo e rotta programmata', async ({ page }, info) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  await page.evaluate(() =>
    (window as unknown as Handle).cyberGarage.open({ kind: 'activity', activityId: 'drone-build' }),
  );
  await page.getByRole('button', { name: 'Comincia', exact: true }).click();

  const key = (id: string) => page.locator(`.bench [data-key="${id}"]`);
  const scene = page.getByRole('application', { name: 'Banco del drone' });
  const done = (text: string) => expect(page.getByText(text).first()).toBeVisible();
  const shot = (name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) });
  const press = async (...ids: string[]) => {
    for (const id of ids) await key(id).click();
  };

  // Un pezzo fuori ordine spiega che cosa fa, senza penalità.
  await press('part-motor');
  await done('Motore: fa girare l’elica');
  await press('part-radio', 'part-receiver', 'part-flight-controller');
  await shot('pezzi');
  await press('part-esc', 'part-motor');
  await done('Il comando arriva al motore');
  await press('part-battery', 'part-esc', 'part-motor');
  await done('si incontrano nel regolatore');

  // Un'elica nel verso sbagliato si vede e si cambia.
  await press('spin-ccw', 'corner-fl');
  await done('spingerebbe in giù');
  await shot('elica-sbagliata');
  await press('spin-cw', 'corner-fl', 'corner-rr', 'spin-ccw', 'corner-fr', 'corner-rl');
  await done('Quattro eliche al posto giusto');
  await shot('eliche');

  await press('unmount');
  await done('il banco è sicuro');
  await press('check-frame');
  await done('Struttura a posto');
  await press('check-cell');
  await done('Batteria a posto');
  // Una cosa per volta: la batteria non è ancora offerta.
  await expect(key('battery')).toHaveCount(0);
  await press('radio');
  await done('Radiocomando acceso');
  await press('battery');
  await done('Il drone ha corrente');
  await press('motors');
  await done('nel verso giusto');
  await shot('motori');
  await press('battery');
  await done('Corrente staccata');
  await press('spin-cw', 'corner-fl', 'corner-rr', 'spin-ccw', 'corner-fr', 'corner-rl');
  await done('pronto per il campo');

  await expect(key('battery')).toHaveCount(0);
  await shot('campo-occupato');
  await press('field');
  await done('Campo libero');
  await press('battery');
  await done('Drone acceso');
  await press('fly-up');
  await done('Il drone è in volo');
  await scene.press('ArrowLeft');
  await done('Girato');
  await scene.press('ArrowUp');
  await done('Un riquadro più in là');
  await shot('volo');
  await scene.press('a');
  await done('Atterraggio riuscito');

  // La prima riga c'è già; la via diritta urta il pilone.
  await expect(page.locator('.bench-program li')).toHaveText(['Sali']);
  await shot('rotta-inizio');
  await press('command-forward', 'command-forward', 'run');
  await done('Lì c’è il pilone');
  await expect(page.locator('.bench-stopped')).toContainText('Avanti');
  await shot('rotta-urto');
  await press('remove', 'remove', 'command-left', 'command-forward', 'command-right');
  await press('command-forward', 'command-forward', 'command-forward', 'command-down', 'run');
  await done('Rotta completata');
  await shot('rotta');
  expect(problems).toEqual([]);
});
