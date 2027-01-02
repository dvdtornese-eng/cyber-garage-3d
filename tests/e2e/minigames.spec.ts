import { expect, test } from '@playwright/test';
import type { GameContext } from '../../src/contracts';

type Handle = { cyberGarage: GameContext };

test('i minigiochi: si trovano, si vince da tastiera, si esce senza lasciare niente', async ({
  page,
}, info) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/apps/cyber-garage-3d/?debug');
  await page.getByRole('button', { name: 'Nuova partita' }).click();
  await expect(page.getByText('Preparo l’ambiente…')).toBeHidden();
  const play = (minigameId: string) =>
    page.evaluate(
      (id) => (window as unknown as Handle).cyberGarage.open({ kind: 'play', minigameId: id }),
      minigameId,
    );
  const saved = (id: string) =>
    page.evaluate((game) => (window as unknown as Handle).cyberGarage.save.state.minigames[game], id);
  const shot = (name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) });
  const hint = page.locator('.mg-hint');
  /** Quanti fotogrammi si disegnano in poco più di mezzo secondo, e con quanti triangoli. */
  const drawn = () =>
    page.evaluate(async () => {
      const { render } = (window as unknown as Handle).cyberGarage.renderer.info;
      const pause = () => new Promise((resolve) => setTimeout(resolve, 600));
      await pause();
      const before = render.frame;
      await pause();
      return { frames: render.frame - before, triangles: render.triangles };
    });

  // La sequenza: le luci si leggono nella riga in basso, si risponde con le frecce.
  await play('byte-sequence');
  await expect(page.getByText('Hai trovato un gioco!')).toBeVisible();
  // La scena del gioco si vede già dietro la regola, ed è la sua: BYTE e quattro pulsanti.
  const table = await drawn();
  expect(table.frames).toBeGreaterThan(0);
  expect(table.triangles).toBeLessThan(100_000);
  // Nessun tasto del campus resta sopra il gioco.
  await expect(page.locator('.cg-journal-button')).toBeHidden();
  await page.evaluate(() => {
    const seen: string[] = [];
    (window as unknown as { seen: string[] }).seen = seen;
    new MutationObserver(() => {
      const text = document.querySelector('.mg-hint')?.textContent;
      if (text) seen.push(text);
    }).observe(document.querySelector('.mg-hint')!, { childList: true, characterData: true, subtree: true });
  });
  await page.getByRole('button', { name: 'Comincia', exact: true }).press('Enter');
  await expect(hint).toHaveText('Tocca a te.');
  await expect(page.getByRole('button', { name: 'Fammela rivedere' })).toBeVisible();
  const arrows: Record<string, string> = {
    sole: 'ArrowUp',
    goccia: 'ArrowRight',
    foglia: 'ArrowDown',
    stella: 'ArrowLeft',
  };
  const seen = await page.evaluate(() => (window as unknown as { seen: string[] }).seen);
  const lights = seen.map((text) => text.split(' ').pop()!).filter((word) => word in arrows);
  expect(lights).toHaveLength(3);
  for (const light of lights) await page.keyboard.press(arrows[light]!);
  await expect(page.getByText('Hai appena eseguito un programma di tre passi.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Livello 2' })).toBeFocused();
  expect(await saved('byte-sequence')).toEqual({ reached: 1, best: [3], plays: 1 });
  await shot('sequenza-risultato');
  await page.getByRole('button', { name: 'Esci' }).click();
  await expect(page.locator('.mg')).toHaveCount(0);

  // I cavi: si apre, si prende e si rimette con Esc senza chiudere il gioco.
  await play('untangle');
  await page.getByRole('button', { name: 'Comincia', exact: true }).press('Enter');
  await expect(hint).toContainText('Cavi intrecciati');
  // Un gioco con una scena sua si disegna: è la sua, molto più piccola del mondo.
  const board = await drawn();
  expect(board.frames).toBeGreaterThan(0);
  expect(board.triangles).toBeLessThan(100_000);
  await shot('cavi');
  // Con uno spinotto in mano Esc lo rimette: il gioco resta aperto.
  await page.keyboard.press('Enter');
  await expect(hint).toContainText('in mano');
  await page.keyboard.press('Escape');
  await expect(hint).toContainText('Cavi intrecciati');
  await expect(page.locator('.mg')).toHaveCount(1);
  for (const arrow of ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown']) await page.keyboard.press(arrow);
  await expect(hint).toContainText('Presa');
  await page.keyboard.press('Escape');
  await expect(page.locator('.mg')).toHaveCount(0);

  // L'atterraggio: un tasto solo; chiuso a metà non resta niente.
  await play('soft-landing');
  await page.getByRole('button', { name: 'Comincia', exact: true }).press('Enter');
  await page.keyboard.down('Space');
  await expect(hint).toContainText(/Il drone va avanti|piazzola/);
  await page.keyboard.up('Space');
  await shot('atterraggio');
  await page.keyboard.press('Escape');
  await expect(page.locator('.mg')).toHaveCount(0);
  expect(await saved('soft-landing')).toEqual({ reached: 0, best: [], plays: 0 });
  expect(problems).toEqual([]);
});
