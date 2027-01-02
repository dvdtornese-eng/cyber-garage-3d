// Chi passa?: si legge il cartellino, si guarda l'elenco di oggi e si tira la leva, a destra apre e a
// sinistra ferma. Col mouse o col dito si trascina la manopola; da tastiera frecce destra e sinistra.

import { keepInView } from '../../world/campus/stage';
import { key as button, make } from '../shell/dom';
import type { ShellContext, ShellFactory } from '../shell/types';
import './gate.css';
import { decide, fields, HURRY, LEVELS, makeTurn, startRun, state, type Arrival, type Check } from './logic';
import { nameOf } from './papers';
import { createGateView } from './view';

/** Di quanti pixel si trascina la manopola per arrivare in fondo, e quanto vicino la si può prendere. */
const THROW = 60;
const REACH = 64;

const create: ShellFactory = (context: ShellContext) => {
  const { host, canvas, t, level, calm } = context;
  const finger = matchMedia('(pointer: coarse)').matches;
  const turn = makeTurn(level, context.seed);
  /** La frase sempre in vista: al primo livello si guarda solo il nome. */
  const asking = t(level === 0 ? 'mg-chi.now.first' : 'how.chi-passa.now');
  if (level === 0) context.hint(asking);
  const run = startRun(turn);
  const patience = calm ? 0 : LEVELS[level]!.patience;
  const view = createGateView(context, turn);

  const count = make('p', 'cp-count');
  // I due comandi stanno ai lati della leva, ognuno dalla sua parte.
  const hud = make('div', 'cp-hud');
  hud.append(
    button(t('mg-chi.stop'), 'gate-stop', () => take(false)),
    button(t('mg-chi.open'), 'gate-open', () => take(true)),
  );
  const bubble = make('p', 'cp-bubble', t('mg-chi.hurry'));
  bubble.hidden = true;
  // Ciò che è disegnato sulle carte, per chi lo ascolta.
  const heard = make('p', 'cp-sr');
  heard.setAttribute('aria-live', 'polite');
  host.append(hud, count, bubble, heard);

  let phase: 'in' | 'ask' | 'out' | 'end' = 'in';
  let left = 0;
  let wait = 0;
  let line = '';
  let drag: { id: number; from: number; value: number } | null = null;
  let aim = 0;
  let lean = 0;
  /** Quando la prova ha cominciato a far guardare: prima il cartellino, poi l'elenco. */
  let looking = 0;
  /** Lo spazio per le carte, nelle misure della camera (da -1 a 1). */
  const free = { left: -0.96, right: 0.96, top: 0.72, bottom: -0.68, inner: -0.4, outer: 0.4 };

  const now = (): Arrival => turn.arrivals[Math.min(run.at, turn.arrivals.length - 1)]!;

  function counter(): void {
    const { allowed } = LEVELS[level]!;
    const total = turn.arrivals.length;
    count.textContent =
      t('mg-chi.count', { n: Math.min(run.at + 1, total), total }) +
      (allowed === Infinity ? '' : `\n${t('mg-chi.errors', { n: run.errors, max: allowed })}`);
  }

  function describe(arrival: Arrival): void {
    const room = (id: string) => t(`mg-chi.room.${id}`);
    const shown = fields(level);
    const card = [nameOf(t, arrival.who)];
    if (shown.includes('day')) card.push(t(`mg-chi.day.${arrival.day}`));
    if (shown.includes('room')) card.push(room(arrival.room));
    const rows = turn.list.map((permit) => {
      const row = [nameOf(t, permit.who)];
      if (shown.includes('day')) row.push(t(`mg-chi.day.${turn.day}`));
      if (shown.includes('hour')) row.push(`${permit.from}–${permit.to}`);
      if (shown.includes('room')) row.push(room(permit.room));
      return row.join(' ');
    });
    heard.textContent = [
      t('mg-chi.sr', {
        people: t(arrival.companion === null ? 'mg-chi.sr.one' : 'mg-chi.sr.two'),
        hour: turn.hour,
        day: t(`mg-chi.day.${turn.day}`),
      }),
      `${t('mg-chi.card')}: ${card.join(', ')}.`,
      `${t('mg-chi.list')}: ${rows.join('; ')}.`,
      arrival.hurried ? t('mg-chi.hurry') : '',
    ].join(' ');
  }

  function reason(arrival: Arrival, open: boolean | null, right: boolean, fault: Check | null): string {
    if (right) return t(open ? 'mg-chi.right.in' : 'mg-chi.right.out');
    if (open === null) return t('mg-chi.why.late');
    if (!fault) return t('mg-chi.why.fine');
    const permit = turn.list.find((row) => row.who === arrival.who);
    if (fault === 'hour' && !arrival.hurried)
      return t('mg-chi.why.hour', { from: permit!.from, to: permit!.to });
    if (fault === 'room')
      return t('mg-chi.why.room', {
        allowed: t(`mg-chi.room.${permit!.room}`),
        asked: t(`mg-chi.room.${arrival.room}`),
      });
    return t(fault === 'hour' ? 'mg-chi.why.hurry' : `mg-chi.why.${fault}`);
  }

  /** `open`: a destra o a sinistra; null: il tempo è scaduto. */
  function pull(open: boolean | null): void {
    if (phase !== 'ask') return;
    const arrival = now();
    const { right, fault } = decide(run, open);
    drag = null;
    aim = open === null ? 0 : open ? 1 : -1;
    context.feedback(right ? 'success' : 'error', right ? 0.3 : 0.5);
    line = reason(arrival, open, right, fault);
    context.hint(line);
    if (!right && fault) view.mark(fault);
    // Se il turno si ferma, chi è lì resta lì, con la riga segnata.
    if (state(run) !== 'lost') view.answer(open === true);
    phase = 'out';
    // L'ultimo esito resta in vista un poco di più, prima del risultato.
    wait = right ? (state(run) === 'on' ? 1 : 1.2) : 2.6;
    bubble.hidden = true;
    counter();
    // Il conto mostrato resta quello della persona appena decisa.
    count.textContent = count.textContent.replace(/\d+/, String(run.at));
  }

  /** Dai tasti o dai comandi: la leva si prende e si tira in un colpo solo. */
  function take(open: boolean): void {
    if (phase !== 'ask') return;
    context.feedback('touch', 0.2);
    pull(open);
  }

  function end(): void {
    phase = 'end';
    const won = state(run) === 'won';
    if (won)
      line = t(run.leaked ? 'mg-chi.won.leaked' : 'mg-chi.won', {
        n: run.at,
        in: run.entered,
        out: run.waiting,
        leaked: run.leaked,
      });
    hud.hidden = count.hidden = true;
    context.finish({ won, score: run.best, line });
  }

  /** Dove sta sullo schermo un punto della scena, in pixel della finestra. */
  function client(point: ReturnType<typeof view.knob>): [number, number] {
    view.camera.updateMatrixWorld();
    point.project(view.camera);
    const box = canvas.getBoundingClientRect();
    return [box.left + ((point.x + 1) / 2) * box.width, box.top + ((1 - point.y) / 2) * box.height];
  }

  /** Mette un elemento sopra un punto della scena. */
  function pin(node: HTMLElement, point: ReturnType<typeof view.knob>): void {
    const [x, y] = client(point);
    const frame = host.getBoundingClientRect();
    node.style.left = `${x - frame.left}px`;
    node.style.top = `${Math.max(36, Math.min(frame.height - 24, y - frame.top))}px`;
  }

  /** «Ferma» e «Apri» alla stessa distanza dalla leva, larga quanto la sua targa sullo schermo. */
  function flank(): void {
    const [from] = client(view.foot(-1));
    const [to] = client(view.foot(1));
    hud.style.gap = `${Math.round(to - from + 8)}px`;
    pin(hud, view.foot());
    // Il conto sta a sinistra di «Ferma», su due righe: così non copre né il comando né l'elenco.
    count.style.left = `${parseFloat(hud.style.left) - hud.offsetWidth / 2 - 8}px`;
    count.style.top = hud.style.top;
  }

  const how = () => context.hint(t(finger ? 'mg-chi.pull.touch' : 'mg-chi.pull.mouse'));
  const down = (event: PointerEvent) => {
    if (event.button !== 0 || (event.target instanceof Element && event.target.closest('button'))) return;
    event.preventDefault();
    host.focus();
    if (phase !== 'ask') return;
    const [x, y] = client(view.knob());
    if (Math.hypot(event.clientX - x, event.clientY - y) > REACH) return how();
    host.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, from: event.clientX, value: 0 };
    context.feedback('touch', 0.2);
  };
  const moved = (event: PointerEvent) => {
    if (drag?.id === event.pointerId)
      drag.value = Math.max(-1, Math.min(1, (event.clientX - drag.from) / THROW));
  };
  const up = (event: PointerEvent) => {
    if (drag?.id !== event.pointerId) return;
    moved(event);
    const { value } = drag;
    drag = null;
    if (Math.abs(value) >= 0.6) pull(value > 0);
    else how();
  };
  const cancel = () => (drag = null);
  const pressed = (event: KeyboardEvent) => {
    if (event.code !== 'ArrowLeft' && event.code !== 'ArrowRight') return;
    event.preventDefault();
    // Un tasto tenuto giù conta una volta.
    if (!event.repeat) take(event.code === 'ArrowRight');
  };
  host.addEventListener('pointerdown', down);
  host.addEventListener('pointermove', moved);
  host.addEventListener('pointerup', up);
  host.addEventListener('pointercancel', cancel);
  host.addEventListener('keydown', pressed);
  counter();

  /**
   * Elenco e cartellino stanno nelle due colonne ai lati delle targhette del guscio (e dell'esito): lì
   * possono usare tutta l'altezza, e sul telefono si leggono.
   */
  function measure(): void {
    const root = host.closest('.mg');
    const screen = canvas.getBoundingClientRect();
    const box = root?.getBoundingClientRect();
    if (!root || !box || !screen.height || !box.height) return;
    let inner = box.left + box.width / 2;
    let outer = inner;
    for (const plate of root.querySelectorAll('.mg-bar, .mg-hint, .mg-result')) {
      const { left, right } = plate.getBoundingClientRect();
      inner = Math.min(inner, left);
      outer = Math.max(outer, right);
    }
    // keepInView può aver rimpicciolito l'inquadratura: si torna alle misure di prima.
    const crop = view.camera.view?.enabled ? view.camera.view : null;
    const scale = crop ? crop.height / screen.height : 1;
    const x = (at: number) => (2 * ((crop?.offsetX ?? 0) + (at - screen.left) * scale)) / screen.width - 1;
    const y = (at: number) => 1 - (2 * ((crop?.offsetY ?? 0) + (at - screen.top) * scale)) / screen.height;
    free.left = x(box.left + 6);
    free.right = x(box.right - 6);
    free.top = y(box.top + 4);
    free.bottom = y(box.bottom - 4);
    free.inner = x(inner - 8);
    free.outer = x(outer + 8);
  }

  function animate(delta: number): void {
    view.draw(delta, free, canvas.clientHeight < 450);
    lean += ((drag?.value ?? aim) - lean) * Math.min(1, delta * 14);
    view.tilt(lean);
  }

  return {
    view,
    spot(gesture) {
      if (phase === 'end') return null;
      if (gesture === 'drag') return view.knob();
      if (gesture !== 'watch') return null;
      looking ||= performance.now();
      return performance.now() - looking < 3500 ? view.cardSpot() : view.rowSpot();
    },
    update(delta: number) {
      keepInView(view.camera, canvas, host, view.subject);
      measure();
      animate(delta);
      const arrival = now();
      if (phase === 'in' && view.ready) {
        phase = 'ask';
        left = patience * (arrival.hurried ? HURRY : 1);
        view.patience(patience ? left / patience : 0);
        describe(arrival);
      } else if (phase === 'ask' && patience) {
        left -= delta;
        view.patience(left / patience);
        if (left <= 0) pull(null);
      } else if (phase === 'out') {
        wait -= delta;
        if (wait <= 0 && state(run) !== 'on') end();
        else if (wait <= 0) {
          phase = 'in';
          aim = 0;
          view.present(run.at);
          counter();
          context.hint(asking);
        }
      }
      flank();
      bubble.hidden = !(phase === 'ask' && arrival.hurried);
      if (!bubble.hidden) pin(bubble, view.chestSpot());
    },
    after(delta: number) {
      measure();
      animate(delta);
    },
    dispose() {
      host.removeEventListener('pointerdown', down);
      host.removeEventListener('pointermove', moved);
      host.removeEventListener('pointerup', up);
      host.removeEventListener('pointercancel', cancel);
      host.removeEventListener('keydown', pressed);
      view.dispose();
    },
  };
};

export default create;
