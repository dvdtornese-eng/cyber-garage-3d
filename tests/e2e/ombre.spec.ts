import { expect, test, type Page } from '@playwright/test';
import type { DirectionalLight, Mesh, Scene } from 'three';
import type { GameContext, QualityProfile } from '../../src/contracts';

type Handle = {
  cyberGarage: GameContext & { travel(area: string): Promise<void>; area: { instance: { scene: Scene } } };
};

const choose = (page: Page, level: QualityProfile['level']) =>
  page.evaluate((quality) => {
    const { save, events } = (window as unknown as Handle).cyberGarage;
    save.update((draft) => {
      draft.settings.quality = quality;
    });
    events.emit('settings:changed', {});
  }, level);

/** Lato della mappa delle ombre davvero disegnata; 0 se non c'è o se nessuno ci proietta la sua. */
const shadowMap = (page: Page) =>
  page.evaluate(() => {
    let size = 0;
    let casters = 0;
    (window as unknown as Handle).cyberGarage.area.instance.scene.traverse((node) => {
      const light = node as DirectionalLight;
      if (light.isDirectionalLight && light.castShadow) size = light.shadow.map?.width ?? 0;
      if ((node as Mesh).isMesh && node.castShadow) casters++;
    });
    return casters && size;
  });

test('nel Garage le ombre seguono la qualità senza uscire e rientrare', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.goto('/apps/cyber-garage-3d/?debug');
  const play = page.getByRole('button', { name: 'Nuova partita' });
  await expect(play).toBeVisible();
  await choose(page, 'low');
  await play.click();
  await expect(page.locator('.cg-minimap')).toBeVisible({ timeout: 90_000 });
  await page.evaluate(() => (window as unknown as Handle).cyberGarage.travel('garage'));
  expect(await shadowMap(page)).toBe(0);
  for (const [level, size] of [
    ['medium', 1024],
    ['high', 2048],
    ['low', 0],
    ['medium', 1024],
  ] as const) {
    await choose(page, level);
    await expect.poll(() => shadowMap(page)).toBe(size);
  }
  expect(problems).toEqual([]);
});
