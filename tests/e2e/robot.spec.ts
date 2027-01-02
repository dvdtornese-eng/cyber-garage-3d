import { expect, test } from '@playwright/test';

interface Handle {
  cyberGarage: { open(target: object): Promise<void> };
}

test('il braccio robotico: area libera, giunti, urto, presa e programma', async ({ page }, info) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.setViewportSize({ width: 1280, height: 720 });
  // Senza animazioni il braccio arriva subito: la prova non dipende dalla velocità della macchina.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  await page.evaluate(() =>
    (window as unknown as Handle).cyberGarage.open({ kind: 'activity', activityId: 'robot-arm' }),
  );
  await page.getByRole('button', { name: 'Comincia', exact: true }).click();

  const key = (id: string) => page.locator(`.robot [data-key="${id}"]`);
  const scene = page.getByRole('application', { name: 'Banco del braccio' });
  const done = (text: string) => expect(page.getByText(text)).toBeVisible();

  await page.screenshot({ path: info.outputPath('area.png') });
  await key('tool').click();
  await done('Piano libero');
  await key('speed-fast').click();
  await done('la velocità è troppa');
  await page.screenshot({ path: info.outputPath('velocita.png') });
  await key('speed-slow').press('Enter');
  await done('Area pronta');

  await key('elbow-down').click();
  await key('elbow-down').click();
  await scene.press('ArrowDown');
  await scene.press('ArrowDown');
  await done('La pinza è sopra il pezzo');
  await expect(page.getByRole('group', { name: 'Su e giù' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Avanti e indietro' })).toBeVisible();
  await expect(page.getByText('Spalla a')).toBeHidden();
  await page.screenshot({ path: info.outputPath('comandi.png') });

  await scene.press('ArrowDown');
  await scene.press(' ');
  await done('Il pezzo è nella pinza');

  // La via diretta urta il divisorio e il braccio lo mostra senza muoversi.
  await key('elbow-up').click();
  await done('urterebbe il divisorio');
  await expect(page.locator('.robot-view[data-hit]')).toBeVisible();
  await page.screenshot({ path: info.outputPath('urto.png') });
  for (const id of ['shoulder-up', 'shoulder-up', 'elbow-up', 'elbow-up', 'elbow-up', 'elbow-up'])
    await key(id).click();
  for (let i = 0; i < 3; i++) await key('shoulder-down').click();
  await key('grip').click();
  await done('Pezzo sul supporto, senza urti');

  // Un programma nell'ordine sbagliato si ferma alla riga che urta.
  for (const name of ['sopra', 'pezzo', 'chiudi', 'supporto']) await key(`command-${name}`).click();
  await key('run').click();
  await expect(page.locator('.robot-stopped')).toContainText('Vai sul supporto');
  await expect(page.locator('.robot-view[data-hit]')).toBeVisible();
  await page.screenshot({ path: info.outputPath('programma-urto.png') });
  await key('remove').click();
  for (const name of ['alto', 'supporto', 'apri']) await key(`command-${name}`).click();
  await key('run').click();
  await expect(page.getByRole('heading', { name: 'Hai finito' })).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: info.outputPath('finito.png') });
  expect(problems).toEqual([]);
});
