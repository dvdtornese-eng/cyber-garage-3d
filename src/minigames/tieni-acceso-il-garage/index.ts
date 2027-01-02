// Tieni acceso il Garage: si porta il gettone di una mossa sullo sportello (o si tocca la mossa e poi lo
// sportello), poi si abbassa la leva. Da tastiera: 1–4 la mossa, frecce, Invio; Spazio la leva.

import './view.css';
import { make } from '../shell/dom';
import type { ShellFactory } from '../shell/types';
import {
  MOVES,
  SERVICES,
  announced,
  createGame,
  healthy,
  isOver,
  isPlanned,
  place,
  pull,
  score,
  why,
  won,
  type Move,
  type Report,
} from './logic';
import { SPOT, createScene, type Box } from './scene';

/** Quanto ci mette la leva a fare il suo giro, e quanto si guarda il quadro prima dell'esito (secondi). */
const SWING = 0.7;
const END = 1.1;
/** Pixel oltre i quali un gettone si sta trascinando. */
const SLOP = 8;

/** Misure di progetto: la pagina le ingrandisce quanto ci stanno. */
const WIDE = 790;
const TALL = 288;
const DOOR = { w: 122, h: 108 };
const TOKEN = { w: 68, h: 70 };
const LEVER = 96;
/** Aria fra le mosse e il giro, e sotto gli sportelli bassi. */
const GAP = 18;
const LIFT = 14;
/** Dove stanno gli sportelli sul giro, in gradi, in senso orario. */
const ANGLES: Readonly<Record<number, readonly number[]>> = {
  3: [-90, 30, 150],
  4: [-135, -45, 45, 135],
  5: [-90, -18, 54, 126, 198],
};

const create: ShellFactory = (context) => {
  const game = createGame(context.level, context.seed, context.calm);
  const { rules } = game;
  const t = (name: string, values?: Record<string, string | number>) =>
    context.t(`mg.quadro.${name}`, values);
  const services = SERVICES.slice(0, rules.services);
  const name = (i: number) => t(`service.${services[i]}`);
  const scene = createScene(context, services, t('board'));
  const listeners = new AbortController();
  const { signal } = listeners;

  let picked: Move = 'scudo';
  let selected = 0;
  /** La leva sta girando: si aspetta. */
  let swinging = 0;
  let last: Report | null = null;
  let ending = 0;
  let ended = false;
  let over = false;
  let grab: { pointer: number; move: Move; x: number; y: number; dragging: boolean } | null = null;
  /** Il clic che chiude un trascinamento non conta. */
  let swallow = false;

  const root = make('div', 'tg');
  const key = (className: string, id: string) => {
    const node = make('button', className);
    node.type = 'button';
    node.dataset.key = id;
    return node;
  };
  /** Dopo un clic i tasti tornano al quadro: Spazio resta la leva. */
  const back = (event: MouseEvent) => event.detail && context.host.focus({ preventScroll: true });

  const doors = services.map((_, i) => {
    const node = key('tg-door', `door-${i}`);
    node.dataset.door = String(i);
    const coming = make('span', 'tg-coming');
    const plate = make('span', 'tg-plate');
    const state = make('small');
    plate.append(make('strong', '', name(i)), state);
    node.append(coming, plate);
    node.addEventListener(
      'click',
      (event) => {
        select(i);
        drop(i, picked);
        back(event);
      },
      { signal },
    );
    return { node, coming, state };
  });

  const moves = rules.moves.map((move) => {
    const node = key('tg-move', `move-${move}`);
    node.append(make('span', '', t(`move.${move}`)));
    node.addEventListener(
      'click',
      (event) => {
        if (!swallow || event.detail === 0) pick(move);
        back(event);
      },
      { signal },
    );
    node.addEventListener(
      'pointerdown',
      (event) => {
        swallow = false;
        if (busy()) return;
        grab = { pointer: event.pointerId, move, x: event.clientX, y: event.clientY, dragging: false };
        node.setPointerCapture(event.pointerId);
      },
      { signal },
    );
    node.addEventListener('pointermove', drag, { signal });
    node.addEventListener('pointerup', release, { signal });
    node.addEventListener(
      'pointercancel',
      () => {
        grab = null;
        scene.carry(null);
      },
      { signal },
    );
    return node;
  });

  const readout = make('div', 'tg-readout');
  const turn = make('strong');
  const left = make('span', 'tg-left');
  const need = make('span');
  readout.append(turn, left, need);
  need.textContent = t('need', { n: rules.need, max: rules.services });

  const lever = key('tg-lever', 'lever');
  lever.setAttribute('aria-label', t('pull'));
  lever.append(make('span', '', t('lever')));
  lever.addEventListener(
    'click',
    (event) => {
      swing();
      back(event);
    },
    { signal },
  );
  root.append(...doors.map((door) => door.node), ...moves, readout, lever);
  context.host.append(root);

  const busy = () => over || swinging > 0 || isOver(game);

  function paint(fresh = false): void {
    const coming = announced(game);
    const view = game.state.map((state, i) => ({
      state,
      shield: game.shield[i]!,
      copy: game.copy[i]!,
      attack: coming.find((hit) => hit.at === i)?.kind ?? null,
      planned: game.planned.filter((p) => p.at === i).map((p) => p.move),
    }));
    scene.show(view, rules.moves, fresh);
    view.forEach((door, i) => {
      const parts = doors[i]!;
      const attack = door.attack ? t(`attack.${door.attack}`) : '';
      parts.coming.textContent = attack;
      parts.coming.hidden = !attack;
      parts.state.textContent = t(`state.${door.state}`);
      parts.node.dataset.state = String(door.state);
      parts.node.setAttribute(
        'aria-label',
        [
          t('door', { name: name(i), state: t(`state.${door.state}`) }),
          attack && t('door.coming', { attack }),
          door.planned.length
            ? t('door.planned', { list: door.planned.map((m) => t(`move.${m}`)).join(', ') })
            : '',
          door.shield ? t('door.shield') : '',
          door.copy ? t('door.copy') : '',
        ]
          .filter(Boolean)
          .join(' '),
      );
    });
    turn.textContent = t('turn', { n: Math.min(game.turn + 1, rules.turns), max: rules.turns });
    left.textContent = t('left', { n: game.perTurn - game.planned.length, max: game.perTurn });
    moves.forEach((node, i) => node.setAttribute('aria-pressed', String(rules.moves[i] === picked)));
  }

  function select(i: number): void {
    selected = i;
    doors.forEach(({ node }, at) => node.classList.toggle('tg-sel', at === i));
  }

  function pick(move: Move): void {
    if (busy() || !rules.moves.includes(move)) return;
    picked = move;
    scene.aim(move);
    context.hint(t(`tip.${move}`));
    context.sound('part-pick');
    paint();
  }

  function drop(at: number, move: Move): void {
    if (busy()) return;
    const result = place(game, move, at);
    context.hint(t(result === 'no' ? `no.${move}` : result));
    context.sound(result === 'placed' ? 'part-place' : result === 'removed' ? 'part-pick' : 'try-again');
    paint();
  }

  /** Il punto sotto il dito, nelle misure della tela. */
  const onCanvas = (event: PointerEvent) => {
    const box = context.canvas.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };

  function drag(event: PointerEvent): void {
    if (grab?.pointer !== event.pointerId || busy()) return;
    if (!grab.dragging) {
      if (Math.hypot(event.clientX - grab.x, event.clientY - grab.y) < SLOP) return;
      grab.dragging = true;
      pick(grab.move);
    }
    scene.carry({ move: grab.move, ...onCanvas(event) });
  }

  function release(event: PointerEvent): void {
    if (grab?.pointer !== event.pointerId) return;
    const { move, dragging } = grab;
    grab = null;
    scene.carry(null);
    if (!dragging) return;
    swallow = true;
    const onto = document
      .elementsFromPoint(event.clientX, event.clientY)
      .map((node) => node.closest<HTMLElement>('.tg-door'))
      .find(Boolean);
    if (!onto) return;
    const at = Number(onto.dataset.door);
    select(at);
    // Trascinare due volte nello stesso posto non toglie la mossa.
    if (!isPlanned(game, move, at)) drop(at, move);
  }

  function swing(): void {
    if (busy()) return;
    last = pull(game);
    if (!last) return;
    scene.pull();
    context.tone(190, 0.12);
    swinging = context.reducedMotion ? 0.15 : SWING;
  }

  /** Che cosa è successo, in poche parole. */
  function said(report: Report): string {
    const parts = (['stopped', 'off', 'infected', 'restored', 'half'] as const).flatMap((kind) =>
      report[kind].length ? [t(`said.${kind}`, { list: report[kind].map(name).join(', ') })] : [],
    );
    return parts.join(' ') || t('said.quiet');
  }

  function settle(): void {
    const report = last!;
    const hurt = report.off.length + report.infected.length > 0;
    context.sound(hurt ? 'try-again' : 'part-place');
    context.tone(hurt ? 120 : 660, 0.15);
    context.hint(said(report));
    paint(true);
    if (isOver(game)) ending = context.reducedMotion ? 0.3 : END;
  }

  function finish(): void {
    over = true;
    // Il giro si apre in fila, in alto: l'esito sta sotto e non copre niente.
    ended = true;
    layout();
    const good = won(game);
    const n = healthy(game);
    const max = rules.services;
    let line: string;
    if (good) {
      line = `${t('won')} ${t('count', { n, max, left: rules.turns * game.perTurn - game.used })}`;
      if (game.revived >= 3) line += ` ${t('badge')}`;
      // Un livello sì e uno no, una cosa vera in una riga.
      if (context.level % 2 === 0) line += ` ${t(`fact.${context.level / 2}`)}`;
      context.tone(880, 0.25);
    } else {
      const reason = why(game);
      const words =
        reason.kind === 'spread'
          ? t(reason.turns === 1 ? 'why.spread-one' : 'why.spread', {
              name: name(reason.at),
              n: reason.turns,
            })
          : t(`why.${reason.kind}`, { name: name(reason.at) });
      line = `${t('lost', { n, max, need: rules.need })} ${words}`;
    }
    context.finish({ won: good, score: score(game), line });
  }

  /** La pagina decide dove sta ogni pezzo; la scena la segue. */
  function layout(): void {
    const { clientWidth: width, clientHeight: height } = root;
    const { canvas } = context;
    if (!width || !height || !canvas.clientHeight) return;
    const u = Math.max(0.55, Math.min(1.6, width / WIDE, height / TALL));
    const from = root.getBoundingClientRect();
    const onto = canvas.getBoundingClientRect();
    const put = (node: HTMLElement, x: number, y: number, w: number, h: number): Box => {
      node.style.left = `${x - w / 2}px`;
      node.style.top = `${y - h / 2}px`;
      node.style.width = `${w}px`;
      node.style.height = `${h}px`;
      return { x: x + from.left - onto.left, y: y + from.top - onto.top, w, h };
    };
    root.style.setProperty('--u', String(u));
    root.classList.toggle('tg-ended', ended);

    const columns = moves.length > 1 ? 2 : 1;
    const rows = Math.ceil(moves.length / columns);
    const tray = ended
      ? []
      : moves.map((node, i) =>
          put(
            node,
            8 + ((i % columns) + 0.5) * TOKEN.w * u,
            height - 8 - (rows - (Math.floor(i / columns) + 0.5)) * TOKEN.h * u,
            TOKEN.w * u,
            TOKEN.h * u,
          ),
        );

    // Il giro sta fra le mosse e la leva.
    const start = (2 * TOKEN.w + GAP) * u;
    const region = width - start - LEVER * u;
    const angles = ANGLES[rules.services]!.map((a) => (a * Math.PI) / 180);
    const xs = angles.map(Math.cos);
    const ys = angles.map(Math.sin);
    const [lowX, highX] = [Math.min(...xs), Math.max(...xs)];
    const [lowY, highY] = [Math.min(...ys), Math.max(...ys)];
    const rx = Math.min(250 * u, (region - (DOOR.w + 2) * u) / (highX - lowX));
    const ry = Math.min(170 * u, (height - (DOOR.h + LIFT) * u - 8) / (highY - lowY));
    const cx = start + region / 2 - ((lowX + highX) / 2) * rx;
    const cy = height / 2 - ((lowY + highY) / 2) * ry - (LIFT / 2) * u;
    const boxes = doors.map(({ node }, i) =>
      ended
        ? put(node, (width / rules.services) * (i + 0.5), (DOOR.h / 2) * u + 6, DOOR.w * u, DOOR.h * u)
        : put(node, cx + xs[i]! * rx, cy + ys[i]! * ry, DOOR.w * u, DOOR.h * u),
    );
    put(readout, cx, cy, 140 * u, 56 * u);
    const leverBox = put(lever, width - (LEVER / 2) * u, height / 2, 82 * u, 154 * u);
    const board = {
      x: width / 2 + from.left - onto.left,
      y: height / 2 + from.top - onto.top,
      w: width - 4,
      h: height - 4,
    };
    scene.place({
      width: canvas.clientWidth,
      height: canvas.clientHeight,
      unit: u,
      board,
      doors: boxes,
      tray,
      lever: ended ? null : leverBox,
    });
    scene.animate(0);
  }

  // Il nome dell'attacco sta accanto al suo gettone.
  root.style.setProperty('--coin-x', String(SPOT.attack[0]));
  root.style.setProperty('--coin-y', String(-SPOT.attack[1]));

  context.host.addEventListener(
    'keydown',
    (event) => {
      const n = rules.services;
      const button = event.target instanceof HTMLButtonElement;
      if (/^[1-4]$/.test(event.key)) pick(MOVES[Number(event.key) - 1]!);
      else if (/^Arrow/.test(event.key)) {
        if (busy()) return;
        const by = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? n - 1 : 1;
        select((selected + by) % n);
        context.host.focus({ preventScroll: true });
        context.hint(doors[selected]!.node.getAttribute('aria-label')!);
      } else if (event.key === 'Backspace') {
        const planned = game.planned[game.planned.length - 1];
        if (planned) drop(planned.at, planned.move);
      } else if ((event.key === 'Enter' || event.key === ' ') && !button) {
        // Sui bottoni i due tasti fanno già il loro.
        if (!event.repeat) {
          if (event.key === ' ') swing();
          else {
            // Si vede su quale sportello va.
            select(selected);
            drop(selected, picked);
          }
        }
      } else return;
      event.preventDefault();
    },
    { signal },
  );

  const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(layout);
  watch?.observe(root);
  watch?.observe(context.canvas);
  window.addEventListener('resize', layout, { signal });
  paint();
  layout();

  return {
    view: scene.view,
    update(delta) {
      scene.animate(delta);
      if (swinging > 0) {
        swinging -= delta;
        if (swinging <= 0) settle();
      } else if (ending > 0 && !over) {
        ending -= delta;
        if (ending <= 0) finish();
      }
    },
    after: (delta) => scene.animate(delta),
    spot(gesture) {
      const target = announced(game)[0]?.at ?? 0;
      if (gesture === 'click') return lever;
      if (gesture === 'drag' && !grab?.dragging) return moves[0]!;
      return doors[target]!.node;
    },
    dispose() {
      listeners.abort();
      watch?.disconnect();
      root.remove();
      scene.dispose();
    },
  };
};

export default create;
