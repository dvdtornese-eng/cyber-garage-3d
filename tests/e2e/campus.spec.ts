import { expect, test } from '@playwright/test';

interface Handle {
  cyberGarage: {
    renderer: { shadowMap: { enabled: boolean } };
    stats(): { area: string | null; calls: number; triangles: number; quality: string };
  };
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
