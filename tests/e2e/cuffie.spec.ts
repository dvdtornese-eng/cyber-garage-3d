import { expect, test } from '@playwright/test';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext; tunes: { seconds: number; stopped: boolean }[] };

test.use({ viewport: { width: 640, height: 360 } });

test('le cuffie dello Studio: indossandole parte il loro brano in stereo', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  // Si annota ogni suono lungo in stereo che parte davvero.
  await page.addInitScript(() => {
    const tunes: Handle['tunes'] = [];
    (window as unknown as Handle).tunes = tunes;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      const { buffer } = this;
      if (buffer && buffer.numberOfChannels === 2 && buffer.sampleRate === 24000) {
        const tune = { seconds: buffer.duration, stopped: false };
        tunes.push(tune);
        this.addEventListener('ended', () => (tune.stopped = true));
      }
      return start.apply(this, args);
    };
  });
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  await page.evaluate(() =>
    (window as unknown as Handle).cyberGarage.open({
      kind: 'discover',
      discoveryId: 'le-cuffie-dello-studio',
    }),
  );
  const tunes = () => page.evaluate(() => (window as unknown as Handle).tunes);
  await expect.poll(async () => (await tunes()).length).toBe(1);
  const [tune] = await tunes();
  expect(tune!.seconds).toBeGreaterThan(18);
  expect(tune!.stopped).toBe(false);
  expect(problems).toEqual([]);
});
