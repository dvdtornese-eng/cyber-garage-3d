// La moneta: si sceglie la fessura, la moneta scende di levetta in levetta e le gira al passaggio.
// Da tastiera: sinistra e destra per scegliere, Spazio o Invio per lasciarla cadere.

import './moneta.css';
import { isTouch } from '../../explorer/touch';
import { key, make } from '../shell/dom';
import type { ShellFactory } from '../shell/types';
import { createGame, drop, isOver, restart, type Drop, type Game } from './logic';
import { CUP, MOUTH, createScene, laneX, rowY } from './view';

/** Secondi per scendere di una riga, e pausa prima del risultato. */
const STEP = 0.3;
const BREATH = 0.9;
/** Dopo la vittoria: la bibita scende nella bocchetta, poi la si guarda. */
const FALL = 0.45;
const SERVED = 1.2;
/** Nei primi livelli i puntini mostrano in anticipo la strada della moneta. */
const SHOWN_LEVELS = 3;
const ORDINALS = ['prima', 'seconda', 'terza', 'quarta', 'quinta', 'sesta'];

const leansOf = (game: Game) => game.grid.map((row) => [...row] as number[]);

const create: ShellFactory = (context) => {
  const game = createGame(context.level, context.seed);
  const scene = createScene(context, game);
  const listeners = new AbortController();
  const { signal } = listeners;
  let slot = Math.floor(game.slots / 2);
  /** Come si vedono le levette: si girano quando la moneta le lascia, non prima. */
  let leans = leansOf(game);
  let fall: (Drop & { time: number; row: number }) | null = null;
  let breath = 0;
  let served = false;
  let over = false;
  const shown = context.calm || context.level < SHOWN_LEVELS;

  const busy = () => over || fall !== null || breath > 0;
  const say = (name: string, values: Record<string, string | number> = {}) =>
    context.hint(context.t(`mg.coin.${name}`, { coins: game.coins, target: game.target + 1, ...values }));

  function choose(next: number): void {
    if (busy() || next < 0 || next >= game.slots || next === slot) return;
    slot = next;
    say('slot', { slot: slot + 1, left: game.coins - game.used });
  }

  function release(): void {
    if (busy()) return;
    const done = drop(game, slot);
    if (!done) return;
    fall = { ...done, time: 0, row: 0 };
    context.tone(520, 0.04);
  }

  function again(): void {
    if (over) return;
    restart(game);
    fall = null;
    breath = 0;
    served = false;
    leans = leansOf(game);
    scene.serve(0);
    scene.coin(null);
    say('restart');
    context.host.focus();
  }

  const reset = key(context.t('mg.coin.reset'), 'coin-reset', again, 'cg-btn mg-corner');
  reset.addEventListener('pointerdown', (event) => event.stopPropagation(), { signal });
  context.host.append(reset);

  context.host.addEventListener(
    'keydown',
    (event) => {
      // Sul bottone «Da capo» i tasti sono suoi.
      if (event.target !== context.host) return;
      if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') {
        event.preventDefault();
        choose(slot + (event.code === 'ArrowLeft' ? -1 : 1));
      } else if (event.code === 'Space' || event.code === 'Enter') {
        event.preventDefault();
        if (!event.repeat) release();
      }
    },
    { signal },
  );
  context.host.addEventListener(
    'pointermove',
    (event) => {
      const at = scene.pick(event.clientX, event.clientY, game.slots);
      if (at >= 0) choose(at);
    },
    { signal },
  );
  /** Il dito che sta mirando: tenendolo giù si vede la strada, alzandolo la moneta cade. */
  let aiming: number | null = null;
  context.host.addEventListener(
    'pointerdown',
    (event) => {
      const at = scene.pick(event.clientX, event.clientY, game.slots);
      if (at < 0 || busy()) return;
      if (event.pointerType !== 'touch') {
        slot = at;
        release();
        return;
      }
      aiming = event.pointerId;
      choose(at);
    },
    { signal },
  );
  context.host.addEventListener(
    'pointerup',
    (event) => {
      if (aiming !== event.pointerId) return;
      aiming = null;
      // Trascinato fuori dal pannello: si è cambiata idea.
      const at = scene.pick(event.clientX, event.clientY, game.slots);
      if (at < 0) return;
      choose(at);
      release();
    },
    { signal },
  );
  context.host.addEventListener('pointercancel', () => (aiming = null), { signal });

  // Col dito le fessure sono strette: si scelgono anche con due tasti grandi, e si lascia con il terzo.
  const pad = make('div', 'mg-pad');
  if (isTouch()) {
    const left = key('‹', 'coin-left', () => choose(slot - 1));
    const right = key('›', 'coin-right', () => choose(slot + 1));
    left.setAttribute('aria-label', context.t('mg.coin.left'));
    right.setAttribute('aria-label', context.t('mg.coin.right'));
    pad.append(left, right, key(context.t('mg.coin.drop'), 'coin-drop', release, 'cg-btn cg-btn-primary'));
    pad.addEventListener('pointerdown', (event) => event.stopPropagation(), { signal });
    context.host.append(pad);
  }

  /** Dov'è la moneta: dalla fessura a ogni levetta, poi nel vano. */
  function place(at: NonNullable<typeof fall>, t: number): void {
    const { path, row } = at;
    const from = row === 0 ? MOUTH : rowY(row - 1, game.rows) + 0.035;
    const to = row < game.rows ? rowY(row, game.rows) + 0.035 : CUP;
    const x0 = laneX(path[Math.max(0, row - 1)]!, game.slots);
    const x1 = laneX(path[Math.min(row, game.rows)]!, game.slots);
    const k = context.reducedMotion ? 1 : t;
    // Di lato subito, in basso sempre più svelta: sembra che rotoli giù dalla levetta.
    scene.coin({
      x: x0 + (x1 - x0) * Math.min(1, k * 1.5),
      y: from + (to - from) * k * k,
      spin: context.reducedMotion ? 0 : -(x1 - x0) * k * 30,
    });
  }

  function landed(done: Drop): void {
    const exit = done.path.at(-1)! + 1;
    context.tone(game.won ? 660 : 180, game.won ? 0.2 : 0.08);
    const values = { exit, used: game.used, left: game.coins - game.used };
    if (game.won) say('in', values);
    else if (done.turned)
      say('turned', { ...values, row: ORDINALS[done.turned.row]!, coin: done.turned.coin });
    else say('out', values);
    breath = isOver(game) ? (game.won ? SERVED : BREATH * 1.6) : 0;
  }

  function finish(done: Drop): void {
    over = true;
    const line = game.won
      ? context.t(`mg.coin.won${game.used === 1 ? '-one' : ''}`, { used: game.used })
      : `${context.t('mg.coin.lost', { coins: game.coins })} ${
          done.turned
            ? context.t('mg.coin.why-turned', {
                row: ORDINALS[done.turned.row]!,
                coin: done.turned.coin,
              })
            : context.t('mg.coin.why-out', { exit: done.path.at(-1)! + 1, target: game.target + 1 })
        }`;
    // Dal terzo livello la memoria delle levette è servita: si dice che cos'è.
    const lesson = game.won && context.level >= 2 ? ` ${context.t('mg.coin.learned')}` : '';
    context.finish({ won: game.won, score: game.used, line: line + lesson });
  }

  let last: Drop | null = null;
  say(shown ? 'start' : 'start-blind');
  scene.sync(game, leans, slot, shown, 0);

  return {
    view: scene.view,
    update(delta) {
      if (over) return;
      const step = context.reducedMotion ? 0.12 : STEP;
      if (fall) {
        fall.time += delta;
        while (fall && fall.time >= step) {
          fall.time -= step;
          // La moneta ha lasciato la levetta della riga appena toccata: ora si gira.
          if (fall.row > 0) {
            const row = fall.row - 1;
            const x = fall.path[row]!;
            leans[row]![x] = -leans[row]![x]!;
            context.tone(880 - row * 60, 0.03);
          }
          if (fall.row >= game.rows) {
            place(fall, 1);
            last = fall;
            fall = null;
            landed(last);
          } else fall.row++;
        }
        if (fall) place(fall, fall.time / step);
      } else if (breath > 0) {
        breath -= delta;
        if (game.won) {
          const down = context.reducedMotion ? 1 : Math.min(1, (SERVED - breath) / FALL);
          scene.serve(down);
          if (down === 1 && !served) {
            served = true;
            context.tone(140, 0.25);
          }
        }
        if (breath <= 0) finish(last!);
      }
      scene.sync(game, leans, fall || breath > 0 ? -1 : slot, shown, delta);
    },
    dispose() {
      listeners.abort();
      reset.remove();
      pad.remove();
      scene.dispose();
    },
  };
};

export default create;
