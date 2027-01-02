import { expect, test as base, type Page } from '@playwright/test';
import type { Object3D } from 'three';

const APP = '/apps/cyber-garage-3d/?debug';

const test = base.extend<{ problems: string[] }>({
  problems: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on('pageerror', (error) => problems.push(error.message));
      page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
      await use(problems);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});

interface Handle {
  cyberGarage: {
    mode: string;
    camera: { position: { x: number; y: number; z: number } };
    stats(): { area: string; geometries: number; textures: number };
    locate(target: { kind: 'player' }): [number, number, number] | null;
    travel(area: string, spawn?: string): Promise<void>;
  };
}

const player = (page: Page) =>
  page.evaluate(() => [...((window as unknown as Handle).cyberGarage.locate({ kind: 'player' }) ?? [])]);
const camera = (page: Page) =>
  page.evaluate(() => {
    const { x, y, z } = (window as unknown as Handle).cyberGarage.camera.position;
    return [x, y, z];
  });
const stats = (page: Page) => page.evaluate(() => (window as unknown as Handle).cyberGarage.stats());
const travel = (page: Page, area: string, spawn?: string) =>
  page.evaluate(([id, at]) => (window as unknown as Handle).cyberGarage.travel(id!, at), [area, spawn]);
/** L'area cambia un attimo prima che finisca il caricamento: fino ad allora il gioco non ascolta. */
const inArea = async (page: Page, area: string) => {
  await expect.poll(async () => (await stats(page)).area).toBe(area);
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
};

/** Disegna anche ciò che è fuori inquadratura: il conto delle risorse non dipende da dove si trovano i personaggi. */
const drawAll = (page: Page) =>
  page.evaluate(async () => {
    const { area } = (window as unknown as { cyberGarage: { area: { instance: { scene: Object3D } } } })
      .cyberGarage;
    area.instance.scene.traverse((node) => (node.frustumCulled = false));
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
  });

async function start(page: Page) {
  await page.goto(APP);
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await inArea(page, 'campus');
  // La scheda di accoglienza si chiude, così Esc e Invio vanno al gioco.
  await page.locator('.cg-welcome button').click();
}

/** Tiene premuti i tasti finché la condizione non è vera. */
async function hold(page: Page, keys: string[], until: (at: number[]) => boolean) {
  for (const key of keys) await page.keyboard.down(key);
  await expect
    .poll(async () => until(await player(page)), {
      intervals: [50],
      timeout: process.env.CI ? 180_000 : 30_000,
    })
    .toBe(true);
  for (const key of keys) await page.keyboard.up(key);
}

/** Aspetta che il giocatore sia fermo. */
async function settled(page: Page) {
  let last = '';
  await expect
    .poll(
      async () => {
        // Se un fotogramma dura più dell'intervallo, due letture uguali capitano anche a metà cammino.
        await page.evaluate(async () => {
          for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
        });
        const now = (await player(page)).map((v) => v.toFixed(3)).join();
        const same = now === last;
        last = now;
        return same;
      },
      { intervals: [200] },
    )
    .toBe(true);
}

/** Aspetta che la camera abbia finito di girare. */
async function steady(page: Page) {
  let last = '';
  await expect
    .poll(
      async () => {
        // Su macchine lente due letture vicine possono cadere nello stesso fotogramma: se ne lasciano passare.
        await page.evaluate(async () => {
          for (let i = 0; i < 10; i++) await new Promise(requestAnimationFrame);
        });
        const now = (await camera(page)).map((v) => v.toFixed(2)).join();
        const same = now === last;
        last = now;
        return same;
      },
      { intervals: [400], timeout: process.env.CI ? 180_000 : 30_000 },
    )
    .toBe(true);
}

test('si salta con Spazio e ci si accovaccia con C', async ({ page }) => {
  await start(page);
  await steady(page);
  const standing = (await camera(page))[1]!;
  await page.keyboard.press('Space');
  await expect
    .poll(async () => (await player(page))[1], { intervals: [50], timeout: 180_000 })
    .toBeGreaterThan(0.2);
  await expect.poll(async () => (await player(page))[1], { timeout: 180_000 }).toBe(0);
  await page.keyboard.press('KeyC');
  await expect.poll(async () => (await camera(page))[1], { timeout: 180_000 }).toBeLessThan(standing - 0.3);
  await page.keyboard.press('KeyC');
  await expect
    .poll(async () => (await camera(page))[1], { timeout: 180_000 })
    .toBeGreaterThan(standing - 0.1);
});

test('W sposta giocatore e camera; il menu aperto ferma tutto', async ({ page }) => {
  await start(page);
  const from = await player(page);
  const view = await camera(page);
  await hold(page, ['KeyW'], ([, , z]) => z! < from[2]! - 2);
  expect((await camera(page))[2]).toBeLessThan(view[2]! - 1);
  await settled(page);

  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeVisible();
  const still = await player(page);
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(400);
  await page.keyboard.up('KeyW');
  expect(await player(page)).toEqual(still);

  // Anche con la mappa grande aperta si resta fermi.
  await page.keyboard.press('Escape');
  // La finestra sparisce un attimo prima che il gioco riparta.
  await expect.poll(() => page.evaluate(() => (window as unknown as Handle).cyberGarage.mode)).toBe('world');
  await page.keyboard.press('KeyM');
  await expect(page.locator('.cg-bigmap')).toBeVisible();
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(400);
  await page.keyboard.up('KeyW');
  expect(await player(page)).toEqual(still);
});

test('dalla piazza si entra nel garage con E, i muri tengono e la posizione resta', async ({ page }) => {
  // Contano le posizioni, non i pixel: senza scheda grafica in piccolo si cammina molto più svelti.
  await page.setViewportSize({ width: 640, height: 360 });
  await start(page);
  // Si parte vicino alla porta: ci si allontana e si torna, senza attraversare tutta la piazza.
  await travel(page, 'campus', 'from-garage');
  await hold(page, ['ShiftLeft', 'KeyW'], ([, , z]) => z! > -10);
  await hold(page, ['ShiftLeft', 'KeyS'], ([, , z]) => z! < -14.5);
  await page.keyboard.press('KeyE');
  await inArea(page, 'garage');

  // All'indietro fino alla parete (z = 8).
  await page.keyboard.down('KeyS');
  await expect.poll(async () => (await player(page))[2]).toBeCloseTo(7.65, 2);
  await page.waitForTimeout(300);
  await page.keyboard.up('KeyS');
  expect((await player(page))[2]).toBeCloseTo(7.65, 2);
  const [, y, z] = await camera(page);
  expect(z).toBeLessThanOrEqual(8.06);
  expect(y).toBeLessThanOrEqual(4.41);
  // Poi di lato attraverso il varco dell'area pausa, fino al mobile dei giochi contro la sua parete est.
  // La camera è tornata alle spalle di chi indietreggiava: «indietro» ora riporta verso il centro.
  await steady(page);
  await hold(page, ['KeyS'], (at) => at[2]! < 3);
  await steady(page);
  // Di corsa: è il tratto più lungo, e l'ostacolo deve tenere anche a chi corre.
  await page.keyboard.down('ShiftLeft');
  await page.keyboard.down('ArrowRight');
  await expect
    .poll(async () => (await player(page))[0], { timeout: process.env.CI ? 180_000 : 30_000 })
    .toBeCloseTo(19.325, 2);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.up('ShiftLeft');
  await settled(page);

  const saved = await player(page);
  // La posizione si salva quando il passo si è spento del tutto: su macchine lente servono più fotogrammi.
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            (window as unknown as { cyberGarage: { save: { state: { location: { position: number[] } } } } })
              .cyberGarage.save.state.location.position[0],
        ),
      { timeout: process.env.CI ? 180_000 : 30_000 },
    )
    .toBeCloseTo(saved[0]!, 1);
  await page.evaluate(async () => {
    type Save = { update(change: () => void): void; flush(): Promise<void> };
    const { save } = (window as unknown as { cyberGarage: { save: Save } }).cyberGarage;
    // Una scrittura nuova, da aspettare: quella automatica su una macchina lenta può non essere partita.
    save.update(() => {});
    await save.flush();
  });
  await page.reload();
  await page.getByRole('button', { name: 'Continua' }).click();
  await inArea(page, 'garage');
  await expect.poll(async () => (await player(page))[0]).toBeCloseTo(saved[0]!, 1);
  expect((await player(page))[2]).toBeCloseTo(saved[2]!, 1);
});

test('un tasto tenuto premuto durante il caricamento fa ripartire il cammino', async ({ page }) => {
  await start(page);
  await page.keyboard.down('KeyS');
  await travel(page, 'garage');
  await expect
    .poll(async () => (await player(page))[2], { timeout: process.env.CI ? 180_000 : 30_000 })
    .toBeCloseTo(7.65, 2);
  await page.keyboard.up('KeyS');
});

test('entrare e uscire non lascia memoria grafica occupata', async ({ page }) => {
  await start(page);
  const tour = async () => {
    await travel(page, 'garage');
    // Vicino a una porta: anello ed evidenziazione esistono davvero.
    await page.waitForTimeout(200);
    await travel(page, 'campus', 'from-garage');
    await page.waitForTimeout(200);
    await drawAll(page);
    const { geometries, textures } = await stats(page);
    return { geometries, textures };
  };
  await tour();
  const first = await tour();
  expect(await tour()).toEqual(first);
});

test('dall’alto si clicca una stanza e il personaggio ci arriva passando dalla porta', async ({ page }) => {
  test.setTimeout(process.env.CI ? 600_000 : 90_000);
  await start(page);
  await travel(page, 'garage');
  await page.keyboard.press('m');
  await expect(page.locator('.cg-overview')).toBeVisible();
  await expect.poll(async () => (await camera(page))[1]).toBeGreaterThan(14);
  await settled(page);
  const name = page.locator('.cg-room-name', { hasText: 'Studio idee e codice' });
  const box = (await name.boundingBox())!;
  // Sotto il nome c'è il muro di fondo: poco più giù, il pavimento dello studio.
  await page.mouse.click(box.x + box.width / 2, box.y + 95);
  await expect
    .poll(async () => (await player(page))[0], { timeout: process.env.CI ? 180_000 : 60_000 })
    .toBeLessThan(-10.4);
  await expect(page.locator('.cg-badge')).toContainText('Studio idee e codice');
  // Un tasto di movimento riporta dietro le spalle.
  await page.keyboard.down('w');
  await expect(page.locator('.cg-overview')).toBeHidden();
  await page.keyboard.up('w');
  await expect.poll(async () => (await camera(page))[1]).toBeLessThan(5);
});

test('parlando con uno studente ci si siede accanto e al primo passo ci si rialza', async ({ page }) => {
  await start(page);
  await travel(page, 'garage', 'default');
  const [x, , z] = await player(page);
  await page.evaluate(() =>
    (window as unknown as { cyberGarage: { open(target: object): void } }).cyberGarage.open({
      kind: 'talk',
      npcId: 'teo',
    }),
  );
  await expect.poll(async () => (await player(page))[2]).toBeGreaterThan(4);
  await expect.poll(async () => (await player(page))[0]).toBeGreaterThan(16);
  await page.getByRole('button', { name: 'Chiudi' }).click();
  await page.keyboard.down('KeyD');
  await expect.poll(async () => (await player(page))[0]).toBeLessThan(x! + 3);
  await page.keyboard.up('KeyD');
  expect(Math.abs((await player(page))[2]! - z!)).toBeLessThan(3);
});
