// Semi nel vento: si sposta il cesto (mouse, dito, frecce o A e D), si prendono i semi e si lasciano
// passare le foglie secche.

import './view.css';
import { keepInView } from '../../world/campus/stage';
import { make } from '../shell/dom';
import type { ShellContext, ShellFactory } from '../shell/types';
import { createGame, MOUTH } from './logic';
import { createSeedsView } from './view';

/** Quanto resta un avviso, e l'ultima cosa presa prima del risultato. */
const SAY = 1.8;
const BREATH = 0.9;
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);

const create: ShellFactory = (context: ShellContext) => {
  const { host, t, canvas } = context;
  const game = createGame(context.level, context.calm, context.seed);
  const view = createSeedsView(
    { quality: context.quality, reflections: context.environment('day'), t },
    context.reducedMotion,
  );

  const count = make('p');
  const hud = make('div', 'sv-hud');
  hud.append(count);
  host.append(hud);
  context.hint(t('mg-seeds.help'));

  let target = 0;
  let quiet = 0;
  let rest = 0;
  let done = false;
  let shown = -1;
  let missed = 0;
  const held = new Set<string>();

  function show(): void {
    if (game.count === shown) return;
    shown = game.count;
    count.textContent = t('mg-seeds.count', { n: shown, need: game.rules.need });
  }

  const say = (key: string) => {
    context.hint(t(key));
    quiet = SAY;
  };

  const move = (event: PointerEvent) => {
    // Col dito solo mentre tocca: il mouse basta muoverlo.
    if (event.pointerType !== 'mouse' && !host.hasPointerCapture(event.pointerId)) return;
    target = view.across(event.clientX, canvas);
  };
  const down = (event: PointerEvent) => {
    if (event.button !== 0) return;
    event.preventDefault();
    host.focus();
    host.setPointerCapture(event.pointerId);
    target = view.across(event.clientX, canvas);
    context.feedback('touch', 0.15);
  };
  const press = (event: KeyboardEvent) => {
    if (!LEFT.has(event.code) && !RIGHT.has(event.code)) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    // Su un cursore o una casella le frecce restano loro.
    if (event.target instanceof Element && event.target.closest('input, select, textarea')) return;
    event.preventDefault();
    held.add(event.code);
  };
  const lift = (event: KeyboardEvent) => {
    // Lasciato il tasto, il cesto si ferma dov'è.
    if (held.delete(event.code)) target = game.basket;
  };
  const drop = () => {
    held.clear();
    target = game.basket;
  };
  host.addEventListener('pointerdown', down);
  host.addEventListener('pointermove', move);
  window.addEventListener('keydown', press);
  window.addEventListener('keyup', lift);
  window.addEventListener('blur', drop);
  view.draw(game, 0);
  show();

  function step(delta: number): void {
    const way = Number([...held].some((k) => RIGHT.has(k))) - Number([...held].some((k) => LEFT.has(k)));
    if (way) target = game.basket + way;
    for (const { item, in: hit } of game.step(delta, target)) {
      if (item.kind === 'leaf') {
        if (!hit) continue;
        context.feedback('error', 0.5, view.mouth(game.basket));
        view.pop(game.basket > 0 ? -1 : 1);
        say('mg-seeds.leaf');
      } else if (hit) {
        context.tone(523 + game.count * 55, 0.2);
        context.feedback('success', 0.3, view.mouth(game.basket));
      } else {
        missed++;
        context.tone(160, 0.08);
        say('mg-seeds.missed');
      }
    }
  }

  function finish(): void {
    done = true;
    // Sotto arriva l'esito, con il suo conto.
    hud.hidden = true;
    const won = game.over === 'won';
    if (won) context.feedback('success', 1, view.mouth(game.basket));
    const lost = game.dirty > missed ? 'mg-seeds.lost.leaves' : 'mg-seeds.lost';
    context.finish({
      won,
      score: game.best,
      line: t(won ? 'mg-seeds.won' : lost, { n: game.count, need: game.rules.need }),
    });
  }

  return {
    view,
    spot(gesture) {
      if (gesture === 'move') return view.spot(game.basket, MOUTH);
      const leaf = gesture === 'wait';
      const item = game.items.find((one) => one.state === 'air' && (one.kind === 'leaf') === leaf);
      return item ? view.spot(game.x(item, game.time), game.y(item, game.time)) : null;
    },
    update(delta: number) {
      keepInView(view.camera, canvas, host, view.subject);
      // Detto l'esito, il guscio chiama `after`.
      if (done) return;
      step(delta);
      view.draw(game, delta);
      show();
      if (quiet > 0 && (quiet -= delta) <= 0) context.hint(t('mg-seeds.help'));
      if (game.over && (rest += delta) >= BREATH) finish();
    },
    after(delta: number) {
      const result = host.closest('.mg')?.querySelector<HTMLElement>('.mg-result');
      keepInView(view.camera, canvas, host, view.subject, result ?? undefined);
      game.step(delta, game.basket);
      view.draw(game, delta);
    },
    dispose() {
      host.removeEventListener('pointerdown', down);
      host.removeEventListener('pointermove', move);
      window.removeEventListener('keydown', press);
      window.removeEventListener('keyup', lift);
      window.removeEventListener('blur', drop);
      view.dispose();
      hud.remove();
    },
  };
};

export default create;
