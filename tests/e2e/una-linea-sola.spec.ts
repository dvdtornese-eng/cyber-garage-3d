import { expect, test } from '@playwright/test';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext };

// La piazza vera pesa: senza scheda grafica si prova in una finestra piccola e in qualità bassa.
test.use({ viewport: { width: 640, height: 360 } });

test('una linea sola: si tocca il cerchio dov’è disegnato e il robot parte di lì', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  await page.evaluate(() => {
    const game = (window as unknown as Handle).cyberGarage;
    game.save.update((draft) => {
      draft.settings.quality = 'low';
      draft.discoveries['il-giro-del-robot'] = 1;
    });
    game.events.emit('settings:changed', {});
    document.querySelector('.debug')?.remove();
    return game.open({ kind: 'play', minigameId: 'una-linea-sola' });
  });
  await page.getByRole('button', { name: 'Comincia' }).click();
  const canvas = page.locator('canvas').first();
  await expect(canvas).toHaveAttribute('data-open', /,/);

  // Due mosse: la partenza e il primo tratto. Ogni volta si tocca il cerchio aperto più basso,
  // lontano dalla targhetta del livello.
  const count = page.locator('.ul-hud p');
  for (const done of [0, 1]) {
    const box = (await canvas.boundingBox())!;
    const before = (await canvas.getAttribute('data-open'))!;
    const [u, v] = before
      .split(' ')
      .map((pair) => pair.split(',').map(Number))
      .sort((a, b) => b[1]! - a[1]!)[0]!;
    await page.mouse.click(box.x + u! * box.width, box.y + v! * box.height);
    await expect(canvas).not.toHaveAttribute('data-open', before);
    await expect(count).toContainText(String(done));
  }
});
