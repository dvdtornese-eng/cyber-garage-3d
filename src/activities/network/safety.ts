// Sicurezza e reti: apparecchi, tratti, router, password e posta da toccare. Le regole stanno nella simulazione.

import '../studio/board.css';
import './safety.css';
import type { ExperienceInstance, GameContext, Id, SimAction, TextKey } from '../../contracts';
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
  space.surface.append(root);

  let highlighted: readonly string[] = [];
  let shownModule = 'viaggio';

  function key(label: string, id: string, action: SimAction, className = 'cg-btn'): HTMLButtonElement {
    const node = button(label, id, () => act(action), className);
    node.classList.toggle('net-hint', highlighted.includes(id));
    return node;
  }

  /** Gli apparecchi in fila, con i tratti fra l'uno e l'altro. */
  function line(state: NetState, looking: boolean): HTMLElement {
    const row = make('div', 'net-line');
    NODES.forEach((id, i) => {
      const node = key(t(`net.node.${id}`), `node-${id}`, { type: 'hop', id }, 'net-node');
      node.dataset.node = id;
      // La busta sta sull'ultima tappa raggiunta.
      if (!looking && state.reached === i + 1) node.classList.add('net-here');
      if (!looking && state.reached > i) node.classList.add('net-done');
      row.append(node);
      const link = LINKS[i];
      if (!link) return;
      const way = key(t(`net.link.${link}`), `link-${link}`, { type: 'inspect', id: link }, 'net-link');
      if (looking && (state.sealed || state.inspected.includes(link)))
        way.classList.add(readable(state, link) ? 'net-open' : 'net-closed');
      if (!looking && state.reached > i + 1) way.classList.add('net-done');
      row.append(way);
    });
    return row;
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
          game.text('net.lens.sees', {
            link: t(`net.link.${link}`),
            what: t(open ? 'net.message' : 'net.scrambled'),
          }),
        ),
      );
    }
    return panel;
  }

  function router(state: NetState): HTMLElement {
    const box = make('div', 'net-card');
    box.append(make('h4', '', t('net.node.router')));
    for (const setting of Object.keys(ROUTER) as Setting[]) {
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

  function devices(state: NetState): HTMLElement {
    const guests = state.router.guest === 'on';
    const list = (title: TextKey, names: string[]) => {
      const items = names.map((name) =>
        make('li', name === 'stranger' ? 'net-stranger' : '', t(`net.device.${name}`)),
      );
      const ul = make('ul', 'net-devices');
      ul.append(...items);
      return group('net-card', make('h4', '', t(title)), ul);
    };
    const main = [
      'yours',
      'printer',
      ...(guests ? [] : ['visitor']),
      ...Array<string>(strangers(state)).fill('stranger'),
    ];
    return group(
      'net-networks',
      list('net.devices.main', main),
      ...(guests ? [list('net.devices.guest', ['visitor'])] : []),
    );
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

  function mail(state: NetState, replying: boolean): HTMLElement {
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
    if (replying || state.reply)
      box.append(
        group(
          'net-replies studio-tray',
          ...REPLIES.map((id) => {
            const choice = key(t(`net.reply.${id}`), `reply-${id}`, { type: 'reply', id });
            choice.setAttribute('aria-pressed', String(state.reply === id));
            return choice;
          }),
        ),
      );
    return box;
  }

  function draw(state: NetState, types: readonly string[] | undefined): void {
    const active = document.activeElement as HTMLElement | null;
    const focused = active && root.contains(active) ? active.dataset.key : undefined;
    root.dataset.module = shownModule;

    if (shownModule === 'viaggio' || shownModule === 'chiaro') {
      const looking = shownModule === 'chiaro';
      const parts = [line(state, looking), lens(state, looking)];
      if (looking && (state.sealed || types?.includes('seal'))) {
        const seal = key(
          t(state.sealed ? 'net.seal.on' : 'net.seal.off'),
          'seal',
          { type: 'seal' },
          'cg-btn net-seal',
        );
        seal.setAttribute('aria-pressed', String(state.sealed));
        parts.push(seal);
      }
      root.replaceChildren(...parts);
    } else if (shownModule === 'rete') root.replaceChildren(group('net-home', router(state), devices(state)));
    else if (shownModule === 'password') root.replaceChildren(password(state));
    else root.replaceChildren(mail(state, types?.includes('reply') ?? true));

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
    dispose() {
      guide.dispose();
      root.remove();
      space.dispose();
    },
  };
}
