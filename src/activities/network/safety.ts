// Sicurezza e reti: il tavolo 3D, le etichette sugli apparecchi, il router, la password e la posta. Le regole
// stanno nella simulazione.

import '../studio/board.css';
import './safety.css';
import * as THREE from 'three';
import {
  demoActions,
  type ExperienceInstance,
  type GameContext,
  type Id,
  type SimAction,
  type TextKey,
} from '../../contracts';
import { createWorkspace } from '../../explorer/workspace';
import {
  LINKS,
  NODES,
  PASSWORDS,
  REPLIES,
  ROUTER,
  STRENGTH,
  readable,
  strangers,
  type NetState,
  type Setting,
} from '../../simulation/network-safety';
import { button, group, make } from '../logic/dom';
import { createGuide, type Guide } from '../logic/guide';
import { createStage } from '../../explorer/stage';
import { touchKey } from '../../explorer/touch';
import { createNetScene, type Layout } from './scene';

export function actionTargets(action: SimAction): string[] {
  switch (action.type) {
    case 'hop':
      return [`node-${action.id}`];
    case 'inspect':
      return [`link-${action.id}`];
    case 'router':
      return [`router-${action.setting}-${action.value}`];
    case 'password':
      return [`password-${action.id}`];
    case 'flag':
      return [`part-${action.id}`];
    case 'reply':
      return [`reply-${action.id}`];
    default:
      return [action.type];
  }
}

export function createSafety(body: HTMLElement, game: GameContext, activityId: Id): ExperienceInstance {
  const t = (key: TextKey) => game.text(key);
  const space = createWorkspace(body, t('net.scene'));
  const act = (action: SimAction) => guide.act(action);
  const root = make('div', 'net');
  const view = make('div', 'net-view');
  const tags = make('div', 'net-tags');
  const screen = make('div', 'net-screen');
  const tray = make('div', 'studio-tray net-tray');
  view.append(tags, screen);
  root.append(view, tray);
  space.surface.append(root);

  const stage = createStage({
    element: view,
    canvas: game.canvas,
    environment: (name) => game.environment(name),
    quality: game.quality,
    reducedMotion: game.reducedMotion,
  });
  // La scena si guarda da ferma: le etichette restano dove si leggono.
  stage.setControlsEnabled(false);
  const scene = createNetScene(game.quality.level === 'low' ? 'low' : 'high', game.reducedMotion);
  stage.scene.add(scene.group);

  const FRAMES: Record<Layout, [THREE.Vector3, number, THREE.Vector3]> = {
    line: [new THREE.Vector3(0, 0.55, 0.35), 2.5, new THREE.Vector3(0, 0.55, 1)],
    home: [new THREE.Vector3(0, 0.2, 0), 2.1, new THREE.Vector3(0, 1, 1)],
    desk: [new THREE.Vector3(0, 0.24, -0.42), 0.7, new THREE.Vector3(0, 0.62, 1)],
  };
  let layout: Layout | '' = '';
  function arrange(next: Layout): void {
    if (next === layout) return;
    layout = next;
    stage.frame(...FRAMES[next]);
  }

  /** Telefono di traverso: la scena è troppo stretta perché i nomi del viaggio seguano gli apparecchi. */
  const low = window.matchMedia('(pointer: coarse) and (max-height: 560px)').matches;

  // Le etichette seguono i loro apparecchi.
  const projected = new THREE.Vector3();
  function placeTags(): void {
    const canvas = game.canvas.getBoundingClientRect();
    const area = view.getBoundingClientRect();
    stage.camera.updateMatrixWorld();
    const placed: { x: number; y: number; w: number; h: number }[] = [];
    for (const spot of scene.spots()) {
      // Sulla scrivania lo schermo si appoggia alla cerniera del portatile vero.
      const hinge = spot.id === 'hinge';
      const tag = hinge
        ? (screen.firstElementChild as HTMLElement | null)
        : tags.querySelector<HTMLElement>(`[data-spot="${spot.id}"]`);
      if (!tag) continue;
      projected.copy(spot.point).project(stage.camera);
      const x = canvas.left + ((projected.x + 1) / 2) * canvas.width - area.left;
      const y = canvas.top + ((1 - projected.y) / 2) * canvas.height - area.top;
      const [w, h] = [tag.offsetWidth, tag.offsetHeight];
      const left = THREE.MathUtils.clamp(x, w / 2, Math.max(w / 2, area.width - w / 2));
      const over = hinge ? h : h / 2;
      let top = THREE.MathUtils.clamp(y, over, Math.max(over, area.height - (hinge ? 0 : over)));
      if (low && layout === 'line') {
        // Due file fisse, le tappe sopra e i tratti sotto, ognuno fra le sue due tappe: non si coprono mai.
        const [kind, name] = spot.id.split('-') as ['node' | 'link', string];
        const slot = kind === 'node' ? NODES.indexOf(name as never) + 0.5 : LINKS.indexOf(name as never) + 1;
        const row = area.height - (kind === 'node' ? 74 : 24);
        tag.style.left = `${(slot * area.width) / NODES.length}px`;
        tag.style.top = `${row}px`;
        continue;
      }
      if (!hinge) {
        // Se due targhette si toccano, la seconda va al posto libero più vicino sopra o sotto.
        const hits = (at: number) =>
          placed.some((p) => Math.abs(p.x - left) < (p.w + w) / 2 && Math.abs(p.y - at) < (p.h + h) / 2);
        if (hits(top)) {
          const free = placed
            .flatMap((p) => [p.y + (p.h + h) / 2 + 2, p.y - (p.h + h) / 2 - 2])
            .filter((at) => at >= h / 2 && at <= area.height - h / 2 && !hits(at))
            .sort((a, b) => Math.abs(a - top) - Math.abs(b - top))[0];
          if (free !== undefined) top = free;
        }
        placed.push({ x: left, y: top, w, h });
      }
      tag.style.left = `${left}px`;
      tag.style.top = `${top}px`;
    }
  }

  // Anche gli apparecchi e i cavi si toccano, non solo le etichette.
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  view.addEventListener('pointerup', (event) => {
    if (layout !== 'line' || (event.target as Element).closest('button')) return;
    const box = game.canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      -((event.clientY - box.top) / box.height) * 2 + 1,
    );
    stage.camera.updateMatrixWorld();
    raycaster.setFromCamera(pointer, stage.camera);
    const [first] = raycaster.intersectObjects(scene.targets, false);
    const id = first?.object.userData.key as string | undefined;
    if (id) tags.querySelector<HTMLButtonElement>(`[data-key="${id}"]`)?.click();
  });

  let highlighted: readonly string[] = [];
  let shownModule = 'viaggio';

  function key(label: string, id: string, action: SimAction, className = 'cg-btn'): HTMLButtonElement {
    const node = button(label, id, () => act(action), className);
    node.classList.toggle('net-hint', highlighted.includes(id));
    return node;
  }

  /** Un'etichetta per ogni apparecchio e ogni tratto: è anche il comando da tastiera. */
  function lineTags(state: NetState, looking: boolean): HTMLElement[] {
    return NODES.flatMap((id, i) => {
      const node = key(t(`net.node.${id}`), `node-${id}`, { type: 'hop', id }, 'net-tag net-node');
      node.dataset.spot = `node-${id}`;
      if (!looking && state.reached === i + 1) node.classList.add('net-here');
      if (!looking && state.reached > i) node.classList.add('net-done');
      const link = LINKS[i];
      if (!link) return [node];
      const way = key(
        t(`net.link.${link}`),
        `link-${link}`,
        { type: 'inspect', id: link },
        'net-tag net-link',
      );
      way.dataset.spot = `link-${link}`;
      if (looking && (state.sealed || state.inspected.includes(link)))
        way.classList.add(readable(state, link) ? 'net-open' : 'net-closed');
      if (!looking && state.reached > i + 1) way.classList.add('net-done');
      return [node, way];
    });
  }

  function lens(state: NetState, looking: boolean): HTMLElement {
    const panel = make('div', 'net-lens cg-display');
    if (!looking) {
      panel.append(make('p', '', t('net.message')));
      return panel;
    }
    const seen = LINKS.filter((link) => state.sealed || state.inspected.includes(link));
    if (seen.length === 0) panel.append(make('p', '', t('net.lens.empty')));
    for (const link of seen) {
      const open = readable(state, link);
      panel.append(
        make(
          'p',
          open ? 'net-open' : 'net-closed',
          game.text(touchKey(game, 'net.lens.sees'), {
            link: t(`net.link.${link}`),
            what: t(open ? 'net.message' : 'net.scrambled'),
          }),
        ),
      );
    }
    return panel;
  }

  function router(state: NetState): HTMLElement {
    const box = make('div', 'net-router');
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', t('net.node.router'));
    // Nel passo si vede solo la voce chiesta; a banco libero ci sono tutte.
    const step = guide.step();
    const asked = step
      ? demoActions(step.demo).map((action) => action.setting as Setting)
      : (Object.keys(ROUTER) as Setting[]);
    for (const setting of asked) {
      const row = group(
        'net-setting',
        make('span', '', t(`net.router.${setting}`)),
        ...ROUTER[setting].map((value) => {
          const choice = key(t(`net.router.${setting}.${value}`), `router-${setting}-${value}`, {
            type: 'router',
            setting,
            value,
          });
          choice.setAttribute('aria-pressed', String(state.router[setting] === value));
          return choice;
        }),
      );
      row.setAttribute('role', 'group');
      row.setAttribute('aria-label', t(`net.router.${setting}`));
      box.append(row);
    }
    return box;
  }

  /** I nomi sopra gli apparecchi collegati; chi non c'entra è in rosso. */
  function deviceTags(): HTMLElement[] {
    return scene.spots().map((spot) => {
      const name = spot.id === 'guest' ? 'visitor' : spot.id.replace(/-\d$/, '');
      const tag = make('span', `net-tag net-device net-${name}`, t(`net.device.${name}`));
      tag.dataset.spot = spot.id;
      if (spot.id === 'guest') tag.append(make('small', '', t('net.devices.guest')));
      return tag;
    });
  }

  function password(state: NetState): HTMLElement {
    const choices = group(
      'net-passwords',
      ...PASSWORDS.map((id) => {
        const card = key(t(`net.password.${id}`), `password-${id}`, { type: 'password', id }, 'net-password');
        card.setAttribute('aria-pressed', String(state.password === id));
        return card;
      }),
    );
    const level = state.password ? STRENGTH[state.password] : -1;
    const meter = make('div', 'net-meter');
    meter.dataset.level = String(level);
    meter.append(make('span'), make('span'), make('span'));
    const words = make(
      'p',
      'net-strength',
      t(state.password ? `net.strength.${level}` : 'net.strength.none'),
    );
    words.setAttribute('role', 'status');
    const second = key(t(state.second ? 'net.second.on' : 'net.second.off'), 'second', { type: 'second' });
    second.setAttribute('aria-pressed', String(state.second));
    return group(
      'net-card net-access',
      choices,
      make('h4', '', t('net.strength.label')),
      meter,
      words,
      second,
    );
  }

  function mail(state: NetState): HTMLElement {
    const part = (id: string, label: string, className = '') => {
      const node = key(label, `part-${id}`, { type: 'flag', id }, `net-part ${className}`.trim());
      if (state.found.includes(id)) node.classList.add('net-flagged');
      return node;
    };
    const link = part('link', t('net.mail.link'), 'net-mail-link');
    link.append(make('small', '', t('net.mail.target')));
    const card = group(
      'net-mail',
      group('net-mail-head', make('span', '', t('net.mail.from')), part('mittente', t('net.mail.mittente'))),
      make('h4', '', t('net.mail.subject')),
      part('saluto', t('net.mail.saluto')),
      part('fretta', t('net.mail.fretta')),
      part('richiesta', t('net.mail.richiesta')),
      link,
      part('firma', t('net.mail.firma')),
    );
    const found = group(
      'net-clues',
      ...state.found.map((id) => make('p', 'cg-display', t(`net.clue.${id}`))),
    );
    const box = group('net-post', card, found);
    return box;
  }

  function replies(state: NetState): HTMLElement {
    return group(
      'net-replies',
      ...REPLIES.map((id) => {
        const choice = key(t(`net.reply.${id}`), `reply-${id}`, { type: 'reply', id });
        choice.setAttribute('aria-pressed', String(state.reply === id));
        return choice;
      }),
    );
  }

  function draw(state: NetState, types: readonly string[] | undefined): void {
    const active = document.activeElement as HTMLElement | null;
    const focused = active && root.contains(active) ? active.dataset.key : undefined;
    root.dataset.module = shownModule;

    const onLine = shownModule === 'viaggio' || shownModule === 'chiaro';
    const next: Layout = onLine ? 'line' : shownModule === 'rete' ? 'home' : 'desk';
    const looking = shownModule === 'chiaro';
    scene.show(next, state, looking);
    arrange(next);

    let labels: HTMLElement[] = [];
    let below: HTMLElement[] = [];
    let panel: HTMLElement | null = null;
    if (onLine) {
      labels = lineTags(state, looking);
      below = [lens(state, looking)];
      if (looking && (state.sealed || types?.includes('seal'))) {
        const seal = key(
          t(state.sealed ? 'net.seal.on' : 'net.seal.off'),
          'seal',
          { type: 'seal' },
          'cg-btn net-seal',
        );
        seal.setAttribute('aria-pressed', String(state.sealed));
        below.push(seal);
      }
    } else if (shownModule === 'rete') {
      labels = deviceTags();
      below = [router(state)];
    } else if (shownModule === 'password') panel = password(state);
    else {
      panel = mail(state);
      if ((types?.includes('reply') ?? true) || state.reply) below = [replies(state)];
    }
    tags.replaceChildren(...labels);
    screen.replaceChildren(...(panel ? [panel] : []));
    screen.hidden = !panel;
    tray.replaceChildren(...below);
    tray.hidden = below.length === 0;
    stage.update(0);
    placeTags();

    if (focused !== undefined && !root.contains(document.activeElement))
      (root.querySelector<HTMLElement>(`[data-key="${focused}"]:not(:disabled)`) ?? space.surface).focus();
  }

  const host = make('div');
  space.side.append(host);
  const guide: Guide = createGuide(
    host,
    { game, activityId },
    {
      prefix: 'net',
      safetyShortKey: 'net.safety.short',
      targets: actionTargets,
      readout(value, moduleIndex) {
        if (moduleIndex !== 2) return null;
        return group(
          'cg-activity-readout',
          make('span', '', game.text('net.readout.strangers', { n: strangers(value as NetState) })),
        );
      },
      selfControls(step) {
        const type = step?.actionTypes[0];
        if (!type) return null;
        return group('cg-activity-self', make('p', 'cg-activity-touch', t(`net.act.${type}.how`)));
      },
      celebrate: () => stage.zoom(0.85),
      react(action, outcome) {
        const failed = !outcome.accepted;
        const key = outcome.completed ? undefined : outcome.feedbackKey;
        return {
          feedback: key ? [t(key)] : [],
          failed,
          cue: failed ? 'try-again' : action.type === 'flag' ? 'part-pick' : 'part-place',
        };
      },
      onView({ state, highlights, moduleId, step }) {
        highlighted = highlights;
        if (moduleId) shownModule = moduleId;
        draw(state as NetState, step?.actionTypes);
      },
    },
  );
  guide.start();

  return {
    view: { scene: stage.scene, camera: stage.camera },
    update(delta) {
      stage.update(delta);
      scene.update(delta);
      placeTags();
    },
    dispose() {
      guide.dispose();
      stage.dispose();
      root.remove();
      space.dispose();
    },
  };
}
