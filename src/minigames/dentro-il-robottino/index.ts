// «Smonta fino al pezzo rotto, cambialo, rimonta». Le viti si svitano girando in tondo (col dito: tenendo
// premuto), gli altri pezzi si trascinano dalla parte giusta. Da tastiera: Tab fra i pezzi liberi, le frecce
// per la direzione, Invio tenuto per le viti.

import * as THREE from 'three';
import './view.css';
import { isTouch } from '../../explorer/touch';
import { key, make } from '../shell/dom';
import type { ShellFactory } from '../shell/types';
import { fitToHost } from '../strato-su-strato/fit';
import * as logic from './logic';
import { HOME, spokesOf, teethOf } from './model';
import { DIRECTION, createScene, type Item } from './scene';

/** Ciò che si tocca: un pezzo, o un ricambio nel vassoio (il suo posto). */
type Target = logic.Piece | number;

/** Sotto che cosa sta un pezzo: finché c'è, non lo si vede. */
const UNDER: Partial<Record<logic.Piece, logic.Piece>> = {
  batteria: 'coperchio',
  connettore: 'coperchio',
  scheda: 'coperchio',
  telaio: 'coperchio',
  'vite-3': 'scheda',
  'vite-4': 'batteria',
  motore: 'telaio',
  ingranaggio: 'telaio',
};
const ARROW = { up: 'ArrowUp', side: 'ArrowDown', back: 'ArrowLeft', turn: '' } as const;
/** Quanti giri servono a una vite, e quanti secondi a tenerla premuta. */
const TURNS = 1.25;
const HELD = 0.9;
/** Quanto si trascina perché un pezzo esca, in pixel. */
const PULL = 46;

interface Grab {
  id: number;
  at: Target;
  kind: 'screw' | 'pull' | 'carry';
  x: number;
  y: number;
  /** La vite: il suo centro, l'ultimo angolo e quanto si è girato. */
  cx: number;
  cy: number;
  angle: number | null;
  turned: number;
  /** Il pezzo è tenuto e si è già detto. */
  refused: boolean;
}

const create: ShellFactory = (context) => {
  const { level, calm, seed, host, canvas, t, sound, tone, hint, finish, reducedMotion } = context;
  const game = logic.createGame(level, seed);
  const scene = createScene(context, game, t('mg-bot.spares'));
  const { camera } = scene.view;
  const turns = calm ? TURNS * 0.6 : TURNS;
  const patience = calm ? 6 : 20;

  const layer = make('div', 'rb');
  host.append(layer);

  const name = (piece: logic.Piece) => t(`mg-bot.n.${piece}`);
  const the = (piece: logic.Piece) => t(`mg-bot.a.${piece}`);
  function variantName(variant: number): string {
    const { broken, teeth } = game;
    if (broken === 'ingranaggio')
      return t('mg-bot.v.ingranaggio', { n: teethOf({ variant, teeth, broken: false }) });
    if (broken === 'ruota') return t('mg-bot.v.ruota', { n: spokesOf(variant) });
    return broken === 'batteria' ? t('mg-bot.v.batteria') : t(`mg-bot.v.${broken}.${variant}`);
  }

  const buttons = new Map<Target, HTMLButtonElement>();
  for (const at of [...logic.PIECES, ...game.spares.map((_, slot) => slot)]) {
    const node = make('button', 'rb-hit');
    node.type = 'button';
    node.dataset.key = typeof at === 'number' ? `bot-ricambio-${at}` : `bot-${at}`;
    buttons.set(at, node);
    layer.append(node);
  }
  const targets = new Map([...buttons].map(([at, node]) => [node, at]));
  const power = key(t('mg-bot.power'), 'bot-power', () => switchOn(), 'cg-btn rb-power');
  layer.append(power);

  const offered = () => logic.isOut(game, game.broken) && !game.fixed;
  const visible = (at: Target) => {
    if (typeof at === 'number') return offered();
    const cover = UNDER[at];
    return logic.isOut(game, at) || !cover || logic.isOut(game, cover);
  };
  /** Si può fare qualcosa con lui adesso: è in giro con Tab. */
  const ready = (at: Target) =>
    !game.won &&
    (typeof at === 'number'
      ? offered()
      : logic.isOut(game, at)
        ? logic.canPut(game, at)
        : logic.isFree(game, at));
  const itemOf = (at: Target): Item => (typeof at === 'number' ? scene.spare(at) : scene.items(at));

  /** La tela e il riquadro, misurati quando cambiano. */
  const shift = { x: 0, y: 0, width: 1, height: 1, left: 0, top: 0 };
  const box = [0, 0, 0, 0];

  /** I pulsanti sopra le cose: i più piccoli stanno davanti. */
  function place(): void {
    for (const [at, node] of buttons) {
      node.hidden = !visible(at);
      if (node.hidden) continue;
      scene.rect(itemOf(at), box, shift.width, shift.height);
      const w = Math.max(44, box[2]! - box[0]!);
      const h = Math.max(44, box[3]! - box[1]!);
      node.style.left = `${shift.x + (box[0]! + box[2]! - w) / 2}px`;
      node.style.top = `${shift.y + (box[1]! + box[3]! - h) / 2}px`;
      node.style.width = `${w}px`;
      node.style.height = `${h}px`;
      node.style.zIndex = String(10000 - Math.round((w * h) / 100));
    }
  }

  /** Calcolati a ogni gesto, e non a ogni fotogramma: chi si può muovere e il prossimo passo giusto. */
  const movable: Item[] = [];
  let step = logic.next(game);

  function refresh(): void {
    scene.sync();
    step = logic.next(game);
    movable.length = 0;
    for (const piece of logic.PIECES) if (ready(piece)) movable.push(scene.items(piece));
    for (const [at, node] of buttons) {
      node.tabIndex = ready(at) ? 0 : -1;
      node.setAttribute(
        'aria-label',
        typeof at === 'number'
          ? t('mg-bot.spare', { n: at + 1, name: variantName(game.spares[at]!) })
          : logic.isOut(game, at)
            ? t('mg-bot.mat', { name: name(at) })
            : name(at),
      );
      node.classList.toggle('rb-screw', typeof at !== 'number' && logic.isScrew(at));
    }
    power.hidden = game.won || logic.isOut(game, 'coperchio');
    layer.dataset.wasted = String(game.wasted);
    layer.dataset.out = String(game.out.length);
    place();
  }

  /** Dopo un gesto da tastiera il fuoco va sul primo pezzo con cui si può fare qualcosa. */
  let typing = false;
  function focusNext(): void {
    if (!typing || game.won) return;
    for (const [at, node] of buttons) if (!node.hidden && ready(at)) return node.focus();
    power.focus();
  }

  let idle = 0;
  let grab: Grab | null = null;
  /** La vite che si sta girando, e a che punto è. */
  let screw: { piece: logic.Piece; done: number; holding: boolean; clicks: number } | null = null;

  /** Un gesto nuovo: il robottino torna fermo al suo posto. */
  function act(): void {
    idle = 0;
    scene.play('off');
  }

  function refused(words: string): void {
    sound('try-again');
    tone(150, 0.09);
    hint(words);
    layer.dataset.wasted = String(game.wasted);
  }

  function take(piece: logic.Piece): void {
    act();
    const result = logic.remove(game, piece);
    if (result === 'held') {
      const holders = logic.blockers(game, piece);
      for (const holder of holders) scene.glow(holder, calm ? 3 : 1.6);
      return refused(t('mg-bot.held', { name: the(holders[0]!) }));
    }
    if (result !== 'ok') return;
    sound('part-place');
    refresh();
    hint(piece === game.broken && !game.fixed ? t('mg-bot.found', { name: name(piece) }) : '');
    focusNext();
  }

  /** Perché non entra: prima si toglie, o prima si rimette qualcosa. */
  function why(piece: logic.Piece): string {
    const { off, first } = logic.missing(game, piece);
    return off.length ? t('mg-bot.off', { name: the(off[0]!) }) : t('mg-bot.first', { name: the(first[0]!) });
  }

  function putBack(piece: logic.Piece): void {
    act();
    const result = logic.put(game, piece);
    refresh();
    if (result === 'broken') return hint(t('mg-bot.found', { name: name(piece) }));
    if (result === 'blocked') return refused(why(piece));
    if (result !== 'ok') return;
    sound('part-place');
    hint(game.out.length ? '' : t('mg-bot.closed'));
    focusNext();
  }

  function offer(slot: number): void {
    act();
    const result = logic.replace(game, slot);
    if (result === 'ok') {
      scene.swap(slot);
      refresh();
      sound('part-place');
      hint(t('mg-bot.fixed'));
      return focusNext();
    }
    refresh();
    if (result === 'wrong') refused(t(`mg-bot.wrong.${game.broken}`));
    else if (result === 'blocked') refused(why(game.broken));
  }

  const use = (at: Target) => (typeof at === 'number' ? offer(at) : putBack(at));

  function switchOn(): void {
    act();
    const result = logic.power(game);
    if (result === 'broken') {
      scene.play('test');
      sound('led-on');
      return hint(t(level === logic.SYMPTOM_LEVEL ? `mg-bot.symptom.${game.broken}` : 'mg-bot.still'));
    }
    if (result === 'leftover') {
      scene.play('leftover');
      return refused(t(`mg-bot.left.${logic.seatOf(game.out[0]!)!}`));
    }
    if (result !== 'won') return;
    refresh();
    scene.play('won');
    sound('led-on');
    hint('');
    finish({
      won: true,
      score: game.wasted,
      // Un livello sì e uno no, una cosa vera in una riga.
      line: [
        game.wasted ? t('mg-bot.won', { n: game.wasted }) : t('mg-bot.won.clean'),
        ...(level % 2 === 0 ? [t(`mg-bot.fact.${level / 2}`)] : []),
      ].join(' '),
    });
  }

  /** Come si muove un pezzo: che cosa dire a chi lo tocca senza trascinarlo bene. */
  function how(at: Target): string {
    if (typeof at === 'number' || logic.isOut(game, at))
      return t(typeof at !== 'number' && logic.isScrew(at) ? wayTurn() : 'mg-bot.way.mat');
    return t(logic.isScrew(at) ? wayTurn() : `mg-bot.way.${logic.WAY[at]}`);
  }
  const wayTurn = () => (isTouch() ? 'mg-bot.way.turn.touch' : 'mg-bot.way.turn');

  const axis = new THREE.Vector3(0, 1, 0);
  /** La vite gira, sale, e il cacciavite le sta sopra. */
  function turnScrew(piece: logic.Piece, done: number): void {
    const out = logic.isOut(game, piece);
    if (!screw || screw.piece !== piece) {
      // Una vite che non può entrare: si dice subito perché.
      if (out && !logic.canPut(game, piece)) {
        release();
        return putBack(piece);
      }
      screw = { piece, done: 0, holding: false, clicks: 0 };
    }
    idle = 0;
    screw.done = Math.min(1, done);
    const angle = screw.done * turns * Math.PI * 2 * (out ? -1 : 1);
    const item = scene.items(piece);
    if (!out) {
      item.turn.setFromAxisAngle(axis, angle);
      item.target.y = HOME[piece][1] + 0.1 * screw.done;
    }
    const at = scene.centre(item);
    scene.driver.position.set(at.x, at.y + 0.08, at.z);
    scene.driver.rotation.set(0, angle, 0);
    const clicks = Math.floor(screw.done * turns * 4);
    if (clicks !== screw.clicks) {
      screw.clicks = clicks;
      tone(520, 0.02);
    }
    if (screw.done < 1) return;
    release();
    if (out) putBack(piece);
    else take(piece);
  }

  /** Lasciata a metà, la vite torna com'era. */
  function release(): void {
    if (!screw) return;
    screw = null;
    grab = null;
    scene.putDown();
    scene.sync();
  }

  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  /** La direzione di un pezzo sullo schermo: passo in pixel per un'unità. */
  const slide = { x: 0, y: 0 };
  function aim(piece: logic.Piece): void {
    from.set(...HOME[piece]).project(camera);
    to.set(...HOME[piece])
      .add(DIRECTION[logic.WAY[piece]])
      .project(camera);
    slide.x = ((to.x - from.x) * shift.width) / 2;
    slide.y = ((from.y - to.y) * shift.height) / 2;
  }

  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.8);
  const held = new THREE.Vector3();
  /** Ciò che si porta in mano segue il puntatore, un poco sollevato. */
  function carry(item: Item, event: PointerEvent): void {
    pointer.set(
      ((event.clientX - shift.left) / shift.width) * 2 - 1,
      1 - ((event.clientY - shift.top) / shift.height) * 2,
    );
    ray.setFromCamera(pointer, camera);
    if (!ray.ray.intersectPlane(plane, held)) return;
    item.target.set(held.x - item.flat.x * item.size, 0.75, held.z - item.flat.z * item.size);
  }

  /** Il puntatore è sopra il robottino? */
  function onRobot(event: PointerEvent): boolean {
    from.set(0, 0.55, 0).project(camera);
    to.set(1.25, 0.55, 0).project(camera);
    const reach = ((to.x - from.x) * shift.width) / 2;
    const dx = event.clientX - shift.left - ((from.x + 1) / 2) * shift.width;
    const dy = event.clientY - shift.top - ((1 - from.y) / 2) * shift.height;
    return Math.abs(dx) < reach && Math.abs(dy) < reach * 0.85;
  }

  const buttonAt = (node: EventTarget | null) =>
    node instanceof HTMLButtonElement ? targets.get(node) : undefined;

  function onPointerDown(event: PointerEvent): void {
    const at = buttonAt(event.target);
    if (at === undefined || grab || game.won) return;
    event.preventDefault();
    host.focus({ preventScroll: true });
    typing = false;
    release();
    act();
    const node = event.target as HTMLButtonElement;
    node.setPointerCapture(event.pointerId);
    const rect = node.getBoundingClientRect();
    const screwed = typeof at !== 'number' && logic.isScrew(at);
    grab = {
      id: event.pointerId,
      at,
      kind: screwed ? 'screw' : typeof at === 'number' || logic.isOut(game, at) ? 'carry' : 'pull',
      x: event.clientX,
      y: event.clientY,
      cx: rect.left + rect.width / 2,
      cy: rect.top + rect.height / 2,
      angle: null,
      turned: 0,
      refused: false,
    };
    sound('part-pick');
    if (!screwed) return hint(how(at));
    turnScrew(at, 0);
    // Col dito basta tenere premuto.
    if (screw) (screw as { holding: boolean }).holding = event.pointerType !== 'mouse';
  }

  function onPointerMove(event: PointerEvent): void {
    if (!grab || event.pointerId !== grab.id) return;
    const dx = event.clientX - grab.x;
    const dy = event.clientY - grab.y;
    const long = Math.hypot(dx, dy);
    if (grab.kind === 'carry') {
      if (long > 10) carry(itemOf(grab.at), event);
      return;
    }
    const piece = grab.at as logic.Piece;
    if (grab.kind === 'screw') {
      const x = event.clientX - grab.cx;
      const y = event.clientY - grab.cy;
      if (Math.hypot(x, y) < 5) return;
      const angle = Math.atan2(y, x);
      if (grab.angle !== null) {
        let step = angle - grab.angle;
        if (Math.abs(step) > Math.PI) step -= Math.sign(step) * Math.PI * 2;
        grab.turned += step;
      }
      grab.angle = angle;
      const done = Math.abs(grab.turned) / (turns * Math.PI * 2);
      // Col dito si può anche solo tenere premuto: il giro non fa tornare indietro.
      if (screw && done > screw.done) turnScrew(piece, done);
      return;
    }
    if (long < 14 || grab.refused) return;
    const item = scene.items(piece);
    aim(piece);
    const scale = Math.hypot(slide.x, slide.y);
    const along = (dx * slide.x + dy * slide.y) / scale;
    if (!logic.isFree(game, piece)) {
      // Si muove di un millimetro.
      grab.refused = true;
      item.group.position.addScaledVector(DIRECTION[logic.WAY[piece]], 0.05);
      return take(piece);
    }
    item.target.set(...HOME[piece]);
    item.target.addScaledVector(DIRECTION[logic.WAY[piece]], Math.max(0, Math.min(0.45, along / scale)));
    if (along > PULL && along > long * 0.55) {
      grab = null;
      take(piece);
    }
  }

  function onPointerUp(event: PointerEvent): void {
    if (!grab || event.pointerId !== grab.id) return;
    const { at, kind, refused: said } = grab;
    const long = Math.hypot(event.clientX - grab.x, event.clientY - grab.y);
    grab = null;
    if (kind === 'screw') {
      if (screw && screw.done < 0.15) hint(how(at));
      return release();
    }
    if (kind === 'pull') {
      if (said) return;
      scene.sync();
      return hint(how(at));
    }
    // Un tocco, o lasciato sopra il robottino: va al suo posto.
    if (long <= 10 || onRobot(event)) return use(at);
    scene.sync();
  }

  function onPointerCancel(): void {
    grab = null;
    if (screw) release();
    else scene.sync();
  }

  function onKeyDown(event: KeyboardEvent): void {
    typing = true;
    const at = buttonAt(event.target);
    if (at === undefined || game.won) return;
    const confirm = event.key === 'Enter' || event.key === ' ';
    if (!confirm && !event.key.startsWith('Arrow')) return;
    event.preventDefault();
    if (event.repeat) return;
    if (typeof at !== 'number' && logic.isScrew(at)) {
      if (!confirm) return hint(how(at));
      act();
      turnScrew(at, 0);
      if (screw) (screw as { holding: boolean }).holding = true;
      return;
    }
    if (typeof at === 'number' || logic.isOut(game, at)) {
      if (confirm) use(at);
      return;
    }
    if (confirm || (logic.isFree(game, at) && event.key !== ARROW[logic.WAY[at]])) return hint(how(at));
    take(at);
  }

  const onKeyUp = (event: KeyboardEvent) => {
    if ((event.key === 'Enter' || event.key === ' ') && screw && !grab) release();
  };
  const onFocus = (event: FocusEvent) => {
    const at = buttonAt(event.target);
    if (at === undefined) return;
    // Lasciando una vite a metà si ricomincia.
    if (screw && screw.piece !== at) release();
    if (!typing) return;
    const words = typeof at === 'number' ? variantName(game.spares[at]!) : name(at);
    hint(`${words[0]!.toUpperCase()}${words.slice(1)}. ${how(at)}`);
  };
  const onBlur = () => screw && !grab && release();
  const onTab = (event: KeyboardEvent) => {
    if (event.key === 'Tab') typing = true;
  };
  host.addEventListener('pointerdown', onPointerDown);
  host.addEventListener('pointermove', onPointerMove);
  host.addEventListener('pointerup', onPointerUp);
  host.addEventListener('pointercancel', onPointerCancel);
  host.addEventListener('keydown', onKeyDown);
  host.addEventListener('keydown', onTab);
  host.addEventListener('keyup', onKeyUp);
  host.addEventListener('focusin', onFocus);
  host.addEventListener('focusout', onBlur);

  let wanted = 0;
  function frame(): void {
    const all = canvas.getBoundingClientRect();
    const view = host.getBoundingClientRect();
    if (!all.width || !view.width || !view.height) return;
    wanted = camera.aspect = view.width / view.height;
    camera.setViewOffset(
      view.width,
      view.height,
      all.left - view.left,
      all.top - view.top,
      all.width,
      all.height,
    );
    shift.x = all.left - view.left;
    shift.y = all.top - view.top;
    shift.left = all.left;
    shift.top = all.top;
    shift.width = all.width;
    shift.height = all.height;
    scene.frame(wanted);
    place();
  }
  const unfit = isTouch() ? fitToHost(scene.view.scene, camera, canvas, host, frame) : () => {};
  const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(frame);
  watch?.observe(host);
  watch?.observe(canvas);
  frame();
  refresh();

  if (level === logic.SYMPTOM_LEVEL) {
    scene.play('test');
    hint(t(`mg-bot.symptom.${game.broken}`));
  } else
    hint(t(logic.LEVELS[level]!.broken.length > 1 ? 'mg-bot.start.unknown' : `mg-bot.start.${game.broken}`));

  const spot = new THREE.Vector3();

  return {
    view: scene.view,
    update(delta) {
      // Il motore rimette le proporzioni della tela quando la finestra cambia.
      if (camera.aspect !== wanted) frame();
      if (screw?.holding) turnScrew(screw.piece, screw.done + delta / (calm ? HELD * 0.6 : HELD));
      // Fermo da un po': ciò che si può muovere si muove un poco da solo.
      if ((idle += delta) > patience && !grab && !screw) {
        const lift = Math.max(0, Math.sin(scene.time() * 7)) * 0.04;
        for (let i = 0; i < movable.length; i++) {
          const item = movable[i]!;
          // Col movimento ridotto si illuminano d'arancione, senza saltare.
          if (reducedMotion) item.glow = 0.1;
          else item.target.y = item.rest + lift;
        }
      }
      scene.animate(delta);
    },
    after: (delta) => scene.animate(delta),
    // Nella prova: il prossimo pezzo giusto.
    spot() {
      if (step.kind === 'power') return power;
      const item = step.kind === 'spare' ? scene.spare(step.slot) : scene.items(step.piece);
      return spot.copy(scene.centre(item));
    },
    dispose() {
      host.removeEventListener('pointerdown', onPointerDown);
      host.removeEventListener('pointermove', onPointerMove);
      host.removeEventListener('pointerup', onPointerUp);
      host.removeEventListener('pointercancel', onPointerCancel);
      host.removeEventListener('keydown', onKeyDown);
      host.removeEventListener('keydown', onTab);
      host.removeEventListener('keyup', onKeyUp);
      host.removeEventListener('focusin', onFocus);
      host.removeEventListener('focusout', onBlur);
      unfit();
      watch?.disconnect();
      layer.remove();
      scene.dispose();
    },
  };
};

export default create;
