// La combinazione: si trascinano i rulli (o rotella, o i due tasti), si tira la leva, si leggono i perni.
// Da tastiera: ← → sceglie il rullo, ↑ ↓ lo gira, Invio (o Spazio) tira la leva.

import './view.css';
import { key, make } from '../shell/dom';
import type { ShellFactory } from '../shell/types';
import { FIGURES, figure } from './figures';
import { combinations, createGame, isOver, pull, turn, why, type Pin, type Row } from './logic';
import { ROLL, createScene, radius, type Box } from './scene';

/** Le misure di progetto della cassetta: la pagina le ingrandisce quanto ci sta. */
const GAP = 12;
const PAD = 14;
const LEVER = 66;
const PINS = 64;
/** Quanto del raggio di un rullo resta in vista fra i due tasti: il resto gira dietro. */
const SEEN = 0.76;
const EDGE = 8;
/** Quanto si guardano i perni prima dell'esito, in secondi. */
const BREATH = 1.2;
/** Quanto si trascina per passare al segno dopo, in pixel. */
const DRAG = 34;

const create: ShellFactory = (context) => {
  const game = createGame(context.level, context.seed, context.calm);
  const { rules } = game;
  const t = (name: string, values?: Record<string, string | number>) => context.t(`mg.combo.${name}`, values);
  const sign = (index: number) => t(`sign.${FIGURES[index]!.name}`);
  const scene = createScene(context, rules, game.wheels);
  const listeners = new AbortController();
  const { signal } = listeners;

  const root = make('div', 'cb');
  const lock = make('div', 'cb-lock');
  const side = make('div', 'cb-side');

  const tray = make('div');
  tray.setAttribute('role', 'img');
  tray.setAttribute('aria-label', t('pins-idle'));
  const indexes = game.wheels.map((_, i) => i);
  const pins = indexes.map(() => make('div'));
  const arrow = (i: number, by: 1 | -1) => {
    const node = key(
      '',
      `combo-${by > 0 ? 'up' : 'down'}-${i}`,
      () => {
        select(i);
        spinBy(i, by);
      },
      'cg-btn cb-turn',
    );
    node.setAttribute('aria-label', t(by > 0 ? 'up' : 'down', { n: i + 1 }));
    return node;
  };
  const ups = indexes.map((i) => arrow(i, 1));
  const downs = indexes.map((i) => arrow(i, -1));
  const rolls = indexes.map((i) => {
    const node = make('div', 'cb-roll');
    node.dataset.roll = String(i);
    node.setAttribute('role', 'spinbutton');
    node.setAttribute('aria-label', t('roll', { n: i + 1 }));
    return node;
  });
  const lever = key(t('lever'), 'combo-lever', () => release(), 'cg-btn cb-lever');
  lever.setAttribute('aria-label', t('pull'));
  lock.append(tray, ...pins, ...rolls, ...ups, ...downs, lever);

  const count = make('div', 'cb-count');
  const total = String(combinations(rules));
  const drum = make('span', 'cb-drum');
  drum.setAttribute('role', 'img');
  drum.setAttribute('aria-label', total);
  for (const digit of total) drum.append(make('b', '', digit));
  const tries = make('span', 'cb-tries');
  count.append(make('span', '', t('count')), drum, tries);
  const strips = make('ol', 'cb-strips');
  const note = make('li', 'cb-note', t('vera'));
  strips.append(note);
  side.append(count, strips);
  root.append(lock, side);
  context.host.append(root);

  let selected = 0;
  let wait = 0;
  let over = false;

  function select(i: number): void {
    selected = i;
    rolls.forEach((node, at) => node.classList.toggle('cb-on', at === i));
  }

  function show(i: number): void {
    const value = game.wheels[i]!;
    rolls[i]!.setAttribute('aria-valuenow', String(value + 1));
    rolls[i]!.setAttribute('aria-valuetext', sign(value));
    rolls[i]!.dataset.sign = String(value);
  }

  const busy = () => over || wait > 0 || isOver(game);

  /** Gira di `by` segni: la scena continua nello stesso verso, senza tornare indietro. */
  function spinBy(i: number, by: number): void {
    if (busy()) return;
    turn(game, i, game.wheels[i]! + by);
    scene.roll(i, Math.round(scene.rollAt(i)) + by);
    scene.nudge(i, by);
    context.tone(620, 0.02);
    show(i);
  }

  function strip({ guess, pins: read }: Row): void {
    note.remove();
    const n = game.rows.length;
    const item = make('li', 'cb-strip');
    const signs = read.map((pin, i) => t('in-row', { sign: sign(guess[i]!), pin: t(`pin.${pin}`) }));
    const many = (pin: Pin) => read.filter((value) => value === pin).length;
    const words = rules.below
      ? t('said-below', { n, list: signs.join('; ') })
      : t('said', {
          n,
          list: guess.map(sign).join(', '),
          up: many(2),
          half: many(1),
          still: many(0),
        });
    item.setAttribute('aria-label', words);
    item.append(make('span', 'cb-number', String(n)));
    const glyph = (pin: Pin) => {
      const node = make('span', 'cb-pin');
      node.dataset.v = String(pin);
      return node;
    };
    if (rules.below)
      guess.forEach((value, i) => {
        const cell = make('span', 'cb-cell');
        cell.append(figure(value), glyph(read[i]!));
        item.append(cell);
      });
    else {
      const left = make('span', 'cb-signs');
      left.append(...guess.map(figure));
      const right = make('span', 'cb-marks');
      right.append(...read.map(glyph));
      item.append(left, right);
    }
    strips.append(item);
    // Le più vecchie lasciano il posto.
    while (strips.scrollHeight > strips.clientHeight && strips.children.length > 1)
      strips.firstChild!.remove();
    tray.setAttribute('aria-label', words);
    if (!isOver(game)) context.hint(words);
  }

  function counter(): void {
    tries.textContent = t(game.tries ? 'tries-of' : 'tries', { n: game.rows.length, max: game.tries });
  }

  function release(): void {
    if (busy()) return;
    const row = pull(game);
    if (!row) return;
    scene.pull();
    scene.pins(row.pins);
    context.tone(190, 0.12);
    counter();
    strip(row);
    if (isOver(game)) {
      context.hint('');
      wait = context.reducedMotion ? 0.3 : BREATH;
    }
  }

  function finish(): void {
    over = true;
    const used = game.rows.length;
    let line: string;
    if (game.won) {
      scene.open();
      context.tone(880, 0.25);
      line = `${t(used === 1 ? 'won-one' : 'won', { used })} ${t('count-all', { time: t(`time.${context.level + 1}`) })}`;
    } else {
      scene.jam();
      context.tone(120, 0.08);
      const reason = why(rules, game.rows);
      line = `${t('locked')} ${
        reason.kind === 'left'
          ? t(reason.count === 1 ? 'why-left-one' : 'why-left', { n: reason.count })
          : t(`why-${reason.kind}`)
      }`;
    }
    context.finish({ won: game.won, score: used, line });
  }

  /** La pagina decide dove sta ogni pezzo; la scena la segue. */
  function layout(): void {
    const { clientWidth: width, clientHeight: height } = lock;
    const { canvas } = context;
    if (!width || !height || !canvas.clientHeight) return;
    const n = rules.rolls;
    const r = radius(rules);
    const casketWide = n * ROLL + (n - 1) * GAP + 2 * PAD;
    const tall = PINS + 2 * SEEN * r + 2 * EDGE;
    // I due tasti sono alti 44 misure, mai meno di 44 px né più di 60: il resto si adatta all'altezza.
    const room = height - 4;
    const byHeight =
      room < tall + 88
        ? (room - 88) / tall
        : Math.min(room / (tall + 88), Math.max(60 / 44, (room - 120) / tall));
    const u = Math.max(0.5, Math.min(1.8, width / (casketWide + LEVER + 12), byHeight));
    const button = Math.max(44, Math.min(60, 44 * u));
    const full = tall * u + 2 * button;
    const top = Math.max(0, (height - full) / 2);
    const left = (width - (casketWide + LEVER) * u) / 2;
    const middle = left + (casketWide * u) / 2;
    const pinsY = top + (EDGE + PINS / 2) * u;
    const upY = top + (EDGE + PINS) * u + button / 2;
    const rollY = upY + button / 2 + SEEN * r * u;
    const downY = rollY + SEEN * r * u + button / 2;
    const column = (i: number) => left + (PAD + ROLL / 2 + i * (ROLL + GAP)) * u;

    const from = lock.getBoundingClientRect();
    const onto = canvas.getBoundingClientRect();
    const place = (node: HTMLElement, x: number, y: number, w: number, h: number): Box => {
      node.style.left = `${x - w / 2}px`;
      node.style.top = `${y - h / 2}px`;
      node.style.width = `${w}px`;
      node.style.height = `${h}px`;
      return { x: x + from.left - onto.left, y: y + from.top - onto.top, w, h };
    };
    const wide = Math.min(ROLL * u, 92);
    const pinX = (i: number) => (rules.below ? column(i) : middle + (i - (n - 1) / 2) * 42 * u);
    const pinBoxes = pins.map((node, i) => place(node, pinX(i), pinsY, 36 * u, 60 * u));
    const trayBox = place(tray, middle, pinsY, pinX(n - 1) - pinX(0) + 56 * u, 66 * u);
    const rollBoxes = rolls.map((node, i) => place(node, column(i), rollY, ROLL * u, 2 * SEEN * r * u));
    ups.forEach((node, i) => place(node, column(i), upY, wide, button));
    downs.forEach((node, i) => place(node, column(i), downY, wide, button));
    const leverX = left + (casketWide + LEVER / 2) * u;
    const leverBox = place(lever, leverX, rollY - 12 * u, Math.max(48, (LEVER - 6) * u), 156 * u);
    const casket = {
      x: middle + from.left - onto.left,
      y: top + full / 2 + from.top - onto.top,
      w: casketWide * u,
      h: full,
    };
    scene.place({
      width: canvas.clientWidth,
      height: canvas.clientHeight,
      unit: u,
      button,
      casket,
      tray: trayBox,
      pins: pinBoxes,
      rolls: rollBoxes,
      lever: leverBox,
    });
    scene.animate(0);
  }
  const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(layout);
  watch?.observe(lock);
  watch?.observe(context.canvas);
  window.addEventListener('resize', layout, { signal });

  context.host.addEventListener(
    'keydown',
    (event) => {
      if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') {
        select((selected + (event.code === 'ArrowLeft' ? rules.rolls - 1 : 1)) % rules.rolls);
      } else if (event.code === 'ArrowUp' || event.code === 'ArrowDown') {
        spinBy(selected, event.code === 'ArrowUp' ? 1 : -1);
      } else if (event.code === 'Enter' || event.code === 'Space') {
        // Sui bottoni i due tasti fanno già il loro.
        if (event.target instanceof HTMLButtonElement) return;
        if (!event.repeat) release();
      } else return;
      event.preventDefault();
    },
    { signal },
  );

  rolls.forEach((node, i) => {
    /** Il dito (o il mouse) che sta girando il rullo. */
    let grab: { pointer: number; y: number; sign: number; at: number } | null = null;
    const steps = (event: PointerEvent) => (grab!.y - event.clientY) / DRAG;
    node.addEventListener(
      'pointerdown',
      (event) => {
        select(i);
        context.host.focus();
        if (busy()) return;
        grab = {
          pointer: event.pointerId,
          y: event.clientY,
          sign: game.wheels[i]!,
          at: Math.round(scene.rollAt(i)),
        };
        node.setPointerCapture(event.pointerId);
      },
      { signal },
    );
    node.addEventListener(
      'pointermove',
      (event) => {
        if (grab?.pointer !== event.pointerId || busy()) return;
        const by = steps(event);
        scene.roll(i, grab.at + by);
        const value = grab.sign + Math.round(by);
        if ((value - game.wheels[i]!) % rules.symbols !== 0) {
          turn(game, i, value);
          context.tone(620, 0.02);
          show(i);
        }
      },
      { signal },
    );
    const drop = () => {
      if (!grab) return;
      scene.roll(i, Math.round(scene.rollAt(i)));
      grab = null;
    };
    node.addEventListener('pointerup', drop, { signal });
    node.addEventListener('pointercancel', drop, { signal });
    node.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        select(i);
        if (event.deltaY) spinBy(i, event.deltaY > 0 ? 1 : -1);
      },
      { signal, passive: false },
    );
  });

  indexes.forEach(show);
  select(0);
  counter();
  layout();

  return {
    view: scene.view,
    update(delta) {
      scene.animate(delta);
      if (wait > 0 && !over) {
        wait -= delta;
        if (wait <= 0) finish();
      }
    },
    after: (delta) => scene.animate(delta),
    spot(gesture) {
      if (gesture === 'drag') return rolls[selected]!;
      if (gesture === 'click') return lever;
      return tray;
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
