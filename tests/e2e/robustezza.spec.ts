import { expect, test, type Page } from '@playwright/test';
import type { Object3D } from 'three';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext & { mode: string; travel(area: string): Promise<void> } };
const mode = (page: Page) => page.evaluate(() => (window as unknown as Handle).cyberGarage.mode);

const start = async (page: Page) => {
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.locator('.cg-minimap')).toBeVisible({ timeout: 90_000 });
  await page.locator('.cg-welcome button').click();
};

test('al primo avvio Esc non fa sparire il menu, nemmeno premuto più volte', async ({ page }) => {
  await page.goto('/apps/cyber-garage-3d/?debug');
  const play = page.getByRole('button', { name: 'Nuova partita' });
  await expect(play).toBeVisible();
  for (let i = 0; i < 4; i++) await page.keyboard.press('Escape');
  await expect(play).toBeVisible();
  // Le finestre aperte sopra il menu, invece, si chiudono.
  await page.getByRole('button', { name: 'Crediti' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(1);
});

test('Esc durante un viaggio non lascia il gioco acceso dietro il menu', async ({ page }) => {
  await start(page);
  await page.evaluate(() => {
    const trip = (window as unknown as Handle).cyberGarage.travel('garage');
    // Mentre si prepara l'area nuova.
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    return trip;
  });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await mode(page)).toBe('world');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Torna al gioco' })).toBeVisible();
  expect(await mode(page)).toBe('menu');
});

test('ricaricando subito non si perde l’ultimo passo, e chi ha salvato per aria riparte da terra', async ({
  page,
}) => {
  await start(page);
  await page.evaluate(() => {
    const { save } = (window as unknown as Handle).cyberGarage;
    save.update((draft) => {
      draft.world.flags['prova-ricarica'] = true;
      draft.location = { areaId: 'campus', position: [0, 400, 10], heading: 0 };
    });
    location.reload();
  });
  await page.getByRole('button', { name: 'Continua' }).click();
  await expect(page.locator('.cg-minimap')).toBeVisible({ timeout: 90_000 });
  const state = await page.evaluate(() => {
    const game = (window as unknown as { cyberGarage: Handle['cyberGarage'] & { camera: Object3D } })
      .cyberGarage;
    return { flag: game.save.state.world.flags['prova-ricarica'], height: game.camera.position.y };
  });
  expect(state.flag).toBe(true);
  // La camera sta alle spalle: se il personaggio fosse rimasto a 400 metri, sarebbe lassù anche lei.
  expect(state.height).toBeLessThan(10);
});
