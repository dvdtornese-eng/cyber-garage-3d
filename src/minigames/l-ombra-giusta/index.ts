// «Gira l'oggetto finché l'ombra riempie la sagoma.» Trascinare (col mouse o col dito), oppure frecce (con Maiusc a passi piccoli).

import { make } from '../shell/dom';
import type { ShellFactory } from '../shell/types';
import { createJudge, HOLD, LEVELS, settle, solidOf, TILT_MAX, worstAxis, wrap, type Pose } from './logic';
import { buildShape } from './objects';
import { createShadowScene } from './scene';
import '../anelli-in-volo/sides.css';
import './view.css';

/** Gradi per ogni pixel trascinato. */
const DRAG = 0.4;
const STEP = 6;
const SMALL = 2;
/** Dopo tanti secondi senza toccare niente compare il segno. */
export const IDLE = 40;

const create: ShellFactory = (context) => {
  const { level, calm, host, t, sound, hint, finish, tone } = context;
  const rule = LEVELS[level] ?? LEVELS[0]!;
  const parts = buildShape(rule.shape);
  const shape = solidOf(parts);
  const judge = createJudge(rule, calm, shape);
  const view = createShadowScene(context, parts, shape, rule.target);
  const chip = make('p', 'sh-state mg-aside');
  host.classList.add('mg-sides');
  host.append(chip);

  const pose = { ...rule.start };
  let off = judge.off(pose);
  let time = 0;
  let held = 0;
  let idle = 0;
  let over = false;
  let grab: { id: number; x: number; y: number } | null = null;
  /** A livello vinto, la posa esatta verso cui l'oggetto scivola. */
  let goal: Pose | null = null;

  const words = () =>
    t(off <= judge.limit ? 'mg-shadow.in' : off <= judge.limit * 1.5 ? 'mg-shadow.near' : 'mg-shadow.far');

  function say(): void {
    const how = t(rule.axes === 1 ? 'mg-shadow.how.one' : 'mg-shadow.how.two');
    if (idle < IDLE) return hint(how);
    hint(`${how} ${t(`mg-shadow.help.${worstAxis(rule, pose)}`)}`);
  }

  function show(): void {
    const fits = off <= judge.limit;
    chip.textContent = words();
    chip.classList.toggle('sh-in', fits);
    view.pose(pose, fits);
  }

  function turn(yaw: number, tilt: number): void {
    if (over) return;
    pose.yaw = wrap(pose.yaw + yaw);
    if (rule.axes === 2) pose.tilt = Math.max(-TILT_MAX, Math.min(TILT_MAX, pose.tilt + tilt));
    const was = off <= judge.limit;
    off = judge.off(pose);
    if (!was && off <= judge.limit) tone(660, 0.08);
    if (idle >= IDLE) {
      idle = 0;
      view.suggest(null);
      say();
    }
    idle = 0;
    show();
  }

  const onDown = (event: PointerEvent) => {
    if (event.button !== 0 || (event.target as Element).closest('button')) return;
    grab = { id: event.pointerId, x: event.clientX, y: event.clientY };
    try {
      host.setPointerCapture(event.pointerId);
    } catch {
      // Un puntatore finto non si lascia catturare: si trascina lo stesso.
    }
  };
  const onMove = (event: PointerEvent) => {
    if (grab?.id !== event.pointerId) return;
    turn((event.clientX - grab.x) * DRAG, (event.clientY - grab.y) * DRAG);
    grab.x = event.clientX;
    grab.y = event.clientY;
  };
  const onUp = () => (grab = null);
  const onKeyDown = (event: KeyboardEvent) => {
    const step = event.shiftKey ? SMALL : STEP;
    const by = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }[event.key];
    if (!by) return;
    event.preventDefault();
    turn(by[0]!, by[1]!);
  };
  host.addEventListener('pointerdown', onDown);
  host.addEventListener('pointermove', onMove);
  host.addEventListener('pointerup', onUp);
  host.addEventListener('pointercancel', onUp);
  host.addEventListener('keydown', onKeyDown);

  /** Avvicina l'oggetto alla posa esatta: `part` è la parte di strada da fare. */
  function glide(part: number): void {
    if (!goal) return;
    pose.yaw = wrap(pose.yaw + wrap(goal.yaw - pose.yaw) * part);
    pose.tilt += (goal.tilt - pose.tilt) * part;
    view.pose(pose, true);
  }

  show();
  say();

  return {
    view: { scene: view.scene, camera: view.camera },
    spot: (gesture) => (gesture === 'watch' ? view.silhouette : view.object),
    update(delta) {
      if (over) return;
      time += delta;
      if (idle < IDLE && (idle += delta) >= IDLE) {
        view.suggest(worstAxis(rule, pose));
        say();
      }
      held = off <= judge.limit ? held + delta : 0;
      if (held < HOLD) return;
      over = true;
      view.suggest(null);
      goal = settle(rule, pose, judge.off);
      if (context.reducedMotion) glide(1);
      sound('ui-select');
      const seconds = Math.max(1, Math.round(time));
      const line = t(rule.shape === 'bike' ? 'mg-shadow.line.bike' : 'mg-shadow.line', { n: seconds });
      finish({
        won: true,
        score: seconds,
        line: level === 2 ? `${line} ${t('mg-shadow.lesson')}` : line,
      });
    },
    after(delta) {
      glide(Math.min(1, delta * 7));
    },
    dispose() {
      host.removeEventListener('pointerdown', onDown);
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerup', onUp);
      host.removeEventListener('pointercancel', onUp);
      host.removeEventListener('keydown', onKeyDown);
      chip.remove();
      view.dispose();
    },
  };
};

export default create;
