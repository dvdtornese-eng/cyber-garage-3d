import { defineConfig } from '@playwright/test';

const port = process.env.PORT ?? '4180';
/** Macchine di prova senza scheda grafica. */
const software = !!process.env.CI || !!process.env.CHROMIUM_PATH;

export default defineConfig({
  testDir: 'tests/e2e',
  // Senza scheda grafica ogni disegno passa dal processore: un fotogramma con gli shader da
  // compilare dura secondi, contro i 20 ms di un computer normale.
  timeout: software ? 600_000 : 30_000,
  expect: { timeout: software ? 180_000 : 5_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    viewport: { width: 1280, height: 720 },
    ...(software ? { deviceScaleFactor: 0.5 } : {}),
    // CHROMIUM_PATH: per gli ambienti che hanno già un Chromium al posto di Google Chrome.
    ...(process.env.CHROMIUM_PATH ? {} : { channel: 'chrome' }),
    launchOptions: {
      ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
      args: ['--enable-unsafe-swiftshader'],
    },
  },
  webServer: {
    command: 'node scripts/serve.mjs',
    url: `http://127.0.0.1:${port}/`,
    reuseExistingServer: !process.env.CI,
  },
});
