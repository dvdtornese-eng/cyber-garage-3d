// «Ferma lo strato quando è sopra quello sotto.» Un tasto solo.

import { make } from '../shell/dom';
import type { ShellFactory } from '../shell/types';
import { fitToHost } from './fit';
import { arrived, createGame, drop, isOver, moving } from './logic';
import { createLayerScene } from './scene';
import './view.css';

/** Fra uno strato e il prossimo, e prima del risultato. */
const BREATH = 0.25;
const END = 0.9;

const create: ShellFactory = (context) => {
  const { level, seed, calm, host, t, sound, hint, finish, tone } = context;
  const game = createGame(level, seed, calm);
  const view = createLayerScene(context, level, game.level.layers);
  const count = make('p', 'ly-count');
  host.append(count);
  const unfit = fitToHost(view.scene, view.camera, context.canvas, host);
  const unkeep = view.keep(context.canvas, host);
  let breath = BREATH;
  let told = false;

  const tally = () => {
    count.textContent = t('mg-layers.count', {
      n: Math.min(game.placed + 1, game.level.layers),
      total: game.level.layers,
      streak: game.streak,
    });
  };

  function stop(): void {
    if (breath > 0 || isOver(game) || !arrived(game)) return;
    const index = game.placed;
    const axis = game.axis;
    const result = drop(game);
    view.settle(game, result, index);
    const width = Math.round(game[result.axis].width * 100);
    if (result.perfect) {
      tone(520 + Math.min(game.streak, 10) * 40, 0.12);
      hint(t('mg-layers.perfect'));
    } else {
      sound('try-again');
      if (!game.lost) hint(t('mg-layers.cut', { pct: width }));
    }
    if (!isOver(game) && game.axis !== axis) hint(t(game.axis === 'z' ? 'mg-layers.turn' : 'mg-layers.back'));
    tally();
    breath = isOver(game) ? END : BREATH;
  }

  function finished(): void {
    const won = !game.lost;
    const thing = t(`mg-layers.thing${level + 1}`);
    const line = won
      ? t(game.late + game.early ? 'mg-layers.line.cut' : 'mg-layers.line', { thing })
      : t(game.late > game.early ? 'mg-layers.lose.late' : 'mg-layers.lose.early');
    finish({ won, score: game.best, line });
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.code !== 'Space' && event.key !== 'Enter') return;
    event.preventDefault();
    if (!event.repeat) stop();
  };
  const onPointer = (event: PointerEvent) => {
    if (event.button === 0) stop();
  };
  host.addEventListener('keydown', onKeyDown);
  host.addEventListener('pointerdown', onPointer);

  tally();
  view.show(game, moving(game).offset);
  hint(t('mg-layers.wait'));

  return {
    view: { scene: view.scene, camera: view.camera },
    update(delta) {
      const step = Math.min(delta, 0.05);
      view.fall(step);
      if (breath > 0) {
        breath -= step;
        if (breath <= 0 && isOver(game) && !told) {
          told = true;
          finished();
        }
        if (breath <= 0 && !isOver(game)) view.show(game, moving(game).offset);
        return;
      }
      if (isOver(game)) return;
      game.time += step;
      view.show(game, moving(game).offset);
    },
    after: (delta) => view.fall(Math.min(delta, 0.05)),
    dispose() {
      host.removeEventListener('keydown', onKeyDown);
      host.removeEventListener('pointerdown', onPointer);
      unfit();
      unkeep();
      view.dispose();
    },
  };
};

export default create;
