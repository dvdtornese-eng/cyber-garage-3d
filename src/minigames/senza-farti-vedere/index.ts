// «Entra, trova le porte lasciate aperte, torna indietro. Senza incontrare nessuno.» Una mossa a testa:
// un tocco o un clic sulla casetta vicina (su di sé si aspetta), oppure frecce, Spazio, Z per tornare
// indietro ed E per l'esca. Non si perde: chi è visto riparte dall'ultima luce presa.

import * as THREE from 'three';
import { isTouch } from '../../explorer/touch';
import { key, make } from '../shell/dom';
import type { ShellFactory } from '../shell/types';
import { allTaken, begin, createNet, lure, move, reaches, seenBy, solve, won, type State } from './logic';
import { createNetScene } from './scene';
import '../anelli-in-volo/sides.css';
import './view.css';

const ARROWS: Readonly<Record<string, readonly [col: number, row: number]>> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};
/** Secondi per capire chi ti ha visto, prima di ripartire. */
const REST = 1.8;

const create: ShellFactory = (context) => {
  const { level, seed, reducedMotion, host, canvas, t, sound, hint, finish, tone } = context;
  const touch = isTouch();
  const view = createNetScene(
    context,
    [1, 2, 3, 4, 5].map((i) => t(`mg-unseen.paper${i}`)),
  );

  let net = createNet(level, seed);
  let state = begin(net);
  /** Gli stati alle spalle, per tornare indietro di una mossa. */
  let history: State[] = [];
  /** Da dove si riparte: dopo ogni luce presa, se da lì si può ancora uscire. */
  let saves: { at: number; state: State }[] = [];
  let moves = 0;
  let caughtTimes = 0;
  let rest = 0;
  let over = false;
  let closing = 0;
  let aiming = false;
  /** La casetta della prossima mossa buona, per la prova e per il consiglio. */
  let next = -1;

  const count = make('p', 'un-count mg-aside');
  const report = make('ul', 'un-report');
  report.hidden = true;
  const buttons = make('div', 'un-keys');
  const back = key(t('mg-unseen.undo'), 'unseen-undo', () => {
    undo();
    host.focus();
  });
  const bait = key(t('mg-unseen.lure'), 'unseen-lure', () => {
    aimLure(!aiming);
    host.focus();
  });
  buttons.append(back, bait);
  host.classList.add('mg-sides');
  host.append(report, buttons, count);

  const targets = () => net.links[state.at]!.filter((node) => lure(net, state, node) !== null);

  function tally(): void {
    const left = net.weak.filter((_, i) => !(state.taken & (1 << i))).length;
    count.textContent = t('mg-unseen.count', { n: moves, left });
    count.dataset.moves = String(moves);
  }

  /** Dopo ogni cambio: scena, conti, pulsanti e consiglio. */
  function refresh(snap: boolean): void {
    view.show(state, snap || reducedMotion);
    const path = solve(net, state);
    next = path?.[0] ?? -1;
    tally();
    count.dataset.next = next < 0 ? 'KeyZ' : keyTo(next);
    back.disabled = !history.length || over;
    bait.hidden = !net.lures;
    bait.disabled = over || !targets().length;
    // «Più lento»: dopo essere stati visti, si segna la mossa buona.
    view.suggest(context.calm && caughtTimes && !over ? next : -1);
    view.cursor(-1);
  }

  function keyTo(node: number): string {
    const [col, row] = net.cells[state.at]!;
    const [toCol, toRow] = net.cells[node]!;
    const found = Object.entries(ARROWS).find(([, [c, r]]) => c === toCol - col && r === toRow - row);
    return found?.[0] ?? 'Space';
  }

  const now = () => hint(t(net.rounds.length ? 'how.senza-farti-vedere.now' : 'mg-unseen.first'));

  function restart(): void {
    history = [];
    saves = [{ at: 0, state: begin(net) }];
    state = saves[0]!.state;
    view.load(net);
    refresh(true);
    now();
  }

  function aimLure(on: boolean): void {
    aiming = on && !over && rest <= 0 && targets().length > 0;
    bait.setAttribute('aria-pressed', String(aiming));
    view.offer(aiming ? targets() : []);
    if (aiming) hint(t('mg-unseen.lure.pick'));
    else now();
  }

  function ring(node: number): void {
    const called = lure(net, state, node);
    if (!called) return hint(t('mg-unseen.lure.pick'));
    history.push(state);
    state = called;
    aimLure(false);
    tone(990, 0.3);
    refresh(false);
    hint(t('mg-unseen.lure.done'));
  }

  function undo(): void {
    if (over || rest > 0) return;
    if (aiming) aimLure(false);
    const before = history.pop();
    if (!before) return;
    state = before;
    while (saves.length > 1 && saves[saves.length - 1]!.at > history.length) saves.pop();
    sound('ui-select');
    refresh(false);
    now();
  }

  function act(to: number): void {
    if (over || rest > 0) return;
    if (aiming) return ring(to);
    if (!reaches(net, state, to)) {
      if (to === net.locked && net.links[state.at]!.includes(to)) {
        tone(180, 0.18);
        return hint(t('mg-unseen.locked'));
      }
      return hint(t('mg-unseen.far'));
    }
    const guard = seenBy(net, state, to);
    moves++;
    if (guard >= 0) return caught(guard, to);
    const before = state;
    history.push(before);
    state = move(net, state, to);
    const took = state.taken !== before.taken;
    const found = state.key && !before.key;
    if (won(net, state)) return end();
    refresh(false);
    sound(took || found ? 'part-pick' : 'ui-select');
    if (took) {
      tone(740, 0.22);
      if (solve(net, state)) saves.push({ at: history.length, state });
      const left = net.weak.filter((_, i) => !(state.taken & (1 << i))).length;
      hint(allTaken(net, state) ? t('mg-unseen.home') : t('mg-unseen.took', { n: left }));
    } else if (found) hint(t('mg-unseen.key'));
    else now();
  }

  /** Visto: si vede dove, poi si torna all'ultima luce presa. */
  function caught(guard: number, to: number): void {
    const met = state.guards[guard]!.at !== to;
    const seen = move(net, state, to);
    const last = saves[saves.length - 1]!;
    // Per un momento si vede l'incontro.
    view.show(seen, reducedMotion);
    view.flash(guard);
    view.suggest(-1);
    rest = REST;
    caughtTimes++;
    tally();
    sound('try-again');
    tone(140, 0.35);
    const where = met ? 'mg-unseen.met' : 'mg-unseen.crossed';
    hint(`${t(where)} ${t(last.at ? 'mg-unseen.from-light' : 'mg-unseen.from-door')}`);
  }

  function comeBack(): void {
    const last = saves[saves.length - 1]!;
    history.length = last.at;
    state = last.state;
    refresh(true);
  }

  /** Il rapporto per Ada, poi gli sportelli si chiudono. */
  function end(): void {
    over = true;
    refresh(false);
    report.replaceChildren(
      make('li', 'un-title', t('mg-unseen.report')),
      ...net.weak.map((_, i) => make('li', '', t(`mg-unseen.report${i + 1}`))),
    );
    report.hidden = false;
    buttons.hidden = true;
    view.suggest(-1);
    hint('');
    const spare = Math.max(0, moves - net.least);
    const line = spare === 0 ? 'mg-unseen.line.best' : spare === 1 ? 'mg-unseen.line.one' : 'mg-unseen.line';
    finish({ won: true, score: spare, line: t(line, { n: spare }) });
  }

  const projected = new THREE.Vector3();
  /** La casetta sotto il dito o il puntatore; -1 se si è altrove. */
  function under(event: PointerEvent): number {
    const box = canvas.getBoundingClientRect();
    let best = -1;
    let shortest = Infinity;
    let reach = 0;
    net.cells.forEach((_, node) => {
      view.nodeAt(node, projected).project(view.camera);
      const x = box.left + ((projected.x + 1) / 2) * box.width;
      const y = box.top + ((1 - projected.y) / 2) * box.height;
      const d = Math.hypot(x - event.clientX, y - 8 - event.clientY);
      if (d < shortest) {
        shortest = d;
        best = node;
      }
      if (node === 0) {
        view.nodeAt(node, projected).x += 0.38;
        projected.project(view.camera);
        reach = Math.abs(box.left + ((projected.x + 1) / 2) * box.width - x) * 0.6;
      }
    });
    return shortest <= Math.max(30, reach) ? best : -1;
  }

  const onDown = (event: PointerEvent) => {
    if (event.button !== 0 || (event.target as Element).closest('button')) return;
    event.preventDefault();
    host.focus();
    const node = under(event);
    if (node >= 0) act(node);
  };
  const onMove = (event: PointerEvent) => {
    if (event.pointerType === 'touch' || over || rest > 0) return;
    const node = under(event);
    view.cursor(node >= 0 && (node === state.at || net.links[state.at]!.includes(node)) ? node : -1);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (over) return;
    const arrow = ARROWS[event.key];
    const letter = event.key.toLowerCase();
    if (arrow) {
      event.preventDefault();
      if (event.repeat) return;
      const [col, row] = net.cells[state.at]!;
      const to = net.links[state.at]!.find(
        (n) => net.cells[n]![0] === col + arrow[0] && net.cells[n]![1] === row + arrow[1],
      );
      if (to === undefined) hint(t('mg-unseen.no-way'));
      else act(to);
    } else if (event.key === ' ' || event.key === 'Enter') {
      // Su un pulsante Spazio e Invio fanno ciò che fa il pulsante.
      if ((event.target as Element).closest('button')) return;
      event.preventDefault();
      if (!event.repeat && !aiming) act(state.at);
    } else if (letter === 'z' || event.key === 'Backspace') {
      event.preventDefault();
      undo();
    } else if (letter === 'e' && net.lures) {
      event.preventDefault();
      aimLure(!aiming);
    } else if (event.key === 'Escape' && aiming) {
      // Con l'esca in mano Esc la rimette in tasca, senza chiudere il gioco.
      event.preventDefault();
      event.stopPropagation();
      aimLure(false);
    }
  };
  host.addEventListener('pointerdown', onDown);
  host.addEventListener('pointermove', onMove);
  host.addEventListener('keydown', onKeyDown);

  // L'inquadratura: dentro il riquadro del gioco, lasciando ai lati il posto per i pulsanti.
  let stale = true;
  let aspect = 0;
  const watch = new ResizeObserver(() => (stale = true));
  watch.observe(host);
  watch.observe(canvas);
  const reframe = () => {
    if (!stale && view.camera.aspect === aspect) return;
    stale = false;
    const narrow = host.clientWidth < 900 || touch;
    view.frame(host, narrow ? 104 : 124, narrow ? 2 : 24);
    aspect = view.camera.aspect;
  };
  view.scene.onBeforeRender = reframe;

  restart();

  /** La prova si gioca su una rete con un guardiano: il primo livello non ne ha. Si sa solo a prova aperta. */
  let trialChecked = level !== 0;
  function trial(): void {
    if (trialChecked) return;
    trialChecked = true;
    if (!host.closest('.mg-trying')) return;
    // La prima mossa buona deve essere un passo: la prova comincia toccando una casetta vicina.
    let from = seed;
    do net = createNet(1, from++);
    while (solve(net, begin(net))![0] === 0);
    restart();
  }

  const spotAt = new THREE.Vector3();
  return {
    view: { scene: view.scene, camera: view.camera },
    spot(gesture) {
      trial();
      return gesture === 'click' && !over && rest <= 0 && next >= 0 ? view.nodeAt(next, spotAt) : null;
    },
    update(delta) {
      trial();
      // La frase su chi ti ha visto resta fino alla mossa dopo.
      if (rest > 0 && (rest -= delta) <= 0) comeBack();
      view.update(delta, reducedMotion);
    },
    after(delta) {
      view.update(delta, reducedMotion);
      closing = reducedMotion ? net.weak.length : Math.min(net.weak.length, closing + delta * 1.6);
      view.close(closing);
    },
    dispose() {
      host.removeEventListener('pointerdown', onDown);
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('keydown', onKeyDown);
      watch.disconnect();
      view.dispose();
    },
  };
};

export default create;
