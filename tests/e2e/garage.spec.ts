import { expect, test } from '@playwright/test';

interface Handle {
  cyberGarage: {
    travel(area: string): Promise<void>;
    stats(): { area: string | null; calls: number; triangles: number };
  };
}

test('il garage si apre senza errori e sta nel tetto di disegno', async ({ page }, info) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));

  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  await page.evaluate(() => (window as unknown as Handle).cyberGarage.travel('garage'));

  const stats = () => page.evaluate(() => (window as unknown as Handle).cyberGarage.stats());
  await expect.poll(async () => (await stats()).area).toBe('garage');
  await page.waitForTimeout(500);
  await page.screenshot({ path: info.outputPath('garage.png') });
  const { calls, triangles } = await stats();
  info.annotations.push({ type: 'peso', description: `${calls} chiamate, ${triangles} triangoli` });
  expect(calls).toBeGreaterThan(0);
  // Il tetto di una vista con più stanze aperte, a qualità media.
  expect(calls).toBeLessThanOrEqual(200);
  expect(triangles).toBeLessThanOrEqual(300_000);
  expect(problems).toEqual([]);
});
