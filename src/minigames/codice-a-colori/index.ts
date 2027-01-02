// «I colori sono cifre: leggi il biglietto e prendi dal nastro il componente giusto.»

import * as THREE from 'three';
import { make } from '../shell/dom';
import { seeded } from '../shell/random';
import type { ShellFactory } from '../shell/types';
import {
  EDGE,
  GAP,
  LEVELS,
  MANY,
  bandsOf,
  nextPart,
  nextWanted,
  same,
  spell,
  startFeed,
  worth,
} from './logic';
import { createReelScene, type Slot, type Taken } from './scene';
import './view.css';

/** Oltre questo punto un componente sta sotto il cofano. */
const SEEN = 1.06;
/** Dopo quanti secondi senza prendere niente arriva un aiuto. */
const PATIENCE = 16;

const create: ShellFactory = (context) => {
  const { host, canvas, t, sound, tone, hint, finish } = context;
  const level = LEVELS[context.level]!;
  const feed = startFeed(level, seeded(context.seed));
  const scene = createReelScene(context, level);

  const counter = make('p', 'cc-count');
  const reading = make('p', 'cc-reading');
  reading.setAttribute('aria-live', 'polite');
  reading.hidden = true;
  host.append(counter, reading);
  host.classList.add('cc-surface');

  const slots: Slot[] = Array.from({ length: MANY }, (_, i) => ({
    x: EDGE - i * GAP,
    part: nextPart(feed),
    shake: 0,
  }));
  const taken: Taken[] = [];
  let phase: 'play' | 'won' | 'lost' | 'end' = 'play';
  let clock = 0;
  let time = 0;
  let seconds = 0;
  let idle = 0;
  let slips = 0;
  let scroll = 0;
  let pace = 1;
  let chosen = -1;
  let flip = 0;
  let party = 0;
  let advised = false;
  let keys = false;
  let said = '';
  const pointer = new THREE.Vector2();
  const spotAt = new THREE.Vector3();

  const color = (digit: number) => t(`mg-code.color.${digit}`);
  const inside = (slot: Slot) => slot.part !== null && Math.abs(slot.x) < SEEN;
  function write(): void {
    const values = { s: Math.floor(seconds), n: slips, max: level.slips };
    const text = t(level.slips > 20 ? 'mg-code.time' : 'mg-code.count', values);
    if (counter.textContent !== text) counter.textContent = text;
    // Per chi prova il gioco senza guardarlo.
    counter.dataset.phase = phase;
    counter.dataset.got = String(taken.length);
    counter.dataset.wanted = String(worth(feed.wanted));
    counter.dataset.chosen = chosen >= 0 && slots[chosen]!.part ? String(worth(slots[chosen]!.part!)) : '';
  }
  /** I colori di quello scelto, a parole: serve a chi certi colori li confonde. */
  function read(): void {
    const part = chosen >= 0 ? slots[chosen]!.part : null;
    const text = part ? bandsOf(part, level).map(color).join(' · ') : '';
    if (text === said) return;
    said = reading.textContent = text;
    reading.hidden = !text;
  }

  /** Che cosa non va in quello preso: lo si dice sempre, così uno sbaglio insegna. */
  function wrong(slot: Slot): void {
    const part = slot.part!;
    const { wanted } = feed;
    const swapped = (part.digits % 10) * 10 + Math.floor(part.digits / 10) === wanted.digits;
    const why =
      part.digits === wanted.digits ? 'zeros' : swapped && part.zeros === wanted.zeros ? 'swapped' : 'other';
    slot.shake = 1;
    slips += 1;
    sound('try-again');
    hint(t(`mg-code.wrong.${why}`, { n: spell(worth(part)) }));
    if (slips <= level.slips) return;
    phase = 'lost';
    clock = 0;
    hint(t('mg-code.lost'));
  }

  function take(i: number): void {
    const slot = slots[i];
    if (phase !== 'play' || !slot || !inside(slot)) return;
    idle = 0;
    if (!same(slot.part!, feed.wanted)) wrong(slot);
    else {
      taken.push({ part: slot.part!, x: slot.x, fly: 1 });
      slot.part = null;
      chosen = -1;
      sound('part-pick');
      tone(392 * 2 ** ((taken.length * 2) / 12), 0.12);
      if (taken.length >= level.goal) {
        phase = 'won';
        clock = 0;
        sound('success');
        hint(t('mg-code.done'));
      } else {
        nextWanted(
          feed,
          slots.flatMap((one) => (one.part && one.x < 0.7 && one.x > -SEEN ? [one.part] : [])),
        );
        scene.write(feed.wanted);
        flip = 1;
        hint(t('mg-code.right', { n: spell(worth(feed.wanted)) }));
      }
    }
    write();
    read();
  }

  const locate = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    );
    return phase === 'play' ? scene.pick(pointer, slots) : -1;
  };
  let hovering = false;
  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return;
    chosen = locate(event);
    hovering = true;
    keys = false;
    host.style.cursor = chosen >= 0 ? 'pointer' : '';
  };
  const onPointerDown = (event: PointerEvent) => {
    const hit = locate(event);
    keys = false;
    if (hit < 0) return;
    event.preventDefault();
    host.focus({ preventScroll: true });
    chosen = hit;
    take(hit);
  };
  /** Il vicino di quello scelto, verso destra o verso sinistra. */
  function step(side: number): void {
    const from = chosen >= 0 ? slots[chosen]!.x : 0;
    let best = Infinity;
    let found = chosen;
    slots.forEach((slot, i) => {
      const far = (slot.x - from) * side;
      if (!inside(slot) || i === chosen || far <= 0 || far >= best) return;
      best = far;
      found = i;
    });
    chosen = found;
    tone(520, 0.03);
  }
  const onKeyDown = (event: KeyboardEvent) => {
    const side = event.code === 'ArrowRight' ? 1 : event.code === 'ArrowLeft' ? -1 : 0;
    const enter = event.code === 'Space' || event.code === 'Enter';
    if (!side && !enter) return;
    event.preventDefault();
    if (phase !== 'play') return;
    hovering = false;
    keys = true;
    if (side) step(side);
    else if (!event.repeat) take(chosen);
  };
  host.addEventListener('pointerdown', onPointerDown);
  host.addEventListener('pointermove', onPointerMove);
  host.addEventListener('keydown', onKeyDown);

  const now = { slots, taken, scroll: 0, chosen: -1, flip: 0, party: 0, time: 0 };
  function animate(delta: number): void {
    time += delta;
    flip = Math.max(0, flip - delta * 2.6);
    for (const one of taken) {
      const before = one.fly;
      one.fly = Math.max(0, one.fly - delta * 1.9);
      if (before && !one.fly) sound('part-place');
    }
    for (const slot of slots) slot.shake = Math.max(0, slot.shake - delta * 2.4);
    const won = phase === 'won' || (phase === 'end' && taken.length >= level.goal);
    party += ((won ? 1 : 0) - party) * Math.min(1, delta * 3);
    Object.assign(now, { scroll, chosen, flip, party: context.reducedMotion ? 0 : party, time });
    scene.fit();
    scene.pose(now);
  }
  function roll(delta: number): void {
    // A fine livello il nastro rallenta e si ferma.
    pace += ((phase === 'play' ? 1 : 0) - pace) * Math.min(1, delta * 3);
    const way = level.speed * pace * delta;
    scroll += way;
    for (const slot of slots) {
      slot.x += way;
      if (slot.x <= EDGE) continue;
      slot.x -= MANY * GAP;
      slot.part = nextPart(feed);
      slot.shake = 0;
    }
    // Con il mouse fermo il nastro porta sotto il puntatore il componente dopo.
    if (hovering && phase === 'play') chosen = scene.pick(pointer, slots);
    if (chosen >= 0 && !inside(slots[chosen]!)) {
      chosen = -1;
      if (keys) step(-1);
    }
  }

  scene.write(feed.wanted);
  write();
  read();
  animate(0.016);

  return {
    view: { scene: scene.scene, camera: scene.camera },
    spot(gesture) {
      const right = slots.find((slot) => inside(slot) && same(slot.part!, feed.wanted));
      return gesture === 'click' && right ? scene.place(right.x, spotAt) : scene.request(spotAt);
    },
    update(delta) {
      if (!advised) {
        advised = true;
        hint(t(`mg-code.first.${context.level + 1}`));
      }
      roll(Math.min(delta, 0.1));
      animate(delta);
      clock += delta;
      if (phase === 'play') {
        seconds += delta;
        idle += delta;
        if (idle > PATIENCE) {
          idle = 0;
          const [a, b, c] = bandsOf(feed.wanted, level);
          const names = { a: color(a!), b: color(b!), c: c === undefined ? '' : color(c) };
          hint(t(level.zeros ? 'mg-code.help.3' : 'mg-code.help.2', names));
        }
      } else if (phase !== 'end' && clock > 1.9) {
        const won = phase === 'won';
        phase = 'end';
        finish({
          won,
          score: Math.round(seconds),
          line: won ? t(`mg-code.line.${context.level + 1}`) : t('mg-code.retry'),
        });
      }
      write();
      read();
    },
    after: animate,
    dispose() {
      host.classList.remove('cc-surface');
      host.style.cursor = '';
      host.removeEventListener('pointerdown', onPointerDown);
      host.removeEventListener('pointermove', onPointerMove);
      host.removeEventListener('keydown', onKeyDown);
      scene.dispose();
    },
  };
};

export default create;
