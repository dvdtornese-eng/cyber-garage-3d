import { expect, test } from '@playwright/test';
import type { DirectionalLight, Scene } from 'three';
import type { GameContext } from '../../src/contracts';

interface Handle {
  cyberGarage: {
    renderer: { shadowMap: { enabled: boolean } };
    stats(): { area: string | null; calls: number; triangles: number; quality: string };
  };
}

interface Inside {
  area: { instance: { scene: Scene } } | null;
}

test('il campus si apre senza errori e sta nei tetti di disegno', async ({ page }, info) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  const stats = () => page.evaluate(() => (window as unknown as Handle).cyberGarage.stats());
  await expect.poll(async () => (await stats()).calls).toBeGreaterThan(0);
  await page.screenshot({ path: info.outputPath('campus.png') });
  // I numeri di renderer.info comprendono anche il passaggio delle ombre.
  const { area, calls, triangles } = await stats();
  console.log(`campus: ${calls} chiamate, ${triangles} triangoli`);
  expect(area).toBe('campus');
  expect(calls).toBeLessThanOrEqual(150);
  expect(triangles).toBeLessThanOrEqual(300_000);
  expect(problems).toEqual([]);
});

test('cambiando qualità dal menu il sole segue: nessuna ombra in Bassa, ombre in Alta e Media', async ({
  page,
}) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.goto('/apps/cyber-garage-3d/?debug');
  const choose = (level: 'low' | 'medium' | 'high') =>
    page.evaluate((quality) => {
      const { save, events } = (window as unknown as { cyberGarage: GameContext }).cyberGarage;
      save.update((draft) => {
        draft.settings.quality = quality;
      });
      events.emit('settings:changed', {});
    }, level);
  // Lato della mappa delle ombre disegnata dal sole; 0 se il sole non fa ombra.
  const shadow = () =>
    page.evaluate(() => {
      const { area } = (window as unknown as { cyberGarage: Inside }).cyberGarage;
      let side = -1;
      area?.instance.scene.traverse((node) => {
        const light = node as DirectionalLight;
        if (light.isDirectionalLight) side = light.castShadow ? (light.shadow.map?.width ?? -1) : 0;
      });
      return side;
    });
  await page.waitForFunction(() => 'cyberGarage' in window);
  await choose('low');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  await expect.poll(shadow).toBe(0);
  for (const [level, side] of [
    ['high', 2048],
    ['medium', 1024],
    ['low', 0],
  ] as const) {
    await choose(level);
    await expect.poll(shadow, { timeout: 180_000 }).toBe(side);
  }
  expect(problems).toEqual([]);
});
