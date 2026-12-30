import { expect, test } from '@playwright/test';

interface Handle {
  cyberGarage: {
    travel(area: string): Promise<void>;
    save: { update(change: (draft: { activities: object }) => void): void };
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

  // Dall'alto si vede tutta la pianta: è la vista più carica. Le versioni rade arrivano poco dopo l'entrata.
  await page.evaluate(() => {
    const { save } = (window as unknown as Handle).cyberGarage;
    const activities = Object.fromEntries(
      ['led-circuit', 'robot-arm', 'network-safety'].map((id) => [
        id,
        {
          activityVersion: 1,
          simulationVersion: 1,
          completed: true,
          completedModules: [],
          completionMode: {},
          current: null,
          checkpoint: null,
        },
      ]),
    );
    save.update((draft) => Object.assign(draft.activities, activities));
  });
  await page.keyboard.press('m');
  await expect(page.locator('.cg-overview')).toBeVisible();
  await expect.poll(async () => (await stats()).calls).toBeGreaterThan(calls);
  await expect.poll(async () => (await stats()).triangles, { timeout: 60_000 }).toBeLessThanOrEqual(285_000);
  expect((await stats()).calls).toBeLessThanOrEqual(200);
  await page.screenshot({ path: info.outputPath('garage-dall-alto.png') });
  expect(problems).toEqual([]);
});
