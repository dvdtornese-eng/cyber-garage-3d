// «Accendi le macchine quando c'è il sole, e arriva a sera con la batteria piena.» Un giorno dura un minuto.

import * as THREE from 'three';
import { make } from '../shell/dom';
import type { ShellFactory } from '../shell/types';
import { balance, dayAt, finished, HOUR, LEVELS, MACHINES, step, toggle, windAt, type Event } from './logic';
import { createTownScene } from './scene';
import './view.css';

const ENDING = 1.6;
/** Ore del plastico per ogni passo della simulazione. */
const TICK = 0.01;
/** Finiti i lavori il giorno corre: resta da guardare se la batteria basta. */
const RUSH = 5;

const create: ShellFactory = (context) => {
  const { level, calm, seed, host, canvas, t, sound, hint, finish, tone } = context;
  const rules = LEVELS[level]!;
  const day = dayAt(rules, seed);
  const view = createTownScene(context, rules);
  view.hang(day);

  const clock = make('p', 'sv-clock');
  const row = make('div', 'sv-row');
  const keys = day.machines.map(({ id }, i) => {
    const button = make('button', 'sv-key');
    button.type = 'button';
    const name = t(`mg-sun.${id}`);
    const bar = make('span', 'sv-bar');
    button.append(make('span', '', name), bar);
    button.addEventListener('click', () => press(i));
    row.append(button);
    return { button, bar, name, state: '', part: -1 };
  });
  host.append(clock, row);

  let time = 0;
  let pending = 0;
  let needle = 0;
  let turned = 0;
  let ending = 0;
  let outcome: Event = 'none';
  let written = '';
  let advised = '';
  let moved = false;
  let hover = -1;

  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const spotAt = new THREE.Vector3();
  const hits: THREE.Intersection[] = [];
  const under = (event: PointerEvent): number => {
    const box = canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      -((event.clientY - box.top) / box.height) * 2 + 1,
    );
    ray.setFromCamera(pointer, view.camera);
    hits.length = 0;
    ray.intersectObjects(view.targets, false, hits);
    return hits[0] ? view.targets.indexOf(hits[0].object as (typeof view.targets)[number]) : -1;
  };

  function press(index: number): void {
    if (ending) return;
    moved = true;
    if (!toggle(day, index)) return;
    const on = day.machines[index]!.on;
    sound('part-place');
    tone(on ? 520 : 300, 0.12);
    label();
  }
  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0 || (event.target as Element).closest('button')) return;
    const index = under(event);
    if (index >= 0) press(index);
  };
  const onPointerMove = (event: PointerEvent) => {
    const index = under(event);
    if (index === hover) return;
    hover = index;
    host.style.cursor = index >= 0 ? 'pointer' : '';
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const index = Number(event.key) - 1;
    if (!event.repeat && index >= 0 && index < day.machines.length) press(index);
  };
  host.addEventListener('pointerdown', onPointerDown);
  host.addEventListener('pointermove', onPointerMove);
  host.addEventListener('keydown', onKeyDown);

  /** Ogni targhetta sta sotto la sua macchina, a qualunque misura della finestra. */
  let wide = 0;
  let aspect = 0;
  function place(): void {
    const width = host.clientWidth;
    if (width === wide && view.camera.aspect === aspect) return;
    wide = width;
    aspect = view.camera.aspect;
    // Nelle finestre basse il plastico sale un poco, e le targhette non coprono le macchine.
    view.camera.lookAt(0, canvas.clientHeight < 450 ? 0.4 : 0.6, 0);
    view.camera.updateMatrixWorld();
    const shift = host.getBoundingClientRect().left - canvas.getBoundingClientRect().left;
    const full = canvas.clientWidth;
    keys.forEach(({ button }, i) => {
      view.spot(i, spotAt).project(view.camera);
      button.style.left = `${((spotAt.x + 1) / 2) * full - shift}px`;
    });
  }

  /** I bottoni: acceso, fermo o finito, e quanto manca. */
  function label(): void {
    day.machines.forEach((machine, i) => {
      const key = keys[i]!;
      const state = finished(machine) ? 'done' : machine.on ? 'on' : 'off';
      const part = Math.round(Math.min(1, machine.done / MACHINES[machine.id].hours) * 20);
      if (part !== key.part) {
        key.part = part;
        key.bar.style.setProperty('--part', `${part * 5}%`);
      }
      if (state === key.state) return;
      key.state = key.button.dataset.state = state;
      key.button.setAttribute('aria-pressed', String(state === 'on'));
      key.button.setAttribute('aria-label', `${key.name}: ${t(`mg-sun.is-${state}`)}`);
      key.button.disabled = state === 'done';
    });
    const hour = Math.floor(day.hour) % 24;
    const bread =
      rules.breadBy !== null && !finished(day.machines[0]!)
        ? `\n${t('mg-sun.bread', { n: rules.breadBy })}`
        : '';
    const text = `${t('mg-sun.hour', { n: hour })}${bread}`;
    if (text !== written) clock.textContent = written = text;
  }

  /** Un consiglio alla volta, solo quando la situazione cambia. */
  function advise(extra: number): void {
    const full = day.battery / rules.battery;
    const left = day.machines.some((machine) => !finished(machine));
    const running = day.machines.some(({ on }) => on);
    let what = advised;
    if (day.out) what = 'out';
    else if (extra < -0.5 && running && full < 0.5) what = 'short';
    else if (extra > 2.5 && left && !running) what = 'spare';
    else if (!left) what = 'rest';
    else if (running) what = 'works';
    else if (!moved) what = 'wait';
    if (what === advised) return;
    advised = what;
    hint(t(`mg-sun.${what}`));
  }

  function finishedDay(): void {
    const won = outcome === 'won';
    const left = Math.round((day.battery / rules.battery) * 100);
    finish({ won, score: won ? left : 0, line: t(`mg-sun.line.${outcome}`) });
  }

  label();
  place();
  view.draw(day, 0, balance(day));

  return {
    view: { scene: view.scene, camera: view.camera },
    spot(gesture) {
      if (gesture === 'watch') return view.spot('dial', spotAt);
      const next = day.machines.findIndex((machine) => !finished(machine) && !machine.on);
      return next < 0 ? null : view.spot(next, spotAt);
    },
    update(delta) {
      const elapsed = Math.min(delta, 0.2);
      time += elapsed;
      if (ending) {
        ending -= elapsed;
        view.draw(day, time, needle);
        if (ending <= 0) {
          ending = Infinity;
          finishedDay();
        }
        return;
      }
      const pace = day.machines.every(finished) ? RUSH : calm ? 0.5 : 1;
      pending += (elapsed / HOUR) * pace;
      while (pending >= TICK) {
        pending -= TICK;
        const event = step(day, rules, TICK);
        if (event === 'none') continue;
        if (event === 'done') {
          sound('part-place');
          tone(760, 0.22);
        } else if (event === 'out') {
          sound('try-again');
        } else if (event === 'back') {
          tone(420, 0.2);
        } else {
          outcome = event;
          ending = ENDING;
          for (const machine of day.machines) machine.on = false;
          break;
        }
      }
      const extra = balance(day);
      needle += (extra - needle) * Math.min(1, elapsed * 5);
      turned += windAt(day) * elapsed * 1.6 + elapsed * 0.2;
      view.blow(turned);
      view.draw(day, time, needle);
      label();
      place();
      advise(extra);
    },
    after(delta) {
      time += delta;
      turned += delta * 0.6;
      view.blow(turned);
      view.draw(day, time, needle);
    },
    dispose() {
      host.removeEventListener('pointerdown', onPointerDown);
      host.removeEventListener('pointermove', onPointerMove);
      host.removeEventListener('keydown', onKeyDown);
      view.dispose();
    },
  };
};

export default create;
