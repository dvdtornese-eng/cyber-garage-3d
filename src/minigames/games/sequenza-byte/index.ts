// Ripeti luci e suoni nell'ordine giusto: un tasto del mouse, oppure i numeri.

import './sequenza.css';
import { key, make } from '../../dom';
import type { MinigameEngine } from '../../types';
import { createSequence, judge } from './logic';

interface Level {
  length: number;
  pads: number;
  /** Secondi per ogni luce. */
  beat: number;
}

/** Ogni tasto ha colore, segno, nota e numero: il colore non è mai il solo indizio. */
const PADS = [
  { mark: '●', hz: 262 },
  { mark: '▲', hz: 330 },
  { mark: '■', hz: 392 },
  { mark: '◆', hz: 523 },
  { mark: '★', hz: 587 },
  { mark: '✚', hz: 659 },
] as const;

const FLASH = 0.28;

const engine: MinigameEngine = {
  best: 'high',
  timed: true,
  start(host, data, { relaxed }) {
    const { length, pads, beat } = data as unknown as Level;
    const pace = relaxed ? beat * 1.8 : beat;
    const sequence = createSequence(length, pads, Math.random);
    const line = make('p', 'mg-line');
    const board = make('div', 'sq-board');
    board.dataset.pads = String(pads);

    let position = 0;
    let retries = 1;
    /** Secondi dall'inizio dell'ascolto; null: tocca al giocatore. */
    let listening: number | null = null;
    let shown = 0;
    const lit = new Array<number>(pads).fill(0);

    const buttons = PADS.slice(0, pads).map((pad, i) => {
      const button = key('', `pad-${i + 1}`, () => press(i), 'mg-key sq-pad');
      button.dataset.pad = String(i + 1);
      button.setAttribute('aria-label', host.text('mg.sequence.pad', { n: i + 1 }));
      button.append(make('span', 'sq-mark', pad.mark), make('span', 'sq-number', String(i + 1)));
      return button;
    });
    board.append(...buttons);
    host.surface.append(line, board);

    function flash(i: number): void {
      lit[i] = FLASH;
      buttons[i]!.classList.add('sq-lit', 'mg-down');
      host.tone(PADS[i]!.hz, FLASH);
    }

    function listen(messageKey: string): void {
      listening = -0.7;
      shown = 0;
      position = 0;
      line.textContent = host.text(messageKey);
      host.say(line.textContent);
      board.classList.add('sq-wait');
    }

    function press(i: number): void {
      if (listening !== null) return;
      flash(i);
      const outcome = judge(sequence, position, i);
      if (outcome === 'next') {
        position++;
        line.textContent = host.text('mg.sequence.count', { n: position, total: length });
      } else if (outcome === 'done') host.finish({ won: true, score: length });
      else if (retries > 0) {
        retries--;
        host.sound('try-again');
        listen('mg.sequence.retry');
      } else host.finish({ won: false, messageKey: 'mg.sequence.lost' });
    }

    function onKey(event: KeyboardEvent): void {
      const i = Number(event.key) - 1;
      if (event.repeat || !Number.isInteger(i) || i < 0 || i >= pads) return;
      event.preventDefault();
      press(i);
    }
    host.surface.addEventListener('keydown', onKey);
    listen('mg.sequence.watch');

    return {
      update(delta) {
        for (let i = 0; i < lit.length; i++) {
          if (lit[i]! <= 0) continue;
          lit[i]! -= delta;
          if (lit[i]! <= 0) buttons[i]!.classList.remove('sq-lit', 'mg-down');
        }
        if (listening === null) return;
        listening += delta;
        if (shown < length && listening >= shown * pace) {
          // Ai lettori di schermo la luce si dice con il suo numero.
          host.say(String(sequence[shown]! + 1));
          flash(sequence[shown++]!);
        } else if (shown === length && listening >= shown * pace) {
          listening = null;
          board.classList.remove('sq-wait');
          line.textContent = host.text('mg.sequence.go');
          host.say(line.textContent);
        }
      },
      dispose() {
        host.surface.removeEventListener('keydown', onKey);
      },
    };
  },
};

export default engine;
