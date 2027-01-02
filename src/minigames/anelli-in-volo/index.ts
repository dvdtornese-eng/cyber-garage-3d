// «Passa dentro gli anelli, uno dopo l'altro.» Il mouse indica il punto, oppure le frecce lo spostano.

import * as THREE from 'three';
import { make } from '../shell/dom';
import type { ShellFactory } from '../shell/types';
import { AIM, ALLOWED, createFlight, fly, won } from './logic';
import { createRingScene } from './scene';
import './view.css';

/** Metri al secondo del punto indicato, tenendo premuta una freccia. */
const KEYS = 2.2;
const ARROWS: Readonly<Record<string, readonly [z: number, y: number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
};

const create: ShellFactory = (context) => {
  const { level, calm, host, canvas, t, sound, hint, finish, tone } = context;
  const flight = createFlight(level);
  const view = createRingScene(context, flight);
  const chip = make('p', 'rg-state');
  host.append(chip);

  const aim = { z: flight.z, y: flight.y };
  const held = new Set<string>();
  let pressed = false;
  let seen = 0;
  let done = false;

  function show(): void {
    chip.textContent = t('mg-rings.count', {
      ring: Math.min(flight.next + 1, flight.rings.length),
      rings: flight.rings.length,
      misses: flight.misses,
      allowed: ALLOWED,
    });
  }

  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const plane = new THREE.Plane(new THREE.Vector3(-1, 0, 0));
  const at = new THREE.Vector3();
  /** Il punto sotto il mouse, alla profondità del drone. */
  const point = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      -((event.clientY - box.top) / box.height) * 2 + 1,
    );
    ray.setFromCamera(pointer, view.camera);
    plane.constant = view.reach;
    if (!ray.ray.intersectPlane(plane, at)) return;
    aim.z = Math.max(AIM.z[0], Math.min(AIM.z[1], at.z));
    aim.y = Math.max(AIM.y[0], Math.min(AIM.y[1], at.y));
  };
  const onMove = (event: PointerEvent) => point(event);
  const onDown = (event: PointerEvent) => {
    if (event.button !== 0 || (event.target as Element).closest('button')) return;
    pressed = true;
    point(event);
  };
  const onUp = () => (pressed = false);
  const onKeyDown = (event: KeyboardEvent) => {
    if (!ARROWS[event.key] && event.key !== ' ') return;
    event.preventDefault();
    held.add(event.key);
  };
  const onKeyUp = (event: KeyboardEvent) => held.delete(event.key);
  const onBlur = () => {
    held.clear();
    pressed = false;
  };
  host.addEventListener('pointermove', onMove);
  host.addEventListener('pointerdown', onDown);
  host.addEventListener('keydown', onKeyDown);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  show();
  hint(t(calm ? 'mg-rings.how.calm' : 'mg-rings.how'));

  return {
    view: { scene: view.scene, camera: view.camera },
    // Nella prova: l'anello da passare.
    spot: () => view.ring,
    update(delta) {
      for (const key of held) {
        const [z, y] = ARROWS[key] ?? [0, 0];
        aim.z = Math.max(AIM.z[0], Math.min(AIM.z[1], aim.z + z * KEYS * delta));
        aim.y = Math.max(AIM.y[0], Math.min(AIM.y[1], aim.y + y * KEYS * delta));
      }
      if (!done) fly(flight, aim, delta, !calm || pressed || held.has(' '));
      view.update(delta);
      if (flight.next === seen) return;
      seen = flight.next;
      const hit = flight.last?.why === 'hit';
      tone(hit ? 520 + flight.streak * 40 : 190, hit ? 0.09 : 0.18);
      show();
      if (!flight.over || done) return;
      done = true;
      sound('ui-select');
      const values = { n: flight.hits, rings: flight.rings.length };
      const line = won(flight)
        ? t(flight.misses ? 'mg-rings.line' : 'mg-rings.line.clean', values)
        : t(`mg-rings.lost.${flight.last!.why === 'fast' ? 'fast' : 'late'}`, {
            ordinal: t(`mg-rings.nth.${flight.last!.ring + 1}`),
          });
      finish({ won: won(flight), score: flight.best, line });
    },
    dispose() {
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerdown', onDown);
      host.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      chip.remove();
      view.dispose();
    },
  };
};

export default create;
