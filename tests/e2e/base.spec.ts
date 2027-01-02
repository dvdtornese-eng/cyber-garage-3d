import { statSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { expect, test as base, type FrameLocator, type Page } from '@playwright/test';
import type { Object3D } from 'three';
import type { GameContext } from '../../src/contracts';

const APP = '/apps/cyber-garage-3d/';
const PORTABLE = pathToFileURL('dist-portable/index.html').href;

/** Ogni prova fallisce se la pagina dà errori o chiede qualcosa fuori dalla propria cartella. */
const test = base.extend<{ problems: string[] }>({
  problems: [
    async ({ page, baseURL }, use) => {
      const problems: string[] = [];
      page.on('pageerror', (error) => problems.push(error.message));
      page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
      page.on(
        'response',
        (response) => response.status() >= 400 && problems.push(`${response.status()} ${response.url()}`),
      );
      page.on('request', (request) => {
        const url = request.url();
        if (!/^(data|blob|file):/.test(url) && !url.startsWith(baseURL!))
          problems.push(`richiesta esterna ${url}`);
      });
      await use(problems);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});

interface Stats {
  area: string | null;
  calls: number;
  geometries: number;
  textures: number;
  models: number;
}
interface Handle {
  cyberGarage: { mode: string; stats(): Stats; travel(area: string): Promise<void> };
}
const stats = (page: Page) => page.evaluate(() => (window as unknown as Handle).cyberGarage.stats());
const travel = (page: Page, area: string) =>
  page.evaluate((id) => (window as unknown as Handle).cyberGarage.travel(id), area);

/** Disegna anche ciò che è fuori inquadratura: il conto delle risorse non dipende da dove si trovano i personaggi. */
const drawAll = (page: Page) =>
  page.evaluate(async () => {
    const { area } = (window as unknown as { cyberGarage: { area: { instance: { scene: Object3D } } } })
      .cyberGarage;
    area.instance.scene.traverse((node) => (node.frustumCulled = false));
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
  });

const start = async (page: Page | FrameLocator) => {
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // Il pulsante della mappa compare solo ad area pronta: senza scheda grafica ci vuole di più.
  const software = !!process.env.CI || !!process.env.CHROMIUM_PATH;
  await expect(page.locator('.cg-minimap')).toBeVisible({ timeout: software ? 90_000 : 20_000 });
  // La scheda di accoglienza si chiude, così Esc e Invio vanno al gioco.
  await page.locator('.cg-welcome button').click();
};

for (const [name, url] of [
  ['cartella del sito', APP],
  ['file unico aperto con doppio clic', PORTABLE],
] as const) {
  test.describe(name, () => {
    test('parte, disegna il campus e riprende dopo la chiusura', async ({ page }, info) => {
      await page.goto(`${url}?debug`);
      await start(page);
      await expect.poll(async () => (await stats(page)).calls).toBeGreaterThan(0);
      expect((await stats(page)).area).toBe('campus');
      await page.screenshot({ path: info.outputPath('campus.png') });

      await travel(page, 'garage');
      await page.screenshot({ path: info.outputPath('garage.png') });
      await page.waitForTimeout(700);
      await page.reload();
      await page.getByRole('button', { name: 'Continua' }).click();
      await expect.poll(async () => (await stats(page)).area).toBe('garage');
    });

    test('cambiare area molte volte non lascia memoria grafica occupata', async ({ page }) => {
      // Si contano le risorse, non i pixel: in piccolo, senza scheda grafica, ci vuole molto meno.
      await page.setViewportSize({ width: 640, height: 400 });
      await page.goto(`${url}?debug`);
      await start(page);
      const tour = async () => {
        await travel(page, 'garage');
        await drawAll(page);
        await travel(page, 'campus');
        await drawAll(page);
        const { geometries, textures, models } = await stats(page);
        return { geometries, textures, models };
      };
      await tour();
      const first = await tour();
      // Il conto è esatto: una perdita si vede già al giro dopo.
      expect(await tour()).toEqual(first);
    });

    test('senza salvataggio lo dice e si gioca lo stesso', async ({ page }) => {
      await page.addInitScript(() =>
        Object.defineProperty(window, 'indexedDB', {
          get() {
            throw new DOMException('bloccato', 'SecurityError');
          },
        }),
      );
      await page.goto(`${url}?debug`);
      await expect(page.getByRole('alert')).toContainText('non permette di salvare');
      await start(page);
      expect((await stats(page)).area).toBe('campus');
    });
  });
}

test('la qualità alta disegna piazza e Garage senza errori', async ({ page }) => {
  await page.goto(`${APP}?debug`);
  await start(page);
  await page.evaluate(() => {
    const { save, events } = (window as unknown as { cyberGarage: GameContext }).cyberGarage;
    save.update((draft) => {
      draft.settings.quality = 'high';
    });
    events.emit('settings:changed', {});
  });
  for (const area of ['garage', 'campus']) {
    await travel(page, area);
    await drawAll(page);
    expect((await stats(page)).calls).toBeGreaterThan(20);
  }
});

test('funziona nel riquadro del sito e salva', async ({ page, problems }) => {
  await page.goto('/');
  const frame = page.frameLocator('iframe');
  // Nel riquadro il browser non lascia prendere il fuoco da soli: con il tasto Tab, o al primo clic, si entra.
  await page.keyboard.press('Tab');
  await expect(frame.getByRole('button', { name: 'Nuova partita' })).toBeFocused();
  await start(frame);
  const here = () =>
    page
      .frames()
      .at(-1)!
      .evaluate(() => document.hasFocus() && document.activeElement?.id === 'scene');
  await expect.poll(here).toBe(true);
  // Il primo salvataggio arriva dopo il primo disegno: senza scheda grafica ci vogliono secondi.
  await page.waitForTimeout(process.env.CI ? 8000 : 700);
  await page.reload();
  await expect(frame.getByRole('button', { name: 'Continua' })).toBeVisible();
  const refused = /focus-without-user-activation/;
  problems.splice(0, problems.length, ...problems.filter((text) => !refused.test(text)));
});

test('il file unico resta sotto i 25 MB', () => {
  expect(statSync('dist-portable/index.html').size).toBeLessThan(25_000_000);
});

test('senza WebGL lo spiega', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto(APP);
  await expect(page.getByRole('alert')).toContainText('grafica 3D');
});

test('menu e impostazioni si usano da tastiera e restano salvati', async ({ page }) => {
  await page.goto(APP);
  await start(page);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Torna al gioco' })).toBeVisible();
  await page.getByRole('button', { name: 'Impostazioni' }).press('Enter');
  await page.getByLabel('Contrasto alto').press('Space');
  await expect(page.locator('html')).toHaveAttribute('data-contrast', 'high');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.waitForTimeout(700);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-contrast', 'high');
});

test('l’accoglienza compare alla prima partita, si chiude con Invio e non torna', async ({ page }) => {
  await page.goto(APP);
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  const card = page.locator('.cg-welcome');
  await expect(card).toBeVisible({ timeout: 90_000 });
  await page.keyboard.press('Enter');
  await expect(card).toHaveCount(0);
  await page.waitForTimeout(700);
  await page.reload();
  await page.getByRole('button', { name: 'Continua' }).click();
  await expect(page.locator('.cg-minimap')).toBeVisible({ timeout: 90_000 });
  await expect(card).toHaveCount(0);
});

test('i crediti si leggono e la licenza di three.js è nella pagina', async ({ page }) => {
  const response = await page.goto(APP);
  expect(await response!.text()).toContain('Permission is hereby granted');
  await page.getByRole('button', { name: 'Crediti' }).click();
  await expect(page.getByText('three.js')).toBeVisible();
});
