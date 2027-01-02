// «Cambia il disco con la spia ambra, prima che nello stesso gruppo se ne rompa un altro.»

import * as THREE from 'three';
import { make } from '../shell/dom';
import { seeded } from '../shell/random';
import type { ShellFactory } from '../shell/types';
import { groupOf, LEVELS, missing, rackAt, SIZE, step, touch, type Event } from './logic';
import { createDiskScene, FLIGHT } from './scene';
import './view.css';

const ENDING = 1.5;
/** Passo della simulazione, in secondi. */
const TICK = 1 / 60;

const create: ShellFactory = (context) => {
  const { level, calm, seed, reducedMotion, host, canvas, t, sound, tone, hint, finish } = context;
  const rules = LEVELS[level]!;
  const random = seeded(seed);
  const rack = rackAt(rules);
  const scene = createDiskScene(context, rules.groups);

  const board = make('p', 'dv-board');
  host.append(board);

  let time = 0;
  let pending = 0;
  let ending = 0;
  let ended = false;
  let outcome: Event = 'none';
  let lost = -1;
  let why: 'healthy' | 'waited' = 'waited';
  let chosen = -1;
  let written = '';
  let advised = '';
  /** Un avviso appena dato resta scritto per un poco. */
  let holding = 0;
  /** Il disco nuovo arriva dopo il volo: lo scatto suona allora. */
  const arriving: { index: number; time: number }[] = [];

  const pointer = new THREE.Vector2();
  const spotAt = new THREE.Vector3();
  const under = (event: PointerEvent): number => {
    const box = canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      -((event.clientY - box.top) / box.height) * 2 + 1,
    );
    return scene.under(pointer);
  };

  const say = (what: string, seconds = 0) => {
    holding = seconds;
    if (what === advised) return;
    advised = what;
    hint(t(`mg-disks.${what}`));
  };

  function lose(group: number, reason: typeof why): void {
    outcome = 'lost';
    lost = group;
    why = reason;
    ending = ENDING;
    sound('try-again');
  }

  function press(index: number): void {
    if (ending || index < 0) return;
    const before = rack.disks[index]!.state;
    const what = touch(rack, rules, index);
    if (what === 'pulled' || what === 'lost') {
      scene.pull(index);
      sound('part-pick');
      if (what === 'lost') lose(groupOf(index), 'healthy');
      else if (before === 'well') say('healthy', 2.5);
    } else if (what === 'placed') {
      scene.bring(index);
      arriving.push({ index, time: FLIGHT });
    } else if (what === 'locked' || what === 'spared') {
      scene.shake(index);
      tone(170, 0.16);
      say(what, 3);
    }
  }

  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0 || (event.target as Element).closest('button')) return;
    chosen = -1;
    scene.choose(-1);
    press(under(event));
  };
  const onPointerMove = (event: PointerEvent) => {
    host.style.cursor = under(event) >= 0 ? 'pointer' : '';
  };
  const moves: Record<string, readonly [number, number]> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if ((event.target as Element).closest?.('button')) return;
    const move = moves[event.key];
    if (move) {
      event.preventDefault();
      if (chosen < 0) chosen = 0;
      else {
        const column = (chosen % SIZE) + move[0];
        const row = groupOf(chosen) + move[1];
        chosen =
          THREE.MathUtils.clamp(row, 0, rules.groups - 1) * SIZE + THREE.MathUtils.clamp(column, 0, SIZE - 1);
      }
      scene.choose(chosen);
    } else if ((event.key === 'Enter' || event.key === ' ') && chosen >= 0 && !event.repeat) {
      event.preventDefault();
      press(chosen);
    }
  };
  host.addEventListener('pointerdown', onPointerDown);
  host.addEventListener('pointermove', onPointerMove);
  host.addEventListener('keydown', onKeyDown);

  /** Un consiglio alla volta: prima ciò che è più urgente. */
  function advise(): void {
    const has = (state: string) => rack.disks.some((disk) => disk.state === state);
    if (has('empty')) say('empty');
    else if (has('broken')) say('broken');
    else if (rack.disks.some(({ state }, i) => state === 'tired' && !missing(rack, groupOf(i)))) say('tired');
    else if (has('copy')) say('copy');
    else say('calm');
  }

  function write(): void {
    const text = t('mg-disks.count', { n: rack.faults, of: rules.faults });
    if (text !== written) board.textContent = written = text;
    // Un segno per posto, per chi prova il gioco senza guardarlo.
    board.dataset.disks = rack.disks.map(({ state }) => state[0]).join('');
  }

  write();
  scene.draw(rack, 0, 0, true, -1);

  return {
    view: { scene: scene.scene, camera: scene.camera },
    spot(gesture) {
      const find = (state: string) => rack.disks.findIndex((disk) => disk.state === state);
      const index = gesture === 'watch' ? find('broken') : Math.max(find('empty'), find('broken'));
      return index < 0 ? null : scene.spot(index, spotAt);
    },
    update(delta) {
      const elapsed = Math.min(delta, 0.1);
      time += elapsed;
      for (let i = arriving.length - 1; i >= 0; i--) {
        arriving[i]!.time -= elapsed;
        if (arriving[i]!.time > 0) continue;
        arriving.splice(i, 1);
        sound('part-place');
      }
      if (ending) {
        ending -= elapsed;
        scene.draw(rack, time, elapsed, reducedMotion, lost);
        if (ending > 0 || ended) return;
        ending = Infinity;
        ended = true;
        const won = outcome === 'won';
        finish({
          won,
          score: won ? Math.round(rack.exposed) : 0,
          line: t(`mg-disks.line.${won ? 'won' : why}`, { n: lost + 1 }),
        });
        return;
      }
      pending += elapsed;
      while (pending >= TICK && !ending) {
        pending -= TICK;
        const event = step(rack, rules, TICK, random, calm);
        if (event === 'fault') tone(330, 0.16);
        else if (event === 'tired') tone(440, 0.08);
        else if (event === 'copied') tone(784, 0.14);
        else if (event === 'won') {
          outcome = event;
          ending = ENDING;
          tone(1047, 0.4);
          say('done');
        } else if (event === 'lost') {
          lose(
            rack.bare.findIndex((_, group) => missing(rack, group) > 1),
            'waited',
          );
        }
      }
      holding -= elapsed;
      if (holding <= 0 && !ending) advise();
      write();
      scene.draw(rack, time, elapsed, reducedMotion, lost);
    },
    after(delta) {
      time += delta;
      scene.draw(rack, time, delta, reducedMotion, lost);
    },
    dispose() {
      host.removeEventListener('pointerdown', onPointerDown);
      host.removeEventListener('pointermove', onPointerMove);
      host.removeEventListener('keydown', onKeyDown);
      scene.dispose();
    },
  };
};

export default create;
