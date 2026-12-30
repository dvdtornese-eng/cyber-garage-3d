import './app/style.css';
import WebGL from 'three/addons/capabilities/WebGL.js';
import { openCredits } from './app/credits';
import { button, confirmDialog, el, openDialog } from './app/dom';
import { Game } from './app/game';
import { openSettings } from './app/settings';
import { content } from './content';
import type { TextKey } from './contracts';
import { openSave } from './storage/save';

const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
const overlay = document.querySelector<HTMLElement>('#overlay')!;
const text = (key: TextKey) => content.texts.get(key) ?? key;

/** Avviso che resta finché non si chiude: serve per ciò che il giocatore deve sapere. */
function showNotice(key: TextKey, closable = true): void {
  document.querySelector('.notice')?.remove();
  const notice = el('div', { class: 'notice', role: 'alert' }, el('span', {}, text(key)));
  if (closable) notice.append(button(text('common.close'), () => notice.remove()));
  // Sopra le finestre modali: un avviso dentro la pagina resterebbe coperto.
  (document.querySelector('dialog[open]') ?? overlay).append(notice);
}

async function start(): Promise<void> {
  if (!WebGL.isWebGL2Available()) return showNotice('error.webgl', false);
  const { session, existing, notice } = await openSave(() => showNotice('save.failed'));
  const game = new Game(canvas, overlay, content, session);
  game.events.on('notify', ({ textKey, tone }) => {
    if (tone === 'alert') showNotice(textKey);
  });

  addEventListener('pagehide', () => void session.flush());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) void session.flush();
  });

  const reset = async () => {
    await session.reset();
    location.reload();
  };
  const settings = () => openSettings(game, () => void reset());

  const openMenu = () => {
    // L'arrivo nell'area nuova riaccenderebbe il gioco dietro il menu.
    if (game.busy) return;
    const started = game.mode === 'world';
    const canContinue = existing && session.state.location !== null;
    // Con il menu aperto il mondo è in pausa.
    if (started) game.mode = 'menu';
    const dialog = openDialog('sheet', text('app.name'), () => {
      if (started) game.mode = 'world';
    });
    const play = (go: () => Promise<void>) => () => {
      dialog.close();
      void go();
    };
    const actions = started
      ? [button(text('menu.resume'), () => dialog.close(), 'button primary')]
      : [
          ...(canContinue
            ? [
                button(
                  text('menu.continue'),
                  play(() => game.resume()),
                  'button primary',
                ),
              ]
            : []),
          button(
            text('menu.new'),
            async () => {
              if (canContinue) {
                if (!(await confirmDialog(text('menu.confirm-new'), text('common.yes'), text('common.no'))))
                  return;
                await session.reset();
              }
              play(() => game.travel('campus'))();
            },
            canContinue ? 'button' : 'button primary',
          ),
        ];
    dialog.append(
      el('h1', {}, text('app.name')),
      el('p', {}, text('app.tagline')),
      el(
        'div',
        { class: 'stack' },
        ...actions,
        button(text('menu.settings'), settings),
        button(text('menu.credits'), () => openCredits(game)),
      ),
    );
    // Prima di iniziare il menu è l'unica cosa da usare: Esc non lo chiude.
    if (!started) {
      dialog.addEventListener('cancel', (event) => event.preventDefault());
      // Al secondo Esc di fila il browser chiude senza chiedere: ci si ferma al tasto, se sopra non c'è altro.
      const hold = (event: KeyboardEvent) => {
        if (event.key === 'Escape' && [...document.querySelectorAll('dialog[open]')].at(-1) === dialog)
          event.preventDefault();
      };
      addEventListener('keydown', hold, true);
      dialog.addEventListener('close', () => removeEventListener('keydown', hold, true));
    }
    dialog.showModal();
  };

  overlay.append(button(text('menu.open'), openMenu, 'button menu-button'));
  addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || game.mode !== 'world' || document.querySelector('dialog[open]')) return;
    // Senza questo, lo stesso Esc chiuderebbe subito il menu appena aperto.
    event.preventDefault();
    openMenu();
  });

  openMenu();
  if (notice) showNotice(notice);
  if (new URLSearchParams(location.search).has('debug')) debug(game);
}

/** ?debug: velocità e peso della scena, utili anche a chi prova il gioco. */
function debug(game: Game): void {
  const box = el('div', { class: 'debug' });
  overlay.append(box);
  let frames = 0;
  let since = performance.now();
  const tick = (now: number) => {
    frames++;
    if (now - since > 1000) {
      const stats = { fps: Math.round((frames * 1000) / (now - since)), ...game.stats() };
      box.textContent = Object.entries(stats)
        .map(([name, value]) => `${name}: ${value}`)
        .join('\n');
      frames = 0;
      since = now;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  Object.assign(window, { cyberGarage: game });
}

start().catch((error) => {
  console.error(error);
  showNotice('error.unexpected', false);
});
