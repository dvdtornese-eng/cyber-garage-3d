// Punto e linea: si batte il Morse sul tasto. Spazio, clic o dito: breve è un punto, lungo è una linea.
// R fa risentire la lampada; con «Più lento» la lettera si chiude con Invio o con «Fatto».

import { keepInView } from '../../world/campus/stage';
import { key as button, make } from '../shell/dom';
import type { ShellContext, ShellFactory } from '../shell/types';
import './key.css';
import {
  beats,
  CALM_UNIT,
  CLOSE_AFTER,
  closes,
  DASH_FROM,
  LEVELS,
  letterOf,
  MORSE,
  press,
  startRun,
  state,
  submit,
  wordOf,
  type Beat,
} from './logic';
import type { Paper } from './papers';
import { createKeyView } from './view';

/** La nota del tasto, e quella più acuta di chi risponde da lontano. */
const NOTE = 620;
const FAR_NOTE = 880;
/** Il ronzio è fatto di note brevi in fila: dura quanto il segno. */
const BUZZ = 0.035;
/** Un attimo prima che la lampada cominci. */
const LEAD = 0.5;
/** Quanto resta l'errore in vista, la parola finita, e l'esito prima del finale. */
const SHOW_WRONG = 3;
const SHOW_WORD = 1.2;
const SHOW_LOST = 2.2;
const SHOW_WON = 2;
/** La risposta da lontano è una R: nel codice vuol dire «ricevuto». */
const REPLY = beats('R', 0.18);

type Phase = 'start' | 'demo' | 'key' | 'wrong' | 'word' | 'won' | 'lost' | 'done';

const create: ShellFactory = (context: ShellContext) => {
  const { host, t, level, calm } = context;
  const finger = matchMedia('(pointer: coarse)').matches;
  const rules = LEVELS[level]!;
  const run = startRun(level, context.seed, calm);
  const single = rules.words[0]!.length === 1;
  const view = createKeyView(context);

  const count = make('p', 'pl-count');
  const hear = button(t(rules.heard ? 'mg-morse.hear' : 'mg-morse.count'), 'morse-hear', () => {
    again();
    host.focus();
  });
  const done = button(t('mg-morse.done'), 'morse-done', () => {
    close();
    host.focus();
  });
  done.hidden = !calm;
  const hud = make('div', 'pl-hud');
  hud.append(count, hear, done);
  host.append(hud);
  /** Sugli schermi bassi i comandi stanno in colonna a sinistra e non rubano altezza alla scena. */
  const low = matchMedia('(max-height: 450px)');

  let phase: Phase = 'start';
  /** La prova guidata: il guscio chiede dove mettere il cerchio prima del primo fotogramma. */
  let trying = false;
  let clock = 0;
  let buzz = 0;
  /** Chi tiene giù il tasto, da quando, e se il segno è già diventato una linea. */
  let down: { by: number | 'space'; at: number; long: boolean } | null = null;
  let released = 0;
  let demo: Beat[] = [];
  let compare: Paper['compare'];
  /** La parola appena finita resta sulla striscia. */
  let finished = '';
  /** Che cosa è andato storto l'ultima volta: è anche la frase di chi non ce la fa. */
  let why = '';

  function draw(signs = run.signs): void {
    const word = finished || wordOf(run);
    const at = finished ? word.length : run.letter;
    let lamp = false;
    if (phase === 'demo') {
      // La striscia scrive ciò che la lampada ha già battuto della lettera di adesso.
      const now = demo.findLast((beat) => beat.from <= clock)?.letter ?? demo[0]!.letter;
      signs = demo
        .filter((beat) => beat.letter === now && beat.to <= clock)
        .map((beat) => beat.sign)
        .join('');
      lamp = true;
      view.paper({ word, at: now, signs, lamp });
      view.chart(word[now]!);
      return;
    }
    view.paper({ word, at, signs, lamp, compare });
    view.chart(finished ? '' : letterOf(run));
  }

  function counter(): void {
    const n = Math.min(run.item + 1, run.items.length);
    const errors =
      rules.allowed === Infinity || trying
        ? ''
        : ` · ${t('mg-morse.errors', { n: Math.min(run.errors, rules.allowed), max: rules.allowed })}`;
    count.textContent = trying
      ? ''
      : t(single ? 'mg-morse.letters' : 'mg-morse.words', { n, total: run.items.length }) + errors;
    count.hidden = trying;
  }

  /** Che cosa tocca fare adesso, detto sotto. */
  function turn(): void {
    const letter = letterOf(run);
    if (run.calm && !trying) context.hint(t(`mg-morse.calm.${finger ? 'touch' : 'mouse'}`, { letter }));
    else if (rules.heard || trying) context.hint(t('mg-morse.turn', { letter }));
    else context.hint(t('mg-morse.read', { word: wordOf(run), letter }));
  }

  function keying(): void {
    phase = 'key';
    compare = undefined;
    finished = '';
    draw();
    turn();
  }

  function play(): void {
    phase = 'demo';
    clock = -LEAD;
    compare = undefined;
    finished = '';
    run.signs = '';
    demo = beats(wordOf(run), run.unit);
    draw();
    context.hint(t('mg-morse.watch'));
  }

  /** Una parola nuova: prima la si fa sentire, se il livello lo fa. */
  function begin(): void {
    finished = '';
    counter();
    if (rules.heard || trying) play();
    else keying();
  }

  /** R: la lampada la rifà; dove si legge, si torna a contare sul cartello. */
  function again(): void {
    if (down || (phase !== 'key' && phase !== 'demo' && phase !== 'wrong')) return;
    if (rules.heard || trying) return play();
    keying();
    context.hint(t('mg-morse.look', { letter: letterOf(run) }));
  }

  /** La lettera è chiusa. */
  function close(): void {
    if (phase !== 'key' || down || !run.signs) return;
    const word = wordOf(run);
    const item = run.item;
    const verdict = submit(run);
    if (verdict.fault) {
      context.feedback('error', 0.5);
      compare = { expected: verdict.expected, given: verdict.given, at: verdict.at };
      phase = 'wrong';
      clock = 0;
      const split = verdict.fault === 'split' && run.calm ? 'split.calm' : verdict.fault;
      why = t(`mg-morse.${split}`, { n: t(`mg-morse.nth.${verdict.at}`) });
      context.hint(why);
      draw();
      if (!trying && state(run) === 'lost') phase = 'lost';
    } else if (trying) {
      context.feedback('success', 0.3);
      // La prova non finisce mai: dopo l'ultima si ricomincia.
      if (run.item >= run.items.length) run.item = 0;
      context.hint(t('mg-morse.right', { letter: verdict.letter }));
      finished = word;
      phase = 'word';
      clock = 0;
      draw('');
    } else if (run.item === item) {
      context.feedback('success', 0.25);
      keying();
      context.hint(t('mg-morse.next', { letter: letterOf(run) }));
    } else {
      context.feedback('success', 0.6);
      finished = word;
      clock = 0;
      phase = state(run) === 'won' ? 'won' : 'word';
      context.hint(t(phase === 'won' ? 'mg-morse.reply' : 'mg-morse.word', { word }));
      draw(verdict.given);
    }
    counter();
  }

  function push(by: number | 'space', time: number): void {
    if (down) return;
    // La pausa si misura sui tempi veri dei tasti, anche se un fotogramma è arrivato in ritardo.
    if (phase === 'key' && closes(run, (time - released) / 1000)) close();
    // Dove si legge, chi è già pronto non aspetta: la parola dopo comincia col suo tocco.
    if (phase === 'word' && !rules.heard && clock > 0.3) begin();
    down = { by, at: time, long: false };
    view.setKey(true);
    context.feedback('touch', 0.15);
    buzz = 0;
    if (phase === 'demo' || (phase === 'wrong' && clock > 0.6)) keying();
    if (phase === 'key') draw(`${run.signs}.`);
  }

  function lift(by: number | 'space', time: number, counts = true): void {
    if (down?.by !== by) return;
    const held = (time - down.at) / 1000;
    down = null;
    view.setKey(false);
    if (phase !== 'key') return;
    if (counts) press(run, held);
    released = time;
    draw();
  }

  const touched = (event: PointerEvent) => {
    if (event.button !== 0 || (event.target instanceof Element && event.target.closest('button'))) return;
    event.preventDefault();
    host.focus();
    if (!view.onKey(event.clientX, event.clientY))
      return context.hint(t(`mg-morse.miss.${finger ? 'touch' : 'mouse'}`));
    host.setPointerCapture(event.pointerId);
    push(event.pointerId, event.timeStamp);
  };
  const up = (event: PointerEvent) => lift(event.pointerId, event.timeStamp);
  const cancel = (event: PointerEvent) => lift(event.pointerId, event.timeStamp, false);
  const pressed = (event: KeyboardEvent) => {
    if (event.code === 'KeyR') {
      if (!event.repeat) again();
      return;
    }
    // Su un comando col fuoco, Spazio e Invio premono quello.
    if (event.target instanceof Element && event.target.closest('button')) return;
    if (event.code === 'Space') {
      event.preventDefault();
      if (!event.repeat) push('space', event.timeStamp);
    } else if (event.code === 'Enter' || event.code === 'NumpadEnter') {
      event.preventDefault();
      if (run.calm) close();
    }
  };
  const raised = (event: KeyboardEvent) => {
    if (event.code === 'Space') lift('space', event.timeStamp);
  };
  const left = () => down && lift(down.by, performance.now(), false);
  const menu = (event: Event) => event.preventDefault();
  host.addEventListener('pointerdown', touched);
  host.addEventListener('pointerup', up);
  host.addEventListener('pointercancel', cancel);
  host.addEventListener('contextmenu', menu);
  host.addEventListener('keydown', pressed);
  window.addEventListener('keyup', raised);
  window.addEventListener('blur', left);
  view.paper({ word: wordOf(run), at: 0, signs: '', lamp: false });
  view.chart('');
  counter();

  /** La scena si fa stretta quanto basta per stare fra le targhette. */
  const fit = (subject = view.subject, below: HTMLElement | undefined = low.matches ? undefined : hud) =>
    keepInView(view.camera, context.canvas, host, subject, below);

  /** I comandi si tolgono: sotto c'è l'esito. */
  function finish(won: boolean, line: string): void {
    phase = 'done';
    hud.hidden = true;
    context.finish({ won, score: run.best, line });
  }

  function step(delta: number): void {
    clock += delta;
    let sounding = down !== null;
    if (phase === 'start') begin();
    else if (phase === 'demo') {
      sounding ||= demo.some((beat) => clock >= beat.from && clock < beat.to);
      draw();
      if (clock >= demo.at(-1)!.to + 0.3) keying();
    } else if (phase === 'key') {
      if (down) {
        // Si vede il momento in cui il punto diventa una linea.
        if (!down.long && (performance.now() - down.at) / 1000 >= DASH_FROM * run.unit) {
          down.long = true;
          draw(`${run.signs}-`);
        }
      } else {
        const silent = (performance.now() - released) / 1000;
        // Nella prova la lettera aspetta di avere tutti i suoi segni.
        const whole = run.signs.length >= MORSE[letterOf(run)]!.length;
        if (trying ? whole && silent >= CLOSE_AFTER * CALM_UNIT : closes(run, silent)) close();
      }
    } else if (phase === 'wrong') {
      if (clock >= SHOW_WRONG) keying();
    } else if (phase === 'word') {
      if (clock >= SHOW_WORD) begin();
    } else if (phase === 'lost') {
      if (clock >= SHOW_LOST) {
        finish(false, why);
      }
    } else if (phase === 'won') {
      // Un attimo di silenzio, poi l'altra lampada.
      const at = clock - 0.4;
      const answering = REPLY.some((beat) => at >= beat.from && at < beat.to);
      if (answering !== view.farLit) view.setFar(answering);
      if (answering) tick(FAR_NOTE, delta);
      if (clock >= SHOW_WON) {
        view.setFar(true);
        const words = run.items.join(single ? ', ' : ' ');
        finish(true, t(single ? 'mg-morse.won.letters' : 'mg-morse.won.words', { words }));
      }
    }
    view.setLamp(sounding);
    if (sounding) tick(NOTE, delta);
    view.draw(delta);
  }

  function tick(hz: number, delta: number): void {
    buzz -= delta;
    if (buzz > 0) return;
    context.tone(hz, 0.1);
    buzz = BUZZ;
  }

  return {
    view,
    spot(gesture) {
      trying = true;
      // Nella prova si ripete una lettera fatta di un tocco breve e di uno lungo, poi il suo rovescio.
      if (phase === 'start') run.items = ['A', 'N', 'A', 'N'];
      return gesture === 'watch' ? view.lampSpot() : view.keySpot();
    },
    update(delta: number) {
      fit();
      step(delta);
    },
    after(delta: number) {
      const result = host.closest('.mg')?.querySelector<HTMLElement>('.mg-result');
      fit(state(run) === 'won' ? view.answered : view.strips, result ?? undefined);
      view.setLamp(false);
      view.draw(delta);
    },
    dispose() {
      host.removeEventListener('pointerdown', touched);
      host.removeEventListener('pointerup', up);
      host.removeEventListener('pointercancel', cancel);
      host.removeEventListener('contextmenu', menu);
      host.removeEventListener('keydown', pressed);
      window.removeEventListener('keyup', raised);
      window.removeEventListener('blur', left);
      view.dispose();
    },
  };
};

export default create;
