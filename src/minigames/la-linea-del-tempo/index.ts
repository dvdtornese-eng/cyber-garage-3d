// La linea del tempo: foto e foglietti stanno sui posti numerati e si riordinano, trascinando o toccando; poi si
// suona il campanello.
// Da tastiera ← → scelgono, Spazio prende e posa, Invio controlla, ↑ ingrandisce.

import './timeline.css';
import { Vector3 } from 'three';
import { key as button } from '../shell/dom';
import { keepInView } from '../../world/campus/stage';
import type { ShellContext, ShellFactory } from '../shell/types';
import { check, hhmm, LEVELS, moved, puzzle, STEP } from './logic';
import { createView, type Layout } from './view';

/** Quanto si tiene premuto per ingrandire (ms), e di quanto può tremare il dito (px). */
const HOLD = 420;
const SHAKE = 9;
/** Secondi per guardare l'esito, prima del risultato: la fila giusta, o che cosa non andava. */
const REST = { won: 1.2, lost: 1.8 };

const create: ShellFactory = (context: ShellContext) => {
  const { host, t, level, calm } = context;
  const finger = matchMedia('(pointer: coarse)').matches;
  const game = puzzle(level, context.seed);
  const names = Array.from({ length: 9 }, (_, i) => t(`mg-time.thing${i}`));
  const view = createView(game, context, {
    names,
    after: t('mg-time.after'),
    before: t('mg-time.before'),
    first: t('mg-time.first'),
    last: t('mg-time.last'),
  });
  const n = view.n;
  const limit = calm ? 0 : LEVELS[level]!.checks;

  // All'inizio ogni pezzo è su un posto, alla rinfusa.
  let line = [...game.mess];
  let used = 0;
  /** Il pezzo scelto con un tocco o preso con lo Spazio, e dove andrebbe. */
  let held = -1;
  let spotIn = 0;
  let cursor = -1;
  let zoom = -1;
  let drag: Vector3 | null = null;
  let press: { piece: number; x: number; y: number; at: number; moved: boolean } | null = null;
  let timer = 0;
  let over: { won: boolean; line: string } | null = null;
  let rest = 0;
  let done = false;

  host.classList.add('lt-root');
  const bell = button('', 'time-check', () => control(), 'cg-btn cg-btn-primary lt-bell');
  host.append(bell);

  function label(): void {
    bell.textContent = limit ? t('mg-time.check-left', { n: limit - used }) : t('mg-time.check');
  }

  function refresh(): void {
    const lifted = press?.moved ? press.piece : held;
    // Un pezzo solo toccato resta dov'è, un poco sollevato; uno in viaggio lascia il suo posto.
    const carried = !!drag || (held >= 0 && cursor >= 0);
    let shown = line;
    if (carried) {
      // Si apre il posto dove il pezzo andrebbe a finire: fuori dai posti torna al suo.
      let gap = drag ? view.slotAt(drag.x, drag.z) : spotIn;
      if (gap < 0) gap = line.indexOf(lifted);
      shown = moved(line, lifted, gap).map((piece) => (piece === lifted ? -1 : piece));
    }
    const state: Layout = {
      line: shown,
      lifted,
      drag,
      zoom,
      cursor: cursor < 0 ? null : held >= 0 ? { slot: spotIn } : { piece: line[cursor]! },
    };
    view.arrange(state);
    // Con una foto ingrandita il tasto non le sta davanti.
    bell.style.visibility = zoom >= 0 ? 'hidden' : '';
  }

  /** Mette il pezzo al posto `at`: gli altri scorrono. */
  function place(piece: number, at: number): void {
    if (at < 0) return;
    line = moved(line, piece, at);
    view.flag();
    context.hint(t('mg-time.ready'));
  }

  function take(piece: number): void {
    held = piece;
    spotIn = line.indexOf(piece);
    context.feedback('touch', 0.3);
  }

  function control(): void {
    if (done || over) return;
    if (held >= 0) held = -1;
    view.ring();
    used += 1;
    const bad = check(game, line);
    if (!bad) {
      over = { won: true, line: story() };
      bell.hidden = true;
      view.flag();
      context.feedback('success', 1);
      context.hint(t('mg-time.right'));
      return refresh();
    }
    view.flag(bad.x, bad.y, bad.why);
    context.feedback('error', 0.5);
    const why = t(`mg-time.why-${bad.why}`);
    if (limit && used >= limit) {
      over = { won: false, line: why };
      bell.hidden = true;
      context.hint(why);
    } else context.hint(t('mg-time.swap', { why }));
    label();
    refresh();
  }

  /** Il pomeriggio in tre righe, con le ore giuste. */
  function story(): string {
    const told = game.pieces.map((piece, i) => `${hhmm(game.start + i * STEP)} ${names[piece.thing]}`);
    const size = Math.ceil(n / 3);
    const rows = [0, 1, 2].map((r) => told.slice(r * size, (r + 1) * size).join(' · ')).filter(Boolean);
    const wrong = LEVELS[level]!.wrong;
    if (wrong) rows.push(t(wrong > 1 ? 'mg-time.fixed-two' : 'mg-time.fixed'));
    return rows.join('\n');
  }

  const down = (event: PointerEvent) => {
    if (event.button !== 0 || done || over || press) return;
    if (event.target instanceof Element && event.target.closest('button')) return;
    event.preventDefault();
    host.focus({ preventScroll: true });
    cursor = -1;
    const piece = view.pick(event.clientX, event.clientY, context.canvas);
    press = { piece, x: event.clientX, y: event.clientY, at: event.pointerId, moved: false };
    host.setPointerCapture?.(event.pointerId);
    if (piece >= 0)
      timer = window.setTimeout(() => {
        zoom = piece;
        refresh();
      }, HOLD);
    refresh();
  };

  const move = (event: PointerEvent) => {
    if (!press || event.pointerId !== press.at || press.piece < 0) return;
    if (!press.moved) {
      // Da ingrandita serve un movimento deciso. Vale anche sui computer lenti, dove il timer scatta in ritardo.
      const far = zoom >= 0 ? SHAKE * 3 : SHAKE;
      if (Math.hypot(event.clientX - press.x, event.clientY - press.y) < far) return;
      window.clearTimeout(timer);
      zoom = -1;
      press.moved = true;
      held = -1;
      view.flag();
      context.feedback('touch', 0.3);
    }
    const at = view.point(event.clientX, event.clientY, context.canvas);
    if (at) drag = (drag ?? new Vector3()).copy(at);
    refresh();
  };

  const up = (event: PointerEvent) => {
    if (!press || event.pointerId !== press.at) return;
    window.clearTimeout(timer);
    const { piece, moved: carried } = press;
    press = null;
    if (zoom >= 0) zoom = -1;
    else if (event.type === 'pointercancel') drag = null;
    else if (carried) {
      if (drag) place(piece, view.slotAt(drag.x, drag.z));
      drag = null;
    } else tap(event.clientX, event.clientY, piece);
    refresh();
  };

  /** Un tocco: si sceglie una foto, poi il posto. */
  function tap(x: number, y: number, piece: number): void {
    if (held < 0) {
      if (piece >= 0) {
        take(piece);
        context.hint(t(finger ? 'mg-time.where-touch' : 'mg-time.where'));
      } else if (view.onBell(x, y, context.canvas)) control();
      return;
    }
    const chosen = held;
    held = -1;
    if (piece === chosen) return;
    if (view.onBell(x, y, context.canvas)) return control();
    const point = view.point(x, y, context.canvas);
    if (point) place(chosen, piece >= 0 ? line.indexOf(piece) : view.slotAt(point.x, point.z));
  }

  const key = (event: KeyboardEvent) => {
    if (done || over) return;
    // Sul tasto del campanello, Invio e Spazio sono già suoi.
    if (event.target === bell && !event.code.startsWith('Arrow')) return;
    const step = event.code === 'ArrowLeft' ? -1 : event.code === 'ArrowRight' ? 1 : 0;
    if (step) {
      zoom = -1;
      if (held >= 0) {
        if (cursor < 0) cursor = 0;
        else spotIn = (spotIn + step + n) % n;
      } else cursor = cursor < 0 ? 0 : (cursor + step + n) % n;
    } else if (event.code === 'Space') {
      zoom = -1;
      if (held >= 0) {
        const piece = held;
        held = -1;
        place(piece, spotIn);
        cursor = line.indexOf(piece);
      } else if (cursor >= 0) {
        take(line[cursor]!);
        context.hint(t('mg-time.where-keys'));
      } else cursor = 0;
    } else if (event.code === 'ArrowUp' && (cursor >= 0 || held >= 0)) {
      const piece = held >= 0 ? held : line[cursor]!;
      zoom = zoom < 0 ? piece : -1;
    } else if (event.code === 'Enter' || event.code === 'NumpadEnter') control();
    else return;
    event.preventDefault();
    refresh();
  };

  host.addEventListener('pointerdown', down);
  host.addEventListener('pointermove', move);
  host.addEventListener('pointerup', up);
  host.addEventListener('pointercancel', up);
  host.addEventListener('keydown', key);
  label();
  refresh();

  const projected = new Vector3();
  /** Il tasto del campanello sta accanto al campanello vero. */
  function follow(): void {
    const camera = view.view.camera;
    const aside = view.aside;
    projected.copy(view.bell);
    if (aside) projected.z += 0.75;
    else projected.x += 0.45;
    projected.project(camera);
    const canvas = context.canvas.getBoundingClientRect();
    const box = host.getBoundingClientRect();
    const x = canvas.left - box.left + ((projected.x + 1) / 2) * canvas.width;
    const y = canvas.top - box.top + ((1 - projected.y) / 2) * canvas.height;
    const low = Math.round(Math.min(y, box.height - 24));
    bell.style.transform = `translate(${Math.round(x)}px, ${low}px) translate(${aside ? '-50%' : '0'}, -50%)`;
  }

  function animate(delta: number): void {
    const { clientWidth, clientHeight } = context.canvas;
    view.fit(clientWidth, clientHeight, host.clientWidth, host.clientHeight);
    keepInView(view.view.camera, context.canvas, host, view.subject);
    view.update(delta);
    follow();
  }

  return {
    view: view.view,
    spot(gesture) {
      if (done || over) return null;
      if (gesture === 'watch') return view.at(0);
      // Il primo pezzo che non è al suo posto; a fila fatta e giusta, il campanello.
      let first = 0;
      while (first < n && line[first] === first) first++;
      return first < n ? view.at(first) : bell;
    },
    update(delta: number) {
      animate(delta);
      if (!over || done || (rest += delta) < (over.won ? REST.won : REST.lost)) return;
      done = true;
      context.finish({ won: over.won, score: used, line: over.line });
    },
    after: animate,
    dispose() {
      window.clearTimeout(timer);
      host.removeEventListener('pointerdown', down);
      host.removeEventListener('pointermove', move);
      host.removeEventListener('pointerup', up);
      host.removeEventListener('pointercancel', up);
      host.removeEventListener('keydown', key);
      bell.remove();
      view.dispose();
    },
  };
};

export default create;
