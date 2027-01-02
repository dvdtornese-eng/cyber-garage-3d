import { expect, test } from '@playwright/test';
import type { GameContext } from '../../src/contracts';
import { LEVELS } from '../../src/minigames/l-ombra-giusta/logic';

type Handle = { cyberGarage: GameContext };

// La stanza vera pesa: senza scheda grafica si prova in una finestra piccola e in qualità bassa.
test.use({ viewport: { width: 640, height: 360 } });

test('l’ombra giusta: il giro del tavolo scopre la lampada, e con le frecce si riempie la sagoma', async ({
  page,
}, info) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  await page.evaluate(async () => {
    const game = (window as unknown as Handle).cyberGarage;
    game.save.update((draft) => {
      draft.settings.quality = 'low';
    });
    game.events.emit('settings:changed', {});
    await game.travel('garage');
  });
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();

  // Il giro, uno spicchio alla volta attorno al tavolo.
  const found = () =>
    page.evaluate(
      () => 'il-giro-del-tavolo' in (window as unknown as Handle).cyberGarage.save.state.discoveries,
    );
  expect(await found()).toBe(false);
  for (let i = 0; i < 8; i++) {
    await page.evaluate(
      async (angle) => {
        (window as unknown as Handle).cyberGarage.events.emit('player:place', {
          position: [-15.8 + Math.sin(angle) * 1.7, 0, Math.cos(angle) * 1.7],
          heading: angle + Math.PI,
        });
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      },
      (i / 8) * Math.PI * 2 + 0.2,
    );
  }
  await expect.poll(found).toBe(true);

  await page.evaluate(() =>
    (window as unknown as Handle).cyberGarage.open({ kind: 'play', minigameId: 'l-ombra-giusta' }),
  );
  await page.getByRole('button', { name: 'Comincia', exact: true }).click();
  const state = page.locator('.sh-state');
  await expect(state).toContainText('lontana');
  await page.screenshot({ path: info.outputPath('ombra.png') });

  // Il primo livello ha un asse solo: sei gradi a freccia.
  const { start, target } = LEVELS[0]!;
  const presses = Math.round((target.yaw - start.yaw) / 6);
  for (let i = 0; i < presses; i++) await page.keyboard.press('ArrowRight');
  await expect(state).toHaveText('Ferma così');
  await expect(page.getByText('Ombra al suo posto', { exact: false })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.mg')).toHaveCount(0);
  expect(problems).toEqual([]);
});
