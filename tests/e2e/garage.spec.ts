import { expect, test } from '@playwright/test';
import type { Camera, Color, Mesh, Scene } from 'three';

interface Handle {
  cyberGarage: {
    travel(area: string): Promise<void>;
    save: { update(change: (draft: { activities: object; settings: object }) => void): void };
    events: { emit(type: 'settings:changed', event: object): void };
    stats(): { area: string | null; quality: string; calls: number; triangles: number };
    content: { areas: Map<string, object> };
    enter(area: object, at: { position: [number, number, number]; heading: number }): Promise<void>;
    renderer: { domElement: HTMLCanvasElement };
    camera: Camera;
    area: { instance: { scene: Scene & { background: Color } } };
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
  // A metà volo la camera vede insieme i dettagli di vicino e le altre stanze: si misura da ferma.
  const height = () => page.evaluate(() => (window as unknown as Handle).cyberGarage.camera.position.y);
  await expect.poll(height, { timeout: 180_000 }).toBeGreaterThan(30);
  await expect.poll(async () => (await stats()).calls).toBeGreaterThan(calls);
  await expect.poll(async () => (await stats()).triangles, { timeout: 180_000 }).toBeLessThanOrEqual(285_000);
  expect((await stats()).calls).toBeLessThanOrEqual(200);
  await page.screenshot({ path: info.outputPath('garage-dall-alto.png') });

  // Il tetto delle chiamate vale a qualità media, ombre comprese, con le porte aperte.
  const medium = await page.evaluate(async () => {
    const { cyberGarage } = window as unknown as Handle;
    cyberGarage.save.update((draft) => Object.assign(draft.settings, { quality: 'medium' }));
    cyberGarage.events.emit('settings:changed', {});
    for (let frame = 0; frame < 3; frame++) await new Promise(requestAnimationFrame);
    return cyberGarage.stats();
  });
  info.annotations.push({ type: 'peso in media', description: `${medium.calls} chiamate` });
  expect(medium.quality).toBe('medium');
  expect(medium.calls).toBeLessThanOrEqual(200);
  expect(problems).toEqual([]);
});

test('dalle finestre non si vede mai il vuoto: dietro i vetri c’è sempre la piazza o il cielo', async ({
  page,
}) => {
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  const holes = await page.evaluate(async () => {
    const { cyberGarage: game } = window as unknown as Handle;
    const garage = game.content.areas.get('garage')!;
    // Officina, Studio e Area pausa verso sud; Stampa 3D a ovest, Reti a est, Robotica e Droni a nord.
    const views = {
      officina: [0, 2, 0],
      studio: [-15.4, 2, 0],
      pausa: [15.4, 2, 0],
      stampa: [-17.5, -13.5, -1.3],
      reti: [16.5, -12.6, 1.57],
      robotica: [2.6, -11, 3.14],
      droni: [-10.5, -21.5, 1.3],
    } as const;
    const found: Record<string, number> = {};
    for (const [name, [x, z, heading]] of Object.entries(views)) {
      await game.enter(garage, { position: [x, 0, z], heading });
      game.area.instance.scene.background.set('#ff00ff');
      await new Promise((resolve) => setTimeout(resolve, 700));
      const canvas = game.renderer.domElement;
      const copy = new OffscreenCanvas(480, 270).getContext('2d')!;
      // Nello stesso fotogramma: dopo, la tela è già vuota.
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => {
          copy.drawImage(canvas, 0, 0, 480, 270);
          resolve();
        }),
      );
      const { data } = copy.getImageData(0, 0, 480, 270);
      let empty = 0;
      for (let i = 0; i < data.length; i += 4)
        if (data[i]! > 150 && data[i + 2]! > 150 && data[i + 1]! < 60) empty++;
      found[name] = empty;
    }
    return found;
  });
  expect(Object.values(holes), JSON.stringify(holes)).toEqual(Object.values(holes).map(() => 0));
});

test('rientrando prima che le stanze siano pronte, quella in cui si è resta intera', async ({ page }) => {
  // I momenti liberi li decide la prova: il lavoro lasciato dalla prima visita arriva per ultimo.
  await page.addInitScript(() => {
    const idle: (() => void)[] = [];
    Object.assign(window, { idle, requestIdleCallback: (run: () => void) => idle.push(run) });
  });
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  const result = await page.evaluate(async () => {
    const { cyberGarage: game, idle } = window as unknown as Handle & { idle: (() => void)[] };
    /** Entra, aspetta che ogni stanza chieda il suo primo momento libero e lo mette da parte. */
    const visit = async (x: number, z: number) => {
      await game.enter(game.content.areas.get('garage')!, { position: [x, 0, z], heading: 0 });
      await new Promise((resolve) => setTimeout(resolve, 1700));
      return idle.splice(0);
    };
    const finish = (work: (() => void)[]) => {
      idle.push(...work);
      while (idle.length) idle.shift()!();
      const drawn: string[] = [];
      game.area.instance.scene.getObjectByName('room-printing')!.traverse((node) => {
        const { name, geometry } = node as Mesh;
        if (geometry) drawn.push(`${name}: ${geometry.drawRange.start}, ${geometry.drawRange.count}`);
      });
      return drawn;
    };
    const left = await visit(13, 2);
    const settled = finish(await visit(-15, -13));
    return { left: left.length, settled, after: finish(left) };
  });
  expect(result.left).toBeGreaterThan(0);
  expect(result.after).toEqual(result.settled);
});

test('in qualità alta il sole non brucia le superfici chiare di Stampa 3D', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  const burnt = await page.evaluate(async () => {
    const { cyberGarage: game } = window as unknown as Handle;
    game.save.update((draft) => Object.assign(draft.settings, { quality: 'high' }));
    game.events.emit('settings:changed', {});
    await game.enter(game.content.areas.get('garage')!, { position: [-17, 0, -10], heading: 1.9 });
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const copy = new OffscreenCanvas(480, 270).getContext('2d')!;
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => {
        copy.drawImage(game.renderer.domElement, 0, 0, 480, 270);
        resolve();
      }),
    );
    // Senza il soffitto, dove le lampade brillano per davvero.
    const { data } = copy.getImageData(0, 60, 480, 170);
    let bright = 0;
    for (let i = 0; i < data.length; i += 4)
      if (0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]! > 230) bright++;
    return bright / (data.length / 4);
  });
  expect(burnt).toBeLessThan(0.005);
});

test('una foto scattata verso un altro lato mostra la stanza oltre la porta e lascia la visuale dov’era', async ({
  page,
}) => {
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  const result = await page.evaluate(async () => {
    type Point = [number, number, number];
    const { cyberGarage: game } = window as unknown as {
      cyberGarage: Handle['cyberGarage'] & {
        camera: { matrixWorld: { elements: number[] } };
        renderer: { render(scene: Scene): void };
        snapshot(from: Point, to: Point, width: number, height: number): HTMLCanvasElement;
      };
    };
    const done = { activityVersion: 1, simulationVersion: 1, completed: true, completedModules: [] };
    game.save.update((draft) =>
      Object.assign(draft.activities, {
        'led-circuit': { ...done, completionMode: {}, current: null, checkpoint: null },
      }),
    );
    // In Officina, rivolti alla piazza: Robotica sta alle spalle.
    await game.enter(game.content.areas.get('garage')!, { position: [0, 0, 3], heading: 0 });
    await new Promise((resolve) => setTimeout(resolve, 700));
    const robotics = game.area.instance.scene.getObjectByName('room-robotics')!;
    const view = () => game.camera.matrixWorld.elements.map((value) => value.toFixed(4)).join();
    const before = { shown: robotics.visible, view: view() };
    const { render } = game.renderer;
    let inPhoto = false;
    game.renderer.render = function (...args) {
      inPhoto ||= robotics.visible;
      return render.apply(this, args);
    };
    const photo = game.snapshot([0, 1.6, 3], [5.5, 1.5, -12], 60, 40);
    game.renderer.render = render;
    return {
      before: before.shown,
      inPhoto,
      after: robotics.visible,
      still: view() === before.view,
      size: [photo.width, photo.height],
    };
  });
  expect(result).toEqual({ before: false, inPhoto: true, after: false, still: true, size: [60, 40] });
});

// Le viste a piedi con più stanze dietro le porte: sono le più vicine al tetto dei triangoli.
test('le viste più cariche stanno nel tetto a qualità media', async ({ page }) => {
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  await page.evaluate(async () => {
    const { cyberGarage } = window as unknown as Handle;
    cyberGarage.save.update((draft) => {
      Object.assign(draft.settings, { quality: 'medium', reducedMotion: 'on' });
      const done = {
        activityVersion: 1,
        simulationVersion: 1,
        completed: true,
        completedModules: [],
        completionMode: {},
        current: null,
        checkpoint: null,
      };
      Object.assign(draft.activities, {
        'led-circuit': done,
        'robot-arm': done,
        'network-safety': done,
        'print-3d': done,
        'drone-build': done,
      });
    });
    cyberGarage.events.emit('settings:changed', {});
    await cyberGarage.travel('garage');
  });

  const views: [number, number, number][] = [
    [8.5, -10, 270],
    [2.5, -10, 135],
    [-6, 0, 90],
    [-15.4, 3.6, 90],
  ];
  for (const [x, z, degrees] of views) {
    const triangles = await page.evaluate(
      async ([x, z, degrees]) => {
        const { cyberGarage } = window as unknown as Handle;
        const area = cyberGarage.content.areas.get('garage')!;
        await cyberGarage.enter(area, { position: [x!, 0, z!], heading: (degrees! * Math.PI) / 180 });
        for (let frame = 0; frame < 5; frame++) await new Promise(requestAnimationFrame);
        return cyberGarage.stats().triangles;
      },
      [x, z, degrees],
    );
    expect(triangles, `vista ${x} ${z} ${degrees}°`).toBeLessThanOrEqual(300_000);
  }
});
