// «Tocca ogni blocco sul battito, con la sua mano e nel suo verso.» Il tempo è quello del tema del Garage.

import * as THREE from 'three';
import { make } from '../shell/dom';
import { seeded } from '../shell/random';
import { createSong } from '../shell/song';
import type { ShellFactory } from '../shell/types';
import {
  BEAT,
  INTRO,
  LEVELS,
  over,
  pass,
  songAt,
  strike,
  won,
  worst,
  type Hand,
  type Way,
  type Why,
} from './logic';
import { createTempoScene } from './scene';
import './view.css';

const ENDING = 1.6;
/** Se la musica non arriva entro tanto, si comincia senza. */
const PATIENCE = 4;
/** Pixel di trascinamento che bastano a dire il verso. */
const DRAG = 22;
/** La scala del tema (la minore pentatonica): ogni colpo suona la nota dopo, e resta intonato. */
const NOTES = [440, 523.25, 587.33, 659.25, 783.99, 880, 783.99, 659.25] as const;
const KEYS: Readonly<Record<string, readonly [Hand, Way]>> = {
  KeyW: [0, 'up'],
  KeyA: [0, 'left'],
  KeyS: [0, 'down'],
  KeyD: [0, 'right'],
  ArrowUp: [1, 'up'],
  ArrowLeft: [1, 'left'],
  ArrowDown: [1, 'down'],
  ArrowRight: [1, 'right'],
};

const create: ShellFactory = (context) => {
  const { level, calm, seed, reducedMotion, host, t, tone, hint, finish } = context;
  const rules = LEVELS[level]!;
  const song = songAt(rules, seeded(seed), calm);
  const scene = createTempoScene(context);
  const music = createSong('music-garage', context.musicVolume);

  const board = make('p', 'at-board');
  host.append(board);

  /** Secondi dall'inizio del brano. */
  let time = 0;
  let stamp = 0;
  let waiting = 0;
  let playing = false;
  let ending = 0;
  let ended = false;
  let written = '';
  let advised = '';
  let praised = 0;
  const swung: [number, number] = [-9, -9];
  const spotAt = new THREE.Vector3();

  const say = (what: string, values?: Record<string, number>) => {
    const text = t(`mg-tempo.${what}`, values);
    if (text === advised) return;
    advised = text;
    hint(text);
  };

  /** Il punto esatto della musica adesso, anche fra un fotogramma e l'altro. */
  const now = () => time + Math.min(0.1, (performance.now() - stamp) / 1000);

  function hit(side: Hand, way: Way | null): void {
    music.wake();
    if (!playing || ending) return;
    // Al primo livello c'è una mano sola: va bene qualunque tasto.
    const hand: Hand = rules.hands === 1 ? 1 : side;
    const at = now();
    swung[hand] = at;
    const { result, block } = strike(song, hand, rules.ways.length ? way : null, at);
    scene.flick(hand, rules.ways.length ? way : null);
    if (result === 'perfect' || result === 'good') {
      scene.burst(block!, result === 'perfect');
      tone(NOTES[song.caught % NOTES.length]! * (hand ? 1 : 0.5), result === 'perfect' ? 0.34 : 0.2);
      if (song.streak >= praised + 5) {
        praised = song.streak - (song.streak % 5);
        say('streak', { n: praised });
      } else if (!praised) say(result);
    } else if (block) miss(result as Why);
    write();
  }

  function miss(why: Why): void {
    praised = 0;
    tone(150, 0.12);
    say(why);
  }

  /** Dove ha premuto ogni dito, finché non si capisce il verso. */
  const drags = new Map<string, { x: number; y: number; hand: Hand }>();
  const middle = (event: PointerEvent): Hand => {
    const box = host.getBoundingClientRect();
    return event.clientX - box.left > box.width / 2 ? 1 : 0;
  };
  function press(id: string, hand: Hand, event: PointerEvent): void {
    if (rules.ways.length) drags.set(id, { x: event.clientX, y: event.clientY, hand });
    else hit(hand, null);
  }
  const onPointerDown = (event: PointerEvent) => {
    if ((event.target as Element).closest('button')) return;
    event.preventDefault();
    host.focus({ preventScroll: true });
    // Con il mouse il tasto destro è sempre la mano destra; negli altri casi conta la metà dello schermo.
    press(`${event.pointerId}`, event.button === 2 ? 1 : middle(event), event);
  };
  const onPointerMove = (event: PointerEvent) => {
    const id = `${event.pointerId}`;
    // Il secondo tasto del mouse, con il primo già giù, arriva come un movimento.
    if (event.pointerType === 'mouse' && event.buttons === 3 && !drags.has('both')) {
      if (rules.ways.length) drags.set('both', { x: event.clientX, y: event.clientY, hand: 1 });
      const first = drags.get(id);
      if (first) first.hand = 0;
    }
    for (const key of event.pointerType === 'mouse' ? [id, 'both'] : [id]) {
      const drag = drags.get(key);
      if (!drag) continue;
      const x = event.clientX - drag.x;
      const y = event.clientY - drag.y;
      if (Math.max(Math.abs(x), Math.abs(y)) < DRAG) continue;
      drags.delete(key);
      hit(drag.hand, Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up');
    }
  };
  const onPointerUp = (event: PointerEvent) => {
    drags.delete(`${event.pointerId}`);
    drags.delete('both');
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const key = KEYS[event.code];
    if (!key) return;
    event.preventDefault();
    if (!event.repeat) hit(key[0], key[1]);
  };
  const onMenu = (event: Event) => event.preventDefault();
  host.addEventListener('pointerdown', onPointerDown);
  host.addEventListener('pointermove', onPointerMove);
  host.addEventListener('pointerup', onPointerUp);
  host.addEventListener('pointercancel', onPointerUp);
  host.addEventListener('keydown', onKeyDown);
  host.addEventListener('contextmenu', onMenu);

  function write(): void {
    const text = t('mg-tempo.count', { n: song.caught, of: song.blocks.length });
    if (text === written) return;
    board.textContent = written = text;
  }

  const mood = () => Math.min(1, song.streak / 8);

  /** La musica comanda: il gioco la segue, e salta solo se sono lontani. */
  function follow(elapsed: number): void {
    time += elapsed;
    music.keep(time);
    const heard = music.time;
    if (heard !== null) {
      const gap = heard - time;
      time += Math.abs(gap) > 0.12 ? gap : gap * Math.min(1, elapsed * 6);
    }
    stamp = performance.now();
    // Per chi prova il gioco senza guardarlo: il prossimo blocco, la sua mano, il verso e quanto manca.
    const next = song.blocks.find(({ state }) => state === 'coming');
    board.dataset.next = next ? `${next.hand}:${next.way ?? 'any'}:${(next.at - time).toFixed(3)}` : '';
  }

  write();
  scene.draw(song, INTRO * BEAT - 1.1, 1, true, 0.6);

  return {
    view: { scene: scene.scene, camera: scene.camera },
    spot() {
      const next = song.blocks.find(({ state }) => state === 'coming');
      return next ? scene.aim(next.hand, spotAt) : null;
    },
    update(delta) {
      if (!playing) {
        music.wake();
        say('wait');
        waiting += delta;
        scene.draw(song, 0, delta, reducedMotion, 0);
        if (!music.ready && waiting < PATIENCE) return;
        playing = true;
        say(rules.hands === 1 ? 'first' : 'ready');
      }
      follow(Math.min(delta, 0.25));
      if (ending) {
        ending -= delta;
        scene.draw(song, time, delta, reducedMotion, won(song) ? 1.4 : 0);
        if (ending > 0 || ended) return;
        ending = Infinity;
        ended = true;
        music.fade(3);
        const good = won(song);
        finish({
          won: good,
          score: good ? song.best : 0,
          line: t(`mg-tempo.line.${good ? 'won' : worst(song)}`, { n: song.caught, of: song.need }),
        });
        return;
      }
      const missed = pass(song, time, swung);
      if (missed) {
        miss(missed);
        write();
      }
      if (over(song)) {
        ending = ENDING;
        say(won(song) ? 'done' : 'short', { n: song.caught, of: song.need });
      }
      scene.draw(song, time, delta, reducedMotion, mood());
    },
    after(delta) {
      follow(Math.min(delta, 0.25));
      scene.draw(song, time, delta, reducedMotion, won(song) ? 1.4 : 0);
    },
    dispose() {
      host.removeEventListener('pointerdown', onPointerDown);
      host.removeEventListener('pointermove', onPointerMove);
      host.removeEventListener('pointerup', onPointerUp);
      host.removeEventListener('pointercancel', onPointerUp);
      host.removeEventListener('keydown', onKeyDown);
      host.removeEventListener('contextmenu', onMenu);
      music.dispose();
      scene.dispose();
    },
  };
};

export default create;
