// «Porta il peso sulla cassa e posalo fermo.» Tre casse per livello; non si perde, conta il tempo.

import * as THREE from 'three';
import { make } from '../shell/dom';
import type { ShellFactory } from '../shell/types';
import { CRATES, GATE_LIMIT, LEVELS, rigAt, STEP, step, swing, target, weightX, type Drive } from './logic';
import { CLEAR, createSwayScene } from './scene';
import './view.css';

/** Secondi per calare il pezzo prima della cassa dopo. */
const LOWER = 0.9;

const create: ShellFactory = (context) => {
  const { level, calm, host, canvas, t, sound, hint, finish, tone } = context;
  const rules = LEVELS[level]!;
  const rig = rigAt(rules);
  const view = createSwayScene(context, rules);
  const count = make('p', 'sw-count');
  host.append(count);

  let drive: Drive = { to: rig.x };
  let started = false;
  let time = 0;
  let pending = 0;
  let resting = 0;
  let spoken = 0;
  let shown = '';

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
  host.addEventListener('pointermove', onMove);
  host.addEventListener('keydown', onKeyDown);
  host.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  const tally = () => {
    const deg = Math.round(swing(rig, rules));
    const text = t('mg-sway.count', { n: rig.crate, total: CRATES, deg });
    if (text !== shown) count.textContent = shown = text;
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
    update(delta) {
      // Su finestre strette l'inquadratura arretra: il binario si vede tutto.
      const distance = 7.8 * Math.max(1, 1.6 / view.camera.aspect);
      if (distance !== view.camera.position.z) {
        view.camera.position.z = distance;
        view.camera.near = distance - CLEAR;
        view.camera.updateProjectionMatrix();
      }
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
      pending += Math.min(delta, 0.1);
      time += Math.min(delta, 0.1);
      while (pending >= STEP) {
        pending -= STEP;
        const event = step(rig, rules, drive, calm);
        if (event.kind === 'bumped') {
          sound('try-again');
          hint(t('mg-sway.gate', { deg: Math.round(event.swing), max: GATE_LIMIT }));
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
      // Chi non vede il braccio sente quanto oscilla e quanto manca.
      spoken += delta;
      if (spoken > 1.4) {
        spoken = 0;
        const away = Math.abs(weightX(rig, rules) - target(rules, rig.crate));
        const deg = Math.round(swing(rig, rules));
        if (away > rules.margin) hint(t('mg-sway.where', { deg, left: Math.round(away * 100) }));
        else if (deg >= rules.still) hint(t('mg-sway.swinging', { deg, max: rules.still }));
        else hint(t('mg-sway.over'));
      }
    },
    dispose() {
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('keydown', onKeyDown);
      host.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      view.dispose();
    },
  };
};

export default create;
