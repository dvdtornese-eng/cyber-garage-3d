// Getti a tempo: si preme (clic o Spazio) quando la goccia è dentro l'anello di luce.

import './jets.css';
import { make } from '../shell/dom';
import { keepInView } from '../../world/campus/stage';
import type { ShellContext, ShellFactory } from '../shell/types';
import { chart, pressJets, startJets, tickJets } from './logic';
import { createJetsView } from './view';

/** Le quattro note della battuta: si sente che i getti contano in quattro. */
const NOTES = [523, 587, 659, 784];
/** Secondi fra l'ultimo getto e il risultato, e durata di un avviso. */
const SAY = 1.4;

const create: ShellFactory = (context: ShellContext) => {
  const { host, t } = context;
  const play = chart(context.level, context.calm, context.seed);
  const state = startJets(play);
  const view = createJetsView(
    play,
    { quality: context.quality, reflections: context.environment('day'), t },
    context.reducedMotion,
  );

  const count = make('p');
  const hud = make('div', 'jt-hud');
  hud.append(count);
  host.append(hud);
  /** Col dito le istruzioni non parlano di tasti. */
  const finger = matchMedia('(pointer: coarse)').matches;
  const how = finger ? 'mg-jets.touch' : 'mg-jets.help';
  context.hint(t(how));

  let over = false;
  let departed = 0;
  /** I getti in ordine di partenza, per il ticchettio. */
  const leaving = play.jets.map((jet) => jet.leave).sort((a, b) => a - b);
  let quiet = 0;
  let clock = 0;
  let rest = 0;

  function show(): void {
    view.draw(state);
    count.textContent = t('mg-jets.count', { hit: Math.min(state.hits, play.need), need: play.need });
  }

  function press(): void {
    if (over) return;
    const index = pressJets(play, state);
    const verdict = index < 0 ? null : state.verdict[index];
    // Nessuna goccia in arrivo: si risponde lo stesso.
    if (index < 0) {
      context.tone(110, 0.08);
      view.nudge(state.elapsed, !context.calm && !context.reducedMotion);
    }
    if (verdict === 'hit') context.tone(NOTES[index % 4]! * (play.jets[index]!.high ? 2 : 1), 0.3);
    if (verdict === 'early' || verdict === 'late' || verdict === 'fake') {
      context.hint(t(`mg-jets.${verdict}`));
      quiet = SAY;
    }
    show();
  }

  const down = (event: PointerEvent) => {
    if (event.button !== 0) return;
    event.preventDefault();
    host.focus();
    press();
  };
  const keys = (event: KeyboardEvent) => {
    if (event.code !== 'Space') return;
    event.preventDefault();
    if (!event.repeat) press();
  };
  host.addEventListener('pointerdown', down);
  host.addEventListener('keydown', keys);
  show();

  return {
    view,
    spot: (gesture) => (gesture === 'watch' || gesture === 'click' ? view.spot(gesture === 'watch') : null),
    update(delta: number) {
      keepInView(view.camera, context.canvas, host, view.subject, hud);
      if (over) return;
      tickJets(play, state, delta);
      // Il giro è ricominciato: anche il ticchettio riparte da capo.
      if (state.elapsed < clock) departed = 0;
      clock = state.elapsed;
      while (departed < leaving.length && state.elapsed >= leaving[departed]!) {
        context.tone(departed % 4 === 0 ? 262 : 196, 0.06);
        departed += 1;
      }
      if (quiet > 0 && (quiet -= delta) <= 0) context.hint(t(how));
      show();
      // Dove non si perde, bastano le prese che servono: un attimo per l'ultima corona, e fine.
      if (play.retry && state.hits >= play.need) rest += delta;
      if (state.elapsed < play.end && rest < SAY) return;
      over = true;
      const won = state.hits >= play.need;
      context.finish({
        won,
        score: state.best,
        line: t(won ? 'mg-jets.won' : 'mg-jets.lost', {
          hit: state.hits,
          total: play.total,
          need: play.need,
        }),
      });
    },
    dispose() {
      host.removeEventListener('pointerdown', down);
      host.removeEventListener('keydown', keys);
      view.dispose();
    },
  };
};

export default create;
