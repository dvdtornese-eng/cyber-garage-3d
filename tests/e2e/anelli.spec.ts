import { expect, test } from '@playwright/test';
import type { GameContext } from '../../src/contracts';
import { depth, ringsOf } from '../../src/minigames/anelli-in-volo/logic';
import { OPEN_ALL_CONTENT } from '../../src/content/unlock';

type Handle = { cyberGarage: GameContext };

// La gabbia vera pesa: senza scheda grafica si prova in una finestra piccola e in qualità bassa.
test.use({ viewport: { width: 640, height: 360 } });

/** Dove sta sullo schermo un punto della gabbia, vista da dietro la rete (la camera di scene.ts). */
function onScreen(
  box: { x: number; y: number; width: number; height: number },
  x: number,
  y: number,
  z: number,
  [scale, lift]: readonly number[],
) {
  const length = Math.hypot(5.5, -0.45);
  const [fx, fy] = [5.5 / length, -0.45 / length];
  const [dx, dy] = [x + 1.9, y - 2.05];
  const ahead = dx * fx + dy * fy;
  const half = Math.tan((21 * Math.PI) / 180) * ahead;
  // Il gioco può rimpicciolire e far scorrere la scena per non finire sotto le scritte.
  return [
    box.x + (box.width / 2) * (1 + (scale! * z) / (half * (box.width / box.height))),
    box.y + (box.height / 2) * (1 - (scale! * (dy * fx - dx * fy)) / half + 2 * lift!),
  ] as const;
}

test('anelli in volo: si apre dopo il drone montato, e indicando gli anelli col mouse si vince', async ({
  page,
}, info) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  const open = () =>
    page.evaluate(() =>
      (window as unknown as Handle).cyberGarage.open({ kind: 'play', minigameId: 'anelli-in-volo' }),
    );

  // Prima del drone montato il gioco è chiuso. Vale solo con lo sblocco spento (OPEN_ALL_CONTENT in
  // src/content/unlock.ts): con lo sblocco acceso il gioco è aperto e questa parte non dice nulla.
  if (!OPEN_ALL_CONTENT) {
    await open();
    await expect(page.getByRole('button', { name: 'Comincia', exact: true })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.locator('.mg')).toHaveCount(0);
  }
  await page.evaluate(async () => {
    const game = (window as unknown as Handle).cyberGarage;
    game.save.update((draft) => {
      draft.settings.quality = 'low';
      draft.activities['drone-build'] = {
        activityVersion: 1,
        simulationVersion: 1,
        completed: true,
        completedModules: [],
      } as unknown as (typeof draft.activities)[string];
    });
    game.events.emit('settings:changed', {});
    await game.travel('garage');
  });
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  await expect
    .poll(() =>
      page.evaluate(
        () => 'l-anello-acceso' in (window as unknown as Handle).cyberGarage.save.state.discoveries,
      ),
    )
    .toBe(true);

  await open();
  await page.getByRole('checkbox', { name: 'Più lento' }).check();
  await page.getByRole('button', { name: 'Comincia', exact: true }).click();
  const state = page.locator('.rg-state');
  await expect(state).toContainText('Anello 1 di 5');

  // Il drone va da solo, piano: basta indicare l'anello.
  const box = (await page.locator('canvas').first().boundingBox())!;
  const rings = ringsOf(0);
  let from = depth(0);
  for (const [index, ring] of rings.entries()) {
    const shift = await page.locator('canvas').first().getAttribute('data-shift');
    await page.mouse.move(...onScreen(box, from, ring.y, ring.z, (shift ?? '1 0').split(' ').map(Number)));
    if (index === 1) await page.screenshot({ path: info.outputPath('anelli.png') });
    if (index < rings.length - 1) await expect(state).toContainText(`Anello ${index + 2} di 5`);
    else await expect(page.locator('.mg-result')).toBeVisible();
    from = ring.x;
  }
  await expect(page.locator('.mg-line-result')).toContainText('5 anelli di fila');
  await page.screenshot({ path: info.outputPath('vinto.png') });
  await page.keyboard.press('Escape');
  await expect(page.locator('.mg')).toHaveCount(0);
  expect(problems).toEqual([]);
});
