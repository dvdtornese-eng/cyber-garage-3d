// «Servi chi aspetta: mentre una macchina lavora, falne partire un'altra.»

import * as THREE from 'three';
import { make } from '../shell/dom';
import { seeded } from '../shell/random';
import type { ShellFactory } from '../shell/types';
import { KINDS, LEVELS, TIMES, failed, open, openBar, over, press, step, wanting, type Event } from './logic';
import { createBarScene, type Flight, type Tray } from './scene';
import './view.css';

const create: ShellFactory = (context) => {
  const { host, canvas, t, sound, tone, hint, finish } = context;
  const level = LEVELS[context.level]!;
  const bar = openBar(level, seeded(context.seed));
  const scene = createBarScene(context, level);

  const counter = make('p', 'bc-count');
  host.append(counter);
  host.classList.add('bc-surface');

  const trays: (Tray | null)[] = [null, null, null];
  const flights: (Flight & { done: boolean })[] = [];
  let phase: 'play' | 'won' | 'lost' | 'end' = 'play';
  let clock = 0;
  let time = 0;
  let seconds = 0;
  let chosen = -1;
  let lid = 0;
  let advised = false;
  let finger = false;
  const pointer = new THREE.Vector2();
  const spotAt = new THREE.Vector3();

  function write(): void {
    const values = { n: bar.served, all: level.guests, s: Math.floor(seconds) };
    const text = t('mg-bar.count', values);
    if (counter.textContent !== text) counter.textContent = text;
    // Per chi prova il gioco senza guardarlo.
    counter.dataset.phase = phase;
    counter.dataset.chosen = String(chosen);
    counter.dataset.posts = bar.posts.map(({ state }) => state).join(' ');
    counter.dataset.open = KINDS.map((_, kind) => open(bar, kind)).join(' ');
  }

  const tell = (event: Event): void => {
    if (event.kind === 'ready') {
      tone([0, 659, 784, 988][event.post]!, 0.16);
      if (event.post === 3) sound('door');
      if (context.level < 2) hint(t(`mg-bar.ready.${event.post}`));
    } else if (event.kind === 'burnt') {
      sound('try-again');
      hint(t('mg-bar.burnt'));
    } else if (event.kind === 'arrive') {
      const { who, seat, wants } = event.guest;
      trays[seat] = { who, wants, here: wants.map(() => false), left: 1, taken: 0, grown: 0 };
      scene.guests.arrive(who, seat);
      sound('footstep');
    } else if (event.kind === 'leave') {
      const { who, seat } = event.guest;
      trays[seat]!.taken = 0.01;
      trays[seat]!.here.fill(false);
      scene.guests.leave(who, false);
      sound('try-again');
      hint(t(bar.gone > level.lost ? 'mg-bar.lost' : 'mg-bar.left'));
    }
  };

  function act(kind: number): void {
    if (phase !== 'play' || kind < 0) return;
    const done = press(bar, kind);
    if (kind === 0 && done.kind === 'serve') lid = 1;
    if (done.kind === 'start') {
      sound('part-place');
      if (open(bar, kind) && TIMES[kind]! > 3 && context.level < 4) hint(t('mg-bar.meanwhile'));
    } else if (done.kind === 'clear') {
      sound('part-pick');
      hint(t('mg-bar.clean'));
    } else if (done.kind === 'busy') {
      tone(220, 0.06);
      hint(t('mg-bar.busy'));
    } else if (done.kind === 'nobody') {
      tone(220, 0.06);
      hint(t(`mg-bar.nobody.${kind}`));
    } else if (done.kind === 'serve') {
      sound('part-pick');
      flights.push({ kind, seat: done.guest.seat, slot: done.slot, fly: 1, done: done.done });
    }
    write();
  }
  /** Una cosa è arrivata sulla mensola: se era l'ultima, la persona ringrazia e va. */
  function landed({ seat, slot, done }: (typeof flights)[number]): void {
    const tray = trays[seat];
    if (!tray) return;
    tray.here[slot] = true;
    sound('part-place');
    if (!done) return;
    tray.taken = 0.01;
    scene.guests.leave(tray.who, true);
    tone(784, 0.1);
    sound('led-on');
    hint(t(over(bar) ? 'mg-bar.done' : `mg-bar.thanks.${(tray.who % 3) + 1}`));
  }

  const locate = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    );
    return phase === 'play' ? scene.pick(pointer) : -1;
  };
  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return;
    chosen = locate(event);
    host.style.cursor = chosen >= 0 ? 'pointer' : '';
  };
  const onPointerDown = (event: PointerEvent) => {
    const hit = locate(event);
    if (hit < 0) return;
    event.preventDefault();
    host.focus({ preventScroll: true });
    chosen = hit;
    finger = event.pointerType !== 'mouse';
    act(hit);
  };
  const onPointerUp = () => {
    if (finger) chosen = -1;
    finger = false;
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const side = event.code === 'ArrowRight' ? 1 : event.code === 'ArrowLeft' ? -1 : 0;
    if (!side && event.code !== 'Space' && event.code !== 'Enter') return;
    event.preventDefault();
    if (phase !== 'play') return;
    if (side) {
      const { kinds } = level;
      const from = kinds.indexOf(chosen);
      chosen = kinds[from < 0 ? 0 : (from + side + kinds.length) % kinds.length]!;
      tone(520, 0.03);
      write();
    } else if (!event.repeat) act(chosen);
  };
  host.addEventListener('pointerdown', onPointerDown);
  host.addEventListener('pointermove', onPointerMove);
  host.addEventListener('pointerup', onPointerUp);
  host.addEventListener('pointercancel', onPointerUp);
  host.addEventListener('keydown', onKeyDown);

  const now = { posts: bar.posts, trays, flights, chosen: -1, lid: 0, delta: 0, time: 0 };
  function animate(delta: number): void {
    time += delta;
    lid = Math.max(0, lid - delta * 2.4);
    for (let i = flights.length - 1; i >= 0; i--) {
      const one = flights[i]!;
      one.fly = Math.max(0, one.fly - delta * 2.1);
      if (one.fly) continue;
      flights.splice(i, 1);
      landed(one);
    }
    trays.forEach((tray, seat) => {
      if (!tray) return;
      if (tray.taken) {
        tray.taken = Math.min(1, tray.taken + delta * 1.7);
        if (tray.taken === 1) trays[seat] = null;
        return;
      }
      if (scene.guests.here(tray.who)) tray.grown = Math.min(1, tray.grown + delta * 4);
      const guest = bar.guests.find((one) => one.seat === seat);
      if (guest && level.patience) tray.left = Math.max(0, 1 - guest.waited / level.patience);
    });
    Object.assign(now, { chosen, lid, delta, time });
    scene.fit();
    scene.pose(now);
  }

  write();
  animate(0.016);

  return {
    view: { scene: scene.scene, camera: scene.camera },
    spot(gesture) {
      const guest = bar.guests[0];
      if (gesture === 'watch') return scene.ask(guest?.seat ?? 1, spotAt);
      // Prima ciò che è pronto e qualcuno aspetta, poi ciò che si può far partire.
      const able = (kind: number, state: string) => bar.posts[kind]!.state === state && wanting(bar, kind);
      const next =
        KINDS.findIndex((_, kind) => able(kind, 'ready')) + 1 ||
        [3, 1, 2, 0].map((kind) => (able(kind, 'idle') ? kind + 1 : 0)).find(Boolean) ||
        level.kinds[0]! + 1;
      return scene.place(next - 1, spotAt);
    },
    update(delta) {
      if (!advised) {
        advised = true;
        hint(t(`mg-bar.first.${context.level + 1}`));
      }
      clock += delta;
      if (phase === 'play') {
        seconds += delta;
        step(bar, Math.min(delta, 0.1), tell);
        if (failed(bar) || (over(bar) && !flights.length)) {
          phase = failed(bar) ? 'lost' : 'won';
          clock = 0;
          if (phase === 'won') sound('success');
        }
      } else if (phase !== 'end' && clock > 2) {
        const won = phase === 'won';
        phase = 'end';
        finish({
          won,
          score: Math.round(seconds),
          line: won ? t(`mg-bar.line.${context.level + 1}`) : t('mg-bar.retry'),
        });
      }
      animate(delta);
      write();
    },
    after: animate,
    dispose() {
      host.classList.remove('bc-surface');
      host.style.cursor = '';
      host.removeEventListener('pointerdown', onPointerDown);
      host.removeEventListener('pointermove', onPointerMove);
      host.removeEventListener('pointerup', onPointerUp);
      host.removeEventListener('pointercancel', onPointerUp);
      host.removeEventListener('keydown', onKeyDown);
      scene.dispose();
    },
  };
};

export default create;
