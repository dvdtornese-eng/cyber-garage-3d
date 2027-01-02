// Il foglio strappato: si trascina, si gira, si volta e si accosta. Da tastiera Tab sceglie, le frecce
// spostano, R gira, F volta e Invio accosta.

import './sheet.css';
import { key as button, make } from '../shell/dom';
import { keepInView } from '../../world/campus/stage';
import type { ShellContext, ShellFactory } from '../shell/types';
import {
  attach,
  complete,
  deal,
  flip,
  lost,
  move,
  part,
  pieceAt,
  raise,
  tidy,
  turn,
  type Attempt,
  type Piece,
  type XY,
} from './logic';
import { createSheetView, SHRED } from './view';

/** Secondi per guardare le due strisce che non tornano, e per leggere il foglio intero. */
const LOOK = 1.2;
const READ = 2.4;
/** Passo delle frecce. */
const NUDGE = 0.22;
const ARROWS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

const create: ShellFactory = (context: ShellContext) => {
  const { host, canvas, t, level, calm } = context;
  /** Col dito le istruzioni non parlano di tasti. */
  const finger = matchMedia('(pointer: coarse)').matches;
  // Telefono di traverso: il riquadro è basso, foglio e piano si adattano.
  const sheet = deal(level, context.seed, host.clientHeight > 0 && host.clientHeight < 300);
  const view = createSheetView(
    sheet,
    { quality: context.quality, environment: context.environment, t },
    context.reducedMotion,
  );
  const { rules } = sheet;

  const count = make('p', 'fs-count');
  count.hidden = calm || !rules.allowed;
  const turning = button(t('mg-foglio.turn'), 'foglio-turn', () => spin(turn), 'cg-btn');
  const flipping = button(t('mg-foglio.flip'), 'foglio-flip', () => spin(flip), 'cg-btn');
  turning.hidden = !rules.turned;
  flipping.hidden = !rules.twoSides;
  const keys = make('div', 'fs-keys');
  keys.append(turning, flipping);
  keys.hidden = true;
  // Con le strisce a metà in mezzo c'è posto: i tasti vanno sotto o sopra; altrimenti di fianco.
  const along = rules.rows > 1;
  keys.classList.toggle('fs-along', along);
  host.append(count, keys);

  /** Il pezzo scelto (il suo gruppo si muove insieme), -1 nessuno. */
  let chosen = -1;
  let drag: { x: number; y: number; at: XY; moved: boolean; twice: boolean } | null = null;
  let tap = { id: -1, time: 0 };
  let wheeled = 0;
  /** Uno sbaglio lasciato un momento in vista. */
  let wrong: { attempt: Extract<Attempt, { result: 'wrong' }>; left: number } | null = null;
  let won = -1;
  let over = false;
  let dirty = true;

  const picked = () => sheet.pieces[chosen];
  const busy = () => over || won >= 0 || wrong !== null;
  const where = (p: Piece) => [p.x, 0, p.y] as const;

  function refresh(): void {
    view.sync(picked()?.group ?? -1);
    count.textContent = t('mg-foglio.count', { n: sheet.mistakes, of: rules.allowed });
    dirty = true;
  }

  function choose(piece: Piece | undefined): void {
    chosen = piece?.id ?? -1;
    if (piece) raise(sheet, piece.group);
    refresh();
  }

  function spin(how: typeof turn): void {
    const piece = picked();
    if (!piece || busy() || !how(sheet, piece.group)) return;
    context.feedback('touch', 0.2, where(piece));
    refresh();
  }

  function join(near: boolean): void {
    const piece = picked();
    if (!piece || busy()) return;
    const attempt = attach(sheet, piece.group, near);
    if (attempt.result === 'none') {
      if (near) context.hint(t(finger ? 'mg-foglio.far.touch' : 'mg-foglio.far'));
    } else if (attempt.result === 'joined') {
      context.feedback('success', complete(sheet) ? 1 : 0.3, where(attempt.a));
      if (complete(sheet)) {
        won = 0;
        chosen = -1;
        tidy(sheet);
        context.hint(t('mg-foglio.done'));
      } else context.hint(t('mg-foglio.joined'));
    } else {
      context.feedback('error', 0.4, where(attempt.a));
      context.hint(t(`mg-foglio.${attempt.why}`));
      wrong = { attempt, left: LOOK };
    }
    refresh();
  }

  /** Il punto del piano sotto il mouse o il dito. */
  function under(event: MouseEvent): XY {
    const box = canvas.getBoundingClientRect();
    return view.pick(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    );
  }

  const down = (event: PointerEvent) => {
    if (event.target instanceof Element && event.target.closest('button')) return;
    event.preventDefault();
    host.focus();
    if (busy()) return;
    const at = under(event);
    const piece = pieceAt(sheet, ...at);
    if (event.button !== 0) {
      if (event.button === 2 && piece) {
        choose(piece);
        spin(turn);
      }
      return;
    }
    const twice = !!piece && tap.id === piece.id && event.timeStamp - tap.time < 350;
    choose(piece);
    if (!piece) return;
    tap = { id: piece.id, time: event.timeStamp };
    drag = { x: event.clientX, y: event.clientY, at, moved: false, twice };
    context.feedback('touch', 0.2, where(piece));
  };
  const slide = (event: PointerEvent) => {
    const piece = picked();
    if (!drag || !piece) return;
    // Un dito che trema non è un trascinamento.
    if (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 7) return;
    drag.moved = true;
    const at = under(event);
    move(sheet, piece.group, at[0] - drag.at[0], at[1] - drag.at[1]);
    drag.at = at;
    dirty = true;
  };
  const up = () => {
    const was = drag;
    drag = null;
    if (!was) return;
    if (was.moved) {
      tap.id = -1;
      join(false);
    } else if (was.twice) {
      tap.id = -1;
      spin(turn);
    }
    dirty = true;
  };
  const wheel = (event: WheelEvent) => {
    event.preventDefault();
    if (drag || event.timeStamp - wheeled < 350) return;
    const piece = pieceAt(sheet, ...under(event));
    if (!piece || busy()) return;
    wheeled = event.timeStamp;
    choose(piece);
    spin(flip);
  };

  /** Tab passa da una striscia (o da un blocco) all'altra; dopo l'ultima il fuoco va ai tasti. */
  function cycle(step: number): boolean {
    const groups = [...new Set(sheet.pieces.map((p) => p.group))];
    const current = picked();
    const next = current ? groups.indexOf(current.group) + step : step > 0 ? 0 : groups.length - 1;
    const piece = sheet.pieces.find((p) => p.group === groups[next]);
    choose(piece);
    if (!piece) return false;
    context.hint(t('mg-foglio.picked', { n: next + 1, of: groups.length }));
    return true;
  }

  const press = (event: KeyboardEvent) => {
    if (event.target !== host) return;
    const arrow = ARROWS[event.code];
    if (event.code === 'Tab') {
      if (!busy() && cycle(event.shiftKey ? -1 : 1)) event.preventDefault();
      return;
    }
    if (arrow) {
      if (busy()) return;
      if (chosen < 0) cycle(1);
      const piece = picked();
      if (piece) move(sheet, piece.group, arrow[0] * NUDGE, arrow[1] * NUDGE);
      dirty = true;
    } else if (event.code === 'KeyR') spin(turn);
    else if (event.code === 'KeyF') spin(flip);
    else if (event.code === 'Enter' && !event.repeat) join(true);
    else return;
    event.preventDefault();
  };
  const menu = (event: Event) => event.preventDefault();

  host.addEventListener('pointerdown', down);
  window.addEventListener('pointermove', slide);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  host.addEventListener('wheel', wheel, { passive: false });
  host.addEventListener('keydown', press);
  host.addEventListener('contextmenu', menu);
  refresh();

  if (level > 0) {
    const mode = finger ? '.touch' : '';
    context.hint(t(rules.twoSides ? `mg-foglio.flip-help${mode}` : `mg-foglio.turn-help${mode}`));
  }

  /** I tasti «Gira» e «Volta» accanto alla striscia scelta, per il dito. */
  let placed = '';
  function placeKeys(): void {
    const piece = picked();
    keys.hidden = !finger || !piece || !!drag || busy() || !rules.turned;
    if (keys.hidden || !piece) {
      placed = '';
      return;
    }
    const spot = `${piece.x} ${piece.y} ${host.clientWidth} ${host.clientHeight} ${view.camera.view?.width}`;
    if (spot === placed) return;
    placed = spot;
    const box = host.getBoundingClientRect();
    const wide = keys.offsetWidth;
    const tall = keys.offsetHeight;
    let left: number;
    let top: number;
    if (along) {
      const [x, y] = screen(piece.x, piece.y + ((piece.y > 0 ? -1 : 1) * sheet.h) / 2);
      left = x - box.left - wide / 2;
      top = y - box.top + (piece.y > 0 ? -tall - 4 : 4);
    } else {
      const [x, y] = screen(piece.x + sheet.w / 2, piece.y);
      left = x - box.left + 4;
      // Contro il bordo destro passano dall'altra parte.
      if (left + wide > box.width) left = screen(piece.x - sheet.w / 2, piece.y)[0] - box.left - wide - 4;
      top = y - box.top - tall / 2;
    }
    keys.style.left = `${Math.max(0, Math.min(box.width - wide, left))}px`;
    keys.style.top = `${Math.max(0, Math.min(box.height - tall, top))}px`;
  }

  /** Un punto del piano diventa un punto della finestra. */
  function screen(x: number, y: number): XY {
    const at = view.at(x, y).project(view.camera);
    const box = canvas.getBoundingClientRect();
    return [box.left + ((at.x + 1) / 2) * box.width, box.top + ((1 - at.y) / 2) * box.height];
  }

  /** Dove stanno i pezzi, leggibile per le prove nel browser. */
  function tell(): void {
    dirty = false;
    host.dataset.pieces = JSON.stringify(
      sheet.pieces.map((p) => [
        p.col,
        p.row,
        +p.foreign,
        p.rot,
        p.face,
        p.group,
        ...screen(p.x, p.y).map(Math.round),
      ]),
    );
  }

  return {
    view,
    spot(gesture) {
      if (gesture === 'click' || busy()) return null;
      const margin = sheet.pieces[0]!;
      let target = margin;
      // Prima il margine, portato a sinistra; poi il pezzo che lo continua.
      const alone = sheet.pieces.every((p) => p === margin || p.group !== margin.group);
      if (gesture === 'drag' && !(alone && margin.x > -1))
        target = sheet.pieces.find((p) => !p.foreign && p.col === 1 && p.group !== margin.group) ?? margin;
      return view.at(target.x, target.y);
    },
    update(delta: number) {
      keepInView(view.camera, canvas, host, view.subject);
      view.draw(delta, drag ? (picked()?.group ?? -1) : -1);
      placeKeys();
      if (dirty) tell();
      if (over) return;
      if (wrong) {
        if ((wrong.left -= delta) > 0) return;
        const { attempt } = wrong;
        if (lost(sheet, calm)) {
          over = true;
          context.finish({ won: false, score: sheet.mistakes, line: t(`mg-foglio.${attempt.why}`) });
          return;
        }
        wrong = null;
        part(sheet, attempt.a.group, attempt.slot);
        refresh();
      }
      if (won < 0) return;
      const before = won;
      won += delta;
      if (before < READ && won >= READ) view.shred();
      if (won < READ + (context.reducedMotion ? 0.8 : SHRED)) return;
      over = true;
      const pieces = t(`mg-foglio.n${rules.cols * rules.rows}`);
      context.finish({ won: true, score: sheet.mistakes, line: t('mg-foglio.won', { n: pieces }) });
    },
    after(delta: number) {
      view.draw(delta, -1);
    },
    dispose() {
      host.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', slide);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      host.removeEventListener('wheel', wheel);
      host.removeEventListener('keydown', press);
      host.removeEventListener('contextmenu', menu);
      view.dispose();
    },
  };
};

export default create;
