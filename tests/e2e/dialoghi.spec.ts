import { expect, test, type Page } from '@playwright/test';
import type { Camera, Object3D, Scene } from 'three';

/* Per ogni persona, nelle due aree: parlando, la sua testa resta intera nella parte libera dello schermo. */

interface Handle {
  cyberGarage: {
    travel(area: string): Promise<void>;
    open(target: { kind: 'talk'; npcId: string }): Promise<void>;
    save: { update(change: (draft: { settings: object }) => void): void };
    applySettings(): void;
    camera: Camera;
    content: { areas: Map<string, { npcIds: string[] }> };
    events: { emit(type: 'player:place', event: { position: number[]; heading: number }): void };
    renderer: { render(scene: Scene, camera: Camera): void };
  };
  view: { scene: Scene };
}

const SIZES = [
  { width: 1000, height: 562 },
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
];
/** Cartella per le foto, quando servono da guardare. */
const PHOTOS = process.env.DIALOGHI_FOTO;

/** Che cosa della testa di `id` finisce fuori dalla parte libera: vuoto se è tutta dentro. */
const outside = (page: Page, id: string) =>
  page.evaluate((id) => {
    const { cyberGarage, view } = window as unknown as Handle;
    const person = view.scene.getObjectByName(`npc-${id}`)!;
    const bone: Object3D = person.getObjectByName('head') ?? person;
    const head = bone.getWorldPosition(person.position.clone());
    const panel = document.querySelector('.cg-dialogue')?.getBoundingClientRect();
    if (!panel) return ['il riquadro non c’è'];
    const top = document.querySelector('dialog header')?.getBoundingClientRect().bottom ?? 0;
    // I robot hanno la testa più grande: arriva fin sotto il segno dei favori.
    const mark = person.getObjectByName('favour-mark')!;
    const robot = id === 'byte' || id === 'pixel';
    const crown = robot ? person.position.y + mark.position.y - 0.17 - head.y : 0.28;
    const out: string[] = [];
    for (const dx of [-0.1, 0.1])
      for (const dz of [-0.1, 0.1])
        for (const dy of [-0.02, crown]) {
          const point = head.clone();
          point.x += dx;
          point.y += dy;
          point.z += dz;
          point.project(cyberGarage.camera);
          const x = ((point.x + 1) / 2) * innerWidth;
          const y = ((1 - point.y) / 2) * innerHeight;
          if (x < 0 || x > panel.left || y < top || y > innerHeight || point.z > 1)
            out.push(`${Math.round(x)},${Math.round(y)} (riquadro da ${Math.round(panel.left)})`);
        }
    return out;
  }, id);

for (const area of ['campus', 'garage']) {
  test(`${area}: chi parla resta in vista, a tre grandezze di schermo`, async ({ page }) => {
    // Cinque secondi a persona.
    test.slow();
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(error.message));
    // Uno shader che non compila si vede solo in console.
    page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
    await page.goto('/apps/cyber-garage-3d/?debug');
    await page.getByRole('button', { name: 'Nuova partita' }).click();
    await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
    await page.evaluate(async (area) => {
      const handle = window as unknown as Handle;
      const game = handle.cyberGarage;
      game.save.update((draft) => Object.assign(draft.settings, { reducedMotion: true, quality: 'medium' }));
      game.applySettings();
      const render = game.renderer.render.bind(game.renderer);
      game.renderer.render = (scene, camera) => {
        if (camera === game.camera) handle.view = { scene };
        render(scene, camera);
      };
      await game.travel(area);
    }, area);
    const ids = await page.evaluate(
      (area) => (window as unknown as Handle).cyberGarage.content.areas.get(area)!.npcIds,
      area,
    );

    for (const id of ids) {
      await test.step(id, async () => {
        await page.setViewportSize(SIZES[1]!);
        await page.waitForFunction(
          (id) => !!(window as unknown as Handle).view?.scene.getObjectByName(`npc-${id}`),
          id,
        );
        await page.evaluate((id) => {
          const { cyberGarage, view } = window as unknown as Handle;
          const { position, rotation } = view.scene.getObjectByName(`npc-${id}`)!;
          const angle = rotation.y;
          cyberGarage.events.emit('player:place', {
            position: [position.x + Math.sin(angle) * 1.4, 0, position.z + Math.cos(angle) * 1.4],
            heading: angle + Math.PI,
          });
        }, id);
        await page.evaluate((id) => {
          void (window as unknown as Handle).cyberGarage.open({ kind: 'talk', npcId: id });
        }, id);
        await expect(page.locator('.cg-dialogue')).toBeVisible();
        for (const size of SIZES) {
          await page.setViewportSize(size);
          await expect.poll(() => outside(page, id), { message: `${id} ${size.width}` }).toEqual([]);
        }
        // Dopo qualche secondo si è mossa, e la camera l'ha seguita.
        await page.waitForTimeout(5000);
        for (const size of SIZES) {
          await page.setViewportSize(size);
          await expect.poll(() => outside(page, id), { message: `${id} ${size.width}, dopo` }).toEqual([]);
        }
        if (PHOTOS) {
          await page.setViewportSize(SIZES[1]!);
          await page.waitForTimeout(3000);
          await page.screenshot({ path: `${PHOTOS}/${area}-${id}.png` });
        }
        await page.keyboard.press('Escape');
        // Nascosto non basta: finché la finestra non è tolta, un'altra non si apre.
        await expect(page.locator('.cg-dialogue')).toHaveCount(0);
      });
    }
    expect(problems).toEqual([]);
  });
}

test('le risposte si scelgono con le frecce e con i numeri', async ({ page }) => {
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  await page.evaluate(() => {
    void (window as unknown as Handle).cyberGarage.open({ kind: 'talk', npcId: 'byte' });
  });
  const answers = page.locator('.cg-choices button');
  // Si va avanti finché non c'è qualcosa da scegliere.
  await expect(answers.first()).toBeFocused();
  while ((await answers.count()) < 2) await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  await expect(answers.nth(1)).toBeFocused();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowUp');
  await expect(answers.last()).toBeFocused();
  await page.keyboard.press('Home');
  await expect(answers.first()).toBeFocused();
  const first = await answers.first().locator('span').last().innerText();
  await page.keyboard.press('1');
  await expect(page.locator('.cg-mine .cg-say')).toHaveText(first);
});
