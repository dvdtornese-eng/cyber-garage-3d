import { expect, test } from '@playwright/test';

interface Handle {
  cyberGarage: { open(target: object): Promise<void> };
}

test('sicurezza e reti: viaggio, tratti in chiaro, router, password e truffa', async ({ page }, info) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  await page.evaluate(() =>
    (window as unknown as Handle).cyberGarage.open({ kind: 'activity', activityId: 'network-safety' }),
  );
  await page.getByRole('button', { name: 'Comincia', exact: true }).click();

  const key = (id: string) => page.locator(`.net [data-key="${id}"]`);
  const done = (text: string) => expect(page.getByText(text)).toBeVisible();
  const shot = (name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) });

  await key('node-server').click();
  await done('non può saltare tappe');
  for (const id of ['router', 'internet']) await key(`node-${id}`).click();
  await shot('viaggio');
  await key('node-server').press('Enter');
  await done('Messaggio arrivato');

  for (const id of ['wifi', 'cavo', 'sito']) await key(`link-${id}`).click();
  await done('il messaggio viaggia in chiaro');
  await shot('in-chiaro');
  await key('seal').click();
  await done('segni senza senso');

  // Una scelta per volta: prima la password, poi la protezione.
  await expect(key('router-protection-new')).toHaveCount(0);
  await shot('router');
  await key('router-password-strong').click();
  await done('Password cambiata');
  await expect(key('router-password-strong')).toHaveCount(0);
  await shot('protezione');
  await key('router-protection-new').click();
  await done('La rete è al sicuro');

  await key('password-simboli').click();
  await done('trucco noto');
  await key('password-frase').click();
  await shot('password');
  await key('second').click();
  await done('Accesso ben protetto');

  await key('part-saluto').click();
  await done('Un saluto da solo');
  for (const id of ['mittente', 'fretta', 'richiesta', 'link']) await key(`part-${id}`).click();
  await done('è una truffa');
  await key('reply-apri').click();
  await done('pagina finta');
  await shot('truffa');
  await key('reply-segnala').click();
  await expect(page.getByRole('heading', { name: 'Hai finito' })).toBeVisible();
  expect(problems).toEqual([]);
});
