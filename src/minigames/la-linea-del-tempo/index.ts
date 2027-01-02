// La linea del tempo: si trascinano (o si toccano) foto e foglietti sulla guida, poi si suona il campanello.
// Da tastiera ← → scelgono, Spazio prende e posa, Invio controlla, ↑ ingrandisce.

import './timeline.css';
import { Vector3 } from 'three';
import { key as button } from '../shell/dom';
import { keepInView } from '../../world/campus/stage';
import type { ShellContext, ShellFactory } from '../shell/types';
import { check, hhmm, LEVELS, puzzle, STEP } from './logic';
import { createView, ROW, type Layout } from './view';

/** Quanto si tiene premuto per ingrandire (ms), e di quanto può tremare il dito (px). */
const HOLD = 420;
const SHAKE = 9;
/** Secondi per guardare che cosa non andava, prima del risultato. */
const REST = 1.8;

const create: ShellFactory = (context: ShellContext) => {
  const { host, t, level, calm } = context;
  const finger = matchMedia('(pointer: coarse)').matches;
  const game = puzzle(level, context.seed);
  const names = Array.from({ length: 9 }, (_, i) => t(`mg-time.thing${i}`));
  const view = createView(game, context, {
    names,
    after: t('mg-time.after'),
    before: t('mg-time.before'),
    guide: t('mg-time.guide'),
  });
  const n = view.n;
  const limit = calm ? 0 : LEVELS[level]!.checks;

  const line: number[] = [];
  let used = 0;
  /** Il pezzo scelto con un tocco o preso con lo Spazio, e dove andrebbe. */
  let held = -1;
  let spotIn = 0;
  let cursor = -1;
  let zoom = -1;
  let drag: Vector3 | null = null;
  let press: { piece: number; x: number; y: number; at: number; moved: boolean } | null = null;
  let timer = 0;
  let over: { line: string } | null = null;
  let rest = 0;
  let done = false;

  host.classList.add('lt-root');
  const bell = button('', 'time-check', () => control(), 'cg-btn cg-btn-primary lt-bell');
  host.append(bell);

  function label(): void {
    bell.textContent = limit ? t('mg-time.check-left', { n: limit - used }) : t('mg-time.check');
  }

  /** La guida senza il pezzo `i`. */
  const without = (i: number) => line.filter((piece) => piece !== i);
  /** Tutti i pezzi in ordine di lettura: prima il tavolo, poi la guida. */
  const reading = () => [...game.mess.filter((i) => !line.includes(i)), ...line];

  function refresh(): void {
    const lifted = press?.moved ? press.piece : held;
    // Un pezzo solo toccato resta dov'è, un poco sollevato; uno in viaggio lascia il suo posto.
    const carried = !!drag || (held >= 0 && cursor >= 0);
    const shown = carried ? without(lifted) : [...line];
    // Si apre il posto dove il pezzo andrebbe a finire.
    let gap = -1;
    if (drag && drag.z > (ROW.mess + ROW.guide) / 2) gap = slotAt(drag.x, shown.length);
    else if (held >= 0 && cursor >= 0) gap = spotIn;
    if (gap >= 0) shown.splice(gap, 0, -1);
    const state: Layout = {
      line: shown,
      lifted,
      drag: drag ?? (held >= 0 && cursor >= 0 ? new Vector3(view.slotX(spotIn), 0, ROW.guide) : null),
      zoom,
      cursor: cursor < 0 ? null : held >= 0 ? { slot: spotIn } : { piece: reading()[cursor]! },
    };
    view.arrange(state);
    // Con una foto ingrandita il tasto non le sta davanti.
    bell.style.visibility = zoom >= 0 ? 'hidden' : '';
  }

  const slotAt = (x: number, most: number) =>
    Math.max(0, Math.min(most, Math.round((x - view.slotX(0)) / (view.slotX(1) - view.slotX(0)))));

  /** Posa il pezzo in un posto della guida, o di nuovo sul tavolo (`at` assente). */
  function place(piece: number, at?: number): void {
    const rest = without(piece);
    if (at !== undefined) rest.splice(Math.min(at, rest.length), 0, piece);
    line.splice(0, line.length, ...rest);
    view.flag();
    if (line.length === n) context.hint(t('mg-time.ready'));
    else context.hint(t('mg-time.left', { n: n - line.length }));
  }

  function take(piece: number): void {
    held = piece;
    const at = line.indexOf(piece);
    spotIn = at >= 0 ? at : line.length;
    context.feedback('touch', 0.3);
  }

  function control(): void {
    if (done || over) return;
    if (held >= 0) held = -1;
    view.ring();
    if (line.length < n) {
      context.tone(240, 0.1);
      context.hint(t('mg-time.incomplete'));
      return refresh();
    }
    used += 1;
    const bad = check(game, line);
    if (!bad) {
      done = true;
      bell.hidden = true;
      view.flag();
      context.feedback('success', 1);
      refresh();
      return context.finish({ won: true, score: used, line: story() });
    }
    view.flag(bad.x, bad.y, bad.why);
    context.feedback('error', 0.5);
    const why = t(`mg-time.why-${bad.why}`);
    if (limit && used >= limit) {
      over = { line: why };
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
    const { piece, moved } = press;
    press = null;
    if (zoom >= 0) zoom = -1;
    else if (event.type === 'pointercancel') drag = null;
    else if (moved) {
      const onGuide = drag && drag.z > (ROW.mess + ROW.guide) / 2;
      place(piece, onGuide ? slotAt(drag!.x, without(piece).length) : undefined);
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
    if (!point) return;
    if (point.z > (ROW.mess + ROW.guide) / 2)
      place(chosen, slotAt(piece >= 0 ? view.at(piece).x : point.x, without(chosen).length));
    else if (piece >= 0) take(piece);
    else place(chosen);
  }

  const key = (event: KeyboardEvent) => {
    if (done || over) return;
    // Sul tasto del campanello, Invio e Spazio sono già suoi.
    if (event.target === bell && !event.code.startsWith('Arrow')) return;
    const step = event.code === 'ArrowLeft' ? -1 : event.code === 'ArrowRight' ? 1 : 0;
    if (step) {
      zoom = -1;
      if (held >= 0) {
        const most = without(held).length;
        if (cursor < 0) cursor = 0;
        else spotIn = (spotIn + step + most + 1) % (most + 1);
      } else cursor = cursor < 0 ? 0 : (cursor + step + n) % n;
    } else if (event.code === 'Space') {
      zoom = -1;
      if (held >= 0) {
        const piece = held;
        held = -1;
        place(piece, spotIn);
        cursor = reading().indexOf(piece);
      } else if (cursor >= 0) {
        take(reading()[cursor]!);
        context.hint(t('mg-time.where-keys'));
      } else cursor = 0;
    } else if (event.code === 'ArrowUp' && (cursor >= 0 || held >= 0)) {
      const piece = held >= 0 ? held : reading()[cursor]!;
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
      if (done) return null;
      if (gesture === 'watch') return view.at(0);
      // Il primo pezzo che non è al suo posto; a fila fatta e giusta, il campanello.
      let first = 0;
      while (first < n && line[first] === first) first++;
      return first < n ? view.at(first) : bell;
    },
    update(delta: number) {
      animate(delta);
      if (!over || done || (rest += delta) < REST) return;
      done = true;
      context.finish({ won: false, score: used, line: over.line });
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
