// L'eco: si punta la tromba, si manda il suono, si legge quanto tarda il ritorno e si avanza fino alla
// porta. Frecce e Spazio, oppure i quattro punti intorno al carrellino, col mouse o col dito.

import type { Vector3 } from 'three';
import { keepInView } from '../../world/campus/stage';
import { key as button, make } from '../shell/dom';
import type { ShellContext, ShellFactory } from '../shell/types';
import './echo.css';
import { advance, nextMove, ping, startRun, turn, type Bump, type Echo, type Kind } from './logic';
import { createEchoView } from './view';

/** Secondi per guardare la stanza accesa prima del risultato. */
const REST = 1.5;
/** Quanto distano dal carrellino i punti da toccare, in pixel. */
const REACH = 54;
/** La nota del ritorno: le cose piccole e morbide rispondono corte. */
const NOTE: Record<Kind, [hz: number, seconds: number]> = {
  wall: [640, 0.14],
  box: [640, 0.14],
  post: [960, 0.05],
  curtain: [330, 0.05],
};

const create: ShellFactory = (context: ShellContext) => {
  const { host, canvas, t, level } = context;
  const finger = matchMedia('(pointer: coarse)').matches;
  const run = startRun(level, context.seed);
  const view = createEchoView(context, run);
  const how = t(finger ? 'mg-eco.touch-ping' : 'mg-eco.key-ping');

  const point = (label: string, id: string, sign: string, act: () => void) => {
    const node = button(sign, id, act, 'eco-point');
    node.setAttribute('aria-label', label);
    node.tabIndex = -1;
    return node;
  };
  const left = point(t('mg-eco.left'), 'eco-left', '↺', () => steer(-1));
  const right = point(t('mg-eco.right'), 'eco-right', '↻', () => steer(1));
  const horn = point(t('mg-eco.sound'), 'eco-sound', '', () => sound());
  horn.classList.add('eco-horn');
  const ahead = point(t('mg-eco.ahead'), 'eco-ahead', '➤', () => go());
  const count = make('p', 'eco-count');
  // Ciò che si vede sulla riga, per chi lo ascolta.
  const heard = make('p', 'eco-sr');
  heard.setAttribute('aria-live', 'polite');
  host.append(ahead, left, right, horn, count, heard);

  let rest = 0;
  let over = false;
  let line = '';

  function counter(): void {
    const { sounds, bumps } = run.level;
    const parts = [
      sounds === Infinity
        ? t('mg-eco.sounds', { n: run.sounds })
        : t('mg-eco.sounds-of', { n: run.sounds, max: sounds }),
    ];
    if (bumps !== Infinity) parts.push(t('mg-eco.bumps', { n: Math.min(run.bumps, bumps), max: bumps }));
    count.textContent = parts.join('\n');
  }

  const ready = () => run.status === 'on' && !view.busy;

  function steer(by: 1 | -1): void {
    host.focus();
    if (!ready()) return;
    turn(run, by);
    view.moved();
    context.tone(220, 0.05);
    context.hint(how);
  }

  function sound(): void {
    host.focus();
    if (!ready() || view.listening) return;
    const sent = ping(run);
    if (!sent) return context.hint(t('mg-eco.out'));
    view.send(sent);
    context.tone(780, 0.12);
    context.hint(t('how.l-eco.now'));
    const [first, second] = sent.echoes;
    heard.textContent = second
      ? t('mg-eco.back-two', { n: first!.distance, m: second.distance })
      : t('mg-eco.back', { n: first!.distance });
    counter();
  }

  /** Perché è andata male: che cosa si era letto e che cosa c'era. */
  function why({ kind, misread }: Bump): string {
    if (!misread) return t('mg-eco.lost.blind');
    if (!misread.was) return t('mg-eco.lost.near');
    const reason = kind === 'wall' ? 'box' : kind;
    const said = t(`mg-eco.n.${misread.said}`);
    return t(`mg-eco.lost.${reason}`, { said, was: t(`mg-eco.was.${misread.was}`) });
  }

  function go(): void {
    host.focus();
    if (!ready()) return;
    const bumped = advance(run);
    view.moved();
    const at = view.anchor(0).toArray();
    if (bumped) {
      view.bump(bumped.x, bumped.y);
      const lost = run.status !== 'on';
      context.feedback('error', lost ? 0.8 : 0.35, at);
      line = why(bumped);
      context.hint(lost ? line : t('mg-eco.bump'));
    } else if (run.status === 'won') {
      context.feedback('success', 1, at);
      line = t(`mg-eco.won.${level + 1}`);
      context.hint(t('mg-eco.open'));
    } else {
      context.feedback('touch', 0.15, at);
      context.hint(run.sounds >= run.level.sounds ? t('mg-eco.out') : how);
    }
    counter();
  }

  const arrived = (echo: Echo) => context.tone(...NOTE[echo.kind]);

  /** Un punto della scena diventa un punto del riquadro. */
  function onHost(at: Vector3): [number, number] {
    at.project(view.view.camera);
    const box = canvas.getBoundingClientRect();
    const frame = host.getBoundingClientRect();
    return [
      box.left - frame.left + ((at.x + 1) / 2) * box.width,
      box.top - frame.top + ((1 - at.y) / 2) * box.height,
    ];
  }

  function place(node: HTMLElement, x: number, y: number): void {
    node.style.translate = `${Math.round(x)}px ${Math.round(y)}px`;
  }

  /** I punti da toccare seguono il carrellino, ognuno dalla sua parte. */
  function controls(): void {
    const on = run.status === 'on';
    left.hidden = right.hidden = horn.hidden = ahead.hidden = !on;
    if (!on) return;
    const [x, y] = onHost(view.anchor(0));
    place(horn, x, y);
    horn.classList.toggle('eco-spent', run.sounds >= run.level.sounds);
    const sides = [
      [left, 3],
      [right, 1],
      [ahead, 'ahead'],
    ] as const;
    const towards = (side: 1 | 3 | 'ahead') => {
      const [u, v] = onHost(view.anchor(side));
      return Math.atan2(v - y, u - x);
    };
    // In fondo al riquadro non c'è posto: quel punto passa dietro al carrellino, dove non ce n'è nessuno.
    const floor = host.clientHeight - 24;
    const back = towards('ahead') + Math.PI;
    for (const [node, side] of sides) {
      const own = towards(side);
      const angle = y + Math.sin(own) * REACH > floor ? back : own;
      place(node, x + Math.cos(angle) * REACH, Math.min(floor, y + Math.sin(angle) * REACH));
      if (node === ahead) node.style.rotate = `${own}rad`;
    }
  }

  const KEYS: Record<string, () => void> = {
    ArrowLeft: () => steer(-1),
    ArrowRight: () => steer(1),
    ArrowUp: go,
    Space: sound,
  };
  const keyDown = (event: KeyboardEvent) => {
    const act = KEYS[event.code];
    if (!act) return;
    event.preventDefault();
    // Un tasto tenuto giù conta una volta.
    if (!event.repeat) act();
  };
  host.addEventListener('keydown', keyDown);
  counter();

  function draw(delta: number): void {
    keepInView(view.view.camera, canvas, host, view.subject);
    view.update(delta, arrived);
    controls();
  }

  return {
    view: view.view,
    spot(gesture) {
      if (gesture !== 'click' || run.status !== 'on') return null;
      return { left, right, ping: horn, ahead }[nextMove(run)];
    },
    update(delta: number) {
      draw(delta);
      if (over || run.status === 'on') return;
      rest += delta;
      if (rest < REST) return;
      over = true;
      context.finish({ won: run.status === 'won', score: Math.max(1, run.sounds), line });
    },
    after: draw,
    dispose() {
      host.removeEventListener('keydown', keyDown);
      view.dispose();
    },
  };
};

export default create;
