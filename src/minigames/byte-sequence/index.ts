// «Guarda le luci di BYTE e ripetile»: clic sul segnale, oppure le quattro frecce.

import { Vector3 } from 'three';
import type { ShellFactory } from '../shell/types';
import { key } from '../shell/dom';
import { CALM_BEAT, createRound, judge, LEVELS, SIGNALS } from './logic';
import { createByteScene } from './scene';
import '../anelli-in-volo/sides.css';
import { createVisor } from './view';

const NOTES = [392, 494, 587, 330];
const ARROWS: Readonly<Record<string, number>> = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 };

const create: ShellFactory = (context) => {
  const { level, calm, seed, host, canvas, t, sound, hint, finish, tone } = context;
  const rules = LEVELS[level]!;
  const round = createRound(level, seed);
  const beat = calm ? CALM_BEAT : rules.beat;
  const name = (signal: number) => t(`mg-byte.signal.${SIGNALS[signal]}`);
  const visor = createVisor(
    host,
    SIGNALS.map((_, i) => name(i)),
    press,
  );

  const stage = createByteScene(context);
  const at = new Vector3();
  host.classList.add('mg-sides');
  /** I tasti invisibili seguono i pulsanti della scena, anche se la finestra cambia. */
  function layout(): void {
    const area = canvas.getBoundingClientRect();
    const box = visor.element.getBoundingClientRect();
    if (area.width === 0 || area.height === 0) return;
    stage.camera.aspect = area.width / area.height;
    stage.camera.updateProjectionMatrix();
    for (let side = 0; side < 4; side++) {
      const pad = visor.pads[visor.at(side)]!;
      stage.spot(side, area.width, area.height, at);
      pad.style.left = `${at.x + area.left - box.left}px`;
      pad.style.top = `${at.y + area.top - box.top}px`;
    }
  }
  const watcher = new ResizeObserver(layout);
  watcher.observe(visor.element);

  function light(signal: number, on: boolean, double = false): void {
    visor.light(signal, on, double);
    stage.light(signal, on);
  }

  let position = 0;
  let mistakes = 0;
  let swapped = false;
  /** Secondi dall'inizio dell'ascolto; null: tocca al giocatore. */
  let listening: number | null = null;
  let shown = 0;
  let lit: { signal: number; left: number } | null = null;

  // Sempre a portata: rivedere non costa niente e si continua da dove si era.
  visor.side.append(key(t('mg-byte.replay'), 'replay', () => listen(t('mg-byte.watch')), 'mg-replay cg-btn'));

  const drawTicks = () =>
    // I disegni dei passi: sempre senza fretta, e dopo tre sbagli.
    visor.ticks(round.expected.length, position, calm || mistakes >= 3 ? round.expected : null);

  function flash(signal: number, seconds: number, double = false): void {
    if (lit) light(lit.signal, false);
    lit = { signal, left: seconds };
    light(signal, true, double);
    tone(NOTES[signal]!, Math.min(seconds, 0.4));
  }

  function listen(message: string): void {
    listening = -0.8;
    shown = 0;
    hint(message);
    drawTicks();
  }

  function yourTurn(): void {
    listening = null;
    hint(t(rules.reversed ? 'mg-byte.go-back' : 'mg-byte.go'));
  }

  function press(signal: number): void {
    if (listening !== null) return;
    flash(signal, 0.25);
    const outcome = judge(round, position, signal);
    if (outcome === 'wrong') {
      mistakes++;
      sound('try-again');
      listen(t('mg-byte.wrong', { n: position + 1, signal: name(round.expected[position]!) }));
      return;
    }
    position++;
    drawTicks();
    if (outcome === 'next') return;
    const words = [
      level === 0 ? t('mg-byte.first') : t('mg-byte.line', { n: rules.steps }),
      ...(rules.reversed ? [t('mg-byte.backwards')] : []),
      t('mg-byte.clap'),
    ];
    // Il record conta solo le sequenze riuscite al primo colpo.
    stage.cheer();
    finish({ won: true, score: mistakes === 0 ? rules.steps : 0, line: words.join(' ') });
  }

  function onKey(event: KeyboardEvent): void {
    const side = ARROWS[event.key];
    if (side === undefined) return;
    event.preventDefault();
    if (!event.repeat) press(visor.at(side));
  }
  host.addEventListener('keydown', onKey);
  listen(t('mg-byte.watch'));

  function fade(delta: number): void {
    stage.update(delta);
    if (!lit) return;
    lit.left -= delta;
    if (lit.left <= 0) {
      light(lit.signal, false);
      lit = null;
    }
  }

  return {
    view: { scene: stage.scene, camera: stage.camera },
    // Nella prova: il tasto da premere adesso, quando tocca a chi gioca.
    spot: (gesture) =>
      gesture === 'click' && listening === null ? visor.pads[round.expected[position]!]! : null,
    // A partita vinta BYTE finisce di esultare.
    after: fade,
    update(delta) {
      fade(delta);
      if (listening === null) return;
      listening += delta;
      if (listening < shown * beat) return;
      if (shown < round.shown.length) {
        const light = round.shown[shown++]!;
        // Ai lettori di schermo la luce si dice a parole.
        hint(`${t('mg-byte.watch')} ${name(light.signal)}${light.double ? ' ×2' : ''}`);
        flash(light.signal, beat * 0.7, light.double);
      } else if (round.swap && !swapped) {
        swapped = true;
        visor.swap(...round.swap);
        stage.swap(...round.swap);
        layout();
        hint(t('mg-byte.swap'));
        // Il tempo dello scambio, prima di toccare a chi gioca.
        shown++;
        listening = shown * beat - 1;
      } else yourTurn();
    },
    dispose() {
      host.removeEventListener('keydown', onKey);
      watcher.disconnect();
      stage.dispose();
    },
  };
};

export default create;
