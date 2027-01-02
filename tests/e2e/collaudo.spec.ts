// Difetti trovati al collaudo: contrasto alto, finestre piccole con testi grandi, Esc sopra la mappa.
import { expect, test, type Page } from '@playwright/test';

interface Handle {
  cyberGarage: {
    mode: string;
    open(target: object): Promise<void>;
    travel(areaId: string): Promise<void>;
    applySettings(): void;
    save: { state: { settings: { highContrast: boolean; uiScale: number } } };
  };
}

async function start(page: Page, settings: { highContrast?: boolean; uiScale?: number } = {}) {
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  await page.evaluate((change) => {
    const game = (window as unknown as Handle).cyberGarage;
    Object.assign(game.save.state.settings, change);
    game.applySettings();
  }, settings);
}

const open = async (page: Page, activityId: string, assisted: number) => {
  await page.evaluate(
    (id) => (window as unknown as Handle).cyberGarage.open({ kind: 'activity', activityId: id }),
    activityId,
  );
  await expect(page.locator('.cg-activity')).toBeVisible();
  for (let i = 0; i < assisted; i++) await page.locator('[data-key="mode-assisted"]').click();
};
const close = async (page: Page) => {
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  // La finestra sparisce un attimo prima che il gioco riparta: prima di allora non apre altro.
  await expect.poll(() => page.evaluate(() => (window as unknown as Handle).cyberGarage.mode)).toBe('world');
};

/** Coppie che si coprono oltre pochi pixel. Di ciò che sta sotto conta la scritta, non il bordo. */
const covered = (page: Page, above: string, below: string) =>
  page.evaluate(
    ([a, b]) => {
      const first = [...document.querySelectorAll(a!)];
      const second = [...document.querySelectorAll(b!)];
      let pairs = 0;
      for (const x of first)
        for (const y of second) {
          if (x === y) continue;
          const text = document.createRange();
          text.selectNodeContents(y);
          const [p, q] = [x.getBoundingClientRect(), text.getBoundingClientRect()];
          const wide = Math.min(p.right, q.right) - Math.max(p.left, q.left);
          const tall = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
          if (wide > 4 && tall > 4) pairs++;
        }
      return pairs;
    },
    [above, below],
  );

test('contrasto alto: fili, segni della mappa e collegamento truffa si vedono', async ({ page }) => {
  test.slow();
  await start(page, { highContrast: true });
  const style = (selector: string, property: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((node, name) => getComputedStyle(node).getPropertyValue(name), property);

  await page.keyboard.press('m');
  expect(await style('.cg-bigmap .cg-map-unknown', 'fill')).not.toBe('rgb(0, 0, 0)');
  expect(await style('.cg-bigmap .cg-map-npc', 'fill')).not.toBe('rgb(0, 0, 0)');
  await page.keyboard.press('m');

  await open(page, 'second-brain', 3);
  expect(await style('path.studio-yarn', 'stroke')).not.toBe('rgb(0, 0, 0)');
  await close(page);

  await open(page, 'network-safety', 7);
  expect(await style('.net-mail-link.net-flagged small', 'color')).toBe('rgb(0, 0, 0)');
});

test('finestra piccola e testi grandi: niente si copre e si può chiudere', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 1024, height: 600 });
  await start(page, { uiScale: 1.5 });

  await page.keyboard.press('m');
  // Il clic riesce solo se niente copre il comando; sulle macchine lente serve tempo.
  await page.locator('.cg-bigmap header button').click({ timeout: 180_000 });
  await expect(page.locator('.cg-bigmap')).toBeHidden();

  await open(page, 'concept-map', 5);
  await expect.poll(() => covered(page, '.studio-tag', '.studio-board .studio-note')).toBe(0);
  await expect.poll(() => covered(page, '.studio-tag', '.studio-tag')).toBe(0);
  await close(page);

  await open(page, 'vibe-coding', 0);
  await expect.poll(() => covered(page, '.vibe-seat', '.vibe .studio-tray .studio-note')).toBe(0);
  await close(page);

  await open(page, 'network-safety', 0);
  await expect.poll(() => covered(page, '.net-tag', '.net-tag')).toBe(0);
});

test('Esc chiude il menu aperto sopra la vista dall’alto', async ({ page }) => {
  await start(page);
  await page.evaluate(() => (window as unknown as Handle).cyberGarage.travel('garage'));
  await page.keyboard.press('m');
  await expect(page.locator('.cg-overview')).toBeVisible();
  await page.getByRole('button', { name: 'Menu' }).click();
  await close(page);
  await expect(page.locator('.cg-overview')).toBeVisible();
});
