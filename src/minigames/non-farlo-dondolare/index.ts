// «Porta il peso sulla cassa e posalo fermo.» Tre casse per livello; non si perde, conta il tempo.

import * as THREE from 'three';
import { make } from '../shell/dom';
import type { ShellFactory } from '../shell/types';
import {
  CRATES,
  LEVELS,
  resume,
  rigAt,
  steadiness,
  STEP,
  step,
  swing,
  target,
  weightX,
  type Drive,
  type Steady,
} from './logic';
import { createSwayScene } from './scene';
import '../anelli-in-volo/sides.css';
import './view.css';

/** Secondi per calare il pezzo prima della cassa dopo. */
const LOWER = 0.9;

const create: ShellFactory = (context) => {
  const { level, calm, reducedMotion, host, canvas, t, sound, hint, finish, tone } = context;
  const rules = LEVELS[level]!;
  const rig = rigAt(rules);
  const view = createSwayScene(context, rules);
  const count = make('p', 'sw-count mg-aside');
  host.classList.add('mg-sides');
  host.append(count);

  let drive: Drive = { to: rig.x };
  let started = false;
  let time = 0;
  let pending = 0;
  let resting = 0;
  let spoken = 0;
  /** Ciò che il conto sta dicendo: si riscrive solo quando cambia. */
  let shownCrate = -1;
  let shownState: Steady | null = null;
  let clock = 0;
  const spotAt = new THREE.Vector3();

  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1));
  const point = new THREE.Vector3();

  const onMove = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      -((event.clientY - box.top) / box.height) * 2 + 1,
    );
    ray.setFromCamera(pointer, view.camera);
    if (!ray.ray.intersectPlane(plane, point)) return;
    drive = { to: point.x };
    started = true;
    resume(rig);
  };
  // Col dito basta toccare il punto: non serve trascinare.
  const onDown = (event: PointerEvent) => {
    if (event.pointerType === 'touch') onMove(event);
  };
  const held = new Set<number>();
  const direction = (event: KeyboardEvent) =>
    event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
  const push = () => {
    drive = { push: held.has(1) === held.has(-1) ? 0 : held.has(1) ? 1 : -1 };
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const way = direction(event);
    if (!way) return;
    event.preventDefault();
    // Un tasto tenuto giù dopo un urto non fa ripartire il carrello: va ripremuto.
    if (event.repeat && rig.stopped) return;
    resume(rig);
    held.add(way);
    started = true;
    push();
  };
  const onKeyUp = (event: KeyboardEvent) => {
    const way = direction(event);
    if (!way) return;
    held.delete(way);
    push();
  };
  const onBlur = () => {
    held.clear();
    push();
  };
  host.addEventListener('pointerdown', onDown);
  host.addEventListener('pointermove', onMove);
  host.addEventListener('keydown', onKeyDown);
  host.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  const tally = () => {
    const state = steadiness(rules, swing(rig, rules));
    if (state !== shownState) count.dataset.swing = shownState = state;
    if (rig.crate === shownCrate) return;
    shownCrate = rig.crate;
    count.textContent = t('mg-sway.count', { n: rig.crate, total: CRATES });
  };
  const prepare = () => {
    view.next(target(rules, rig.crate), rig.crate);
    view.pose(rig.x, rig.angle, swing(rig, rules));
  };

  function finished(): void {
    const seconds = Math.max(1, Math.round(time));
    const line = rig.bumps ? t('mg-sway.line.bumps', { n: rig.bumps }) : t('mg-sway.line');
    finish({ won: true, score: seconds, line });
  }

  prepare();
  tally();
  hint(t('mg-sway.wait'));

  return {
    view: { scene: view.scene, camera: view.camera },
    // Nella prova: la cassa dove andare, poi il peso da guardare.
    spot(gesture) {
      if (rig.crate === CRATES) return null;
      return view.spot(gesture === 'wait' ? 'load' : 'crate', spotAt);
    },
    update(delta) {
      if (!reducedMotion) view.bob((clock += delta));
      if (resting > 0) {
        resting -= delta;
        view.lower(Math.min(1, (LOWER - resting) / (LOWER * 0.6)));
        if (resting > 0) return;
        if (rig.crate === CRATES) return finished();
        // Il pezzo nuovo parte fermo, da dove è stato posato quello di prima.
        rig.angle = rig.spin = rig.v = 0;
        drive = 'to' in drive ? drive : { push: 0 };
        prepare();
        return;
      }
      if (!started) return;
      // Anche a pochi fotogrammi il gioco non va al rallentatore.
      pending += Math.min(delta, 0.2);
      time += Math.min(delta, 0.2);
      while (pending >= STEP) {
        pending -= STEP;
        const event = step(rig, rules, drive, calm);
        if (event.kind === 'bumped') {
          sound('try-again');
          hint(t('mg-sway.gate'));
          spoken = 0;
        } else if (event.kind === 'posed') {
          sound('part-place');
          tone(660, 0.18);
          hint(t('mg-sway.posed', { n: CRATES - rig.crate }));
          resting = LOWER;
          rig.angle = rig.spin = rig.v = 0;
          pending = 0;
          view.pose(target(rules, rig.crate - 1), 0, 0);
          rig.x = target(rules, rig.crate - 1);
          tally();
          return;
        }
      }
      view.pose(rig.x, rig.angle, swing(rig, rules));
      tally();
      // Chi non vede il braccio, o i colori, legge se dondola e da che parte sta la cassa.
      spoken += delta;
      if (spoken > 1.4) {
        spoken = 0;
        const away = target(rules, rig.crate) - weightX(rig, rules);
        if (Math.abs(away) > rules.margin) hint(t(away > 0 ? 'mg-sway.where.right' : 'mg-sway.where.left'));
        else if (swing(rig, rules) >= rules.still) hint(t('mg-sway.swinging'));
        else hint(t('mg-sway.over'));
      }
    },
    dispose() {
      host.removeEventListener('pointerdown', onDown);
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('keydown', onKeyDown);
      host.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      view.dispose();
    },
  };
};

export default create;
