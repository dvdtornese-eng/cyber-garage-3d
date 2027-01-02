// La finestra del Libretto: quattro pagine, e ogni voce porta da qualche parte.

import './journal.css';
import mapUrl from '../../assets/ui/libretto-mappa.webp?url';
import type { GameContext, Id, InteractionTarget, TextKey } from '../../contracts';
import { OPEN_ALL_CONTENT } from '../../content/unlock';
import { restarted, skillState } from '../../contracts/progress';
import { el, svg } from '../dom';
import { LOTS, MAP_SIZE, type Point } from './layout';
import {
  continueWith,
  diary,
  favoursWon,
  districts,
  openFavours,
  opensAfter,
  opensHere,
  type Building,
  type District,
  type Item,
} from './model';

const TABS = ['map', 'diary', 'album', 'skills'] as const;
type Tab = (typeof TABS)[number];

export interface Journal {
  open(courseId?: Id): void;
  close(): void;
  readonly isOpen: boolean;
}

function button(label: string, onClick: () => void, className = 'cg-btn'): HTMLButtonElement {
  const node = el('button', className, label);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

export function createJournal(game: GameContext): Journal {
  const t = (key: TextKey, values?: Record<string, string | number>) => game.text(key, values);
  let dialog: HTMLDialogElement | null = null;
  let tab: Tab = 'map';
  /** La finestra accesa: corso e posto. */
  let picked: { courseId: Id; index: number } | null = null;

  const close = () => dialog?.close();

  /** Chiude e porta davanti al posto; poi, se serve, lo apre. */
  async function go(target: InteractionTarget, open: boolean, note: HTMLElement): Promise<void> {
    const shown = dialog;
    // Il viaggio si chiede dal mondo: la finestra si nasconde e torna solo se non ci si arriva.
    shown?.close();
    const arrived = await game.goTo(target);
    if (arrived) {
      if (open) await game.open(target);
      return;
    }
    if (opensHere(target, game.content)) return void game.open(target);
    show();
    const status = dialog?.querySelector<HTMLElement>('.cg-journal-status');
    status?.replaceChildren(t('journal.locked'));
    if (note.isConnected) note.focus();
  }

  function redo(activityId: Id): void {
    const activity = game.content.activities.get(activityId)!;
    const simulation = game.content.simulations.get(activity.simulationId)!;
    game.save.update((draft) => {
      draft.activities[activityId] = restarted(activity, simulation, draft.activities[activityId]!);
    });
  }

  /** Il tasto che quella voce merita. */
  function action(item: Item): HTMLElement {
    if (item.state === 'closed') {
      const first = opensAfter(item.target, game.content);
      return el(
        'span',
        'cg-journal-hint',
        first ? t('journal.opens-after', { title: t(first) }) : t('journal.opens-later'),
      );
    }
    const done = item.state === 'done';
    const here = opensHere(item.target, game.content) ? 'activity.begin' : 'journal.go';
    const label = t(done && item.target.kind === 'activity' ? 'journal.redo' : here);
    const node = button(label, () => {
      if (done && item.target.kind === 'activity') redo(item.target.activityId);
      void go(item.target, done, node);
    });
    return node;
  }

  const line = (item: Item, extra = ''): HTMLElement => {
    const row = el('div', 'cg-journal-line');
    row.append(el('span', '', `${t(item.nameKey)}${extra}`), action(item));
    return row;
  };

  /** Una finestra sulla facciata: il tasto è il rettangolo attorno, il disegno segue la prospettiva. */
  function pane(course: Building['course'], item: Item, index: number, corners: readonly Point[]) {
    const node = button(
      '',
      () => {
        picked = { courseId: course.id, index };
        render(`${course.id}-${index}`);
      },
      'cg-campus-window',
    );
    const xs = corners.map(([x]) => x);
    const ys = corners.map(([, y]) => y);
    const left = Math.min(...xs);
    const top = Math.min(...ys);
    const width = Math.max(...xs) - left;
    const height = Math.max(...ys) - top;
    const percent = (value: number) => `${(value * 100).toFixed(2)}%`;
    Object.assign(node.style, {
      left: percent(left),
      top: percent(top),
      width: percent(width),
      height: percent(height),
    });
    const shape = el('span');
    shape.style.clipPath = `polygon(${corners
      .map(([x, y]) => `${percent((x - left) / width)} ${percent((y - top) / height)}`)
      .join(',')})`;
    node.append(shape);
    node.dataset.state = item.state;
    node.dataset.key = `${course.id}-${index}`;
    node.title = t(item.nameKey);
    node.setAttribute('aria-label', `${t(item.nameKey)}: ${t(`journal.state.${item.state}`)}`);
    node.setAttribute('aria-pressed', String(picked?.courseId === course.id && picked.index === index));
    return node;
  }

  /** Il campus di sbieco: finestre accese sui corsi, in ombra i quartieri che non si conoscono. */
  function campus(all: readonly District[]): HTMLElement {
    const board = el('div', 'cg-campus');
    const image = el('img');
    image.src = mapUrl;
    image.alt = '';
    const shade = svg('svg', {
      viewBox: `0 0 ${MAP_SIZE.width} ${MAP_SIZE.height}`,
      'aria-hidden': 'true',
    });
    board.append(image, shade);
    for (const { subject, buildings, loose } of all) {
      const lot = LOTS[subject];
      // Una materia senza quartiere disegnato non ha posto sulla mappa.
      if (!lot) continue;
      const items = [...buildings.flatMap((building) => building.windows), ...loose];
      const unknown = items.every((item) => item.state === 'closed');
      if (unknown)
        shade.append(
          svg('path', { d: lot.shade, class: items.length ? 'cg-campus-shut' : 'cg-campus-empty' }),
        );
      // Più corsi nello stesso quartiere si dividono i posti sulla facciata, in ordine.
      const panes = buildings.flatMap(({ course, windows }) =>
        windows.map((item, index) => ({ course, item, index })),
      );
      panes.slice(0, lot.slots.length).forEach(({ course, item, index }, at) => {
        // Con una o due finestre la facciata resta simmetrica.
        const slot = panes.length === 1 ? 1 : panes.length === 2 ? at * 2 : at;
        board.append(pane(course, item, index, lot.slots[slot]!));
      });
      const name = el('span', 'cg-campus-tag', t(`subject.${subject}`));
      if (unknown) name.classList.add('cg-campus-dim');
      name.style.left = `${lot.label[0] * 100}%`;
      name.style.top = `${lot.label[1] * 100}%`;
      board.append(name);
    }
    return board;
  }

  /** Sotto la mappa: il corso della finestra scelta. */
  function card(all: readonly District[]): HTMLElement {
    const node = el('div', 'cg-campus-card');
    node.setAttribute('role', 'group');
    const found = all
      .flatMap((district) => district.buildings)
      .find((building) => building.course.id === picked?.courseId);
    const item = found?.windows[picked!.index];
    if (!found || !item) {
      node.append(el('p', 'cg-journal-hint', t('journal.pick')));
      return node;
    }
    const { course, missing } = found;
    node.setAttribute('aria-label', t(course.titleKey));
    const left =
      missing === 0
        ? t('journal.course-done')
        : missing === 1
          ? t('journal.missing.one')
          : t('journal.missing.many', { n: missing });
    const head = el('div', 'cg-journal-line');
    head.append(el('h4', '', t(course.titleKey)), el('span', 'cg-journal-hint', left));
    node.append(head, line(item));
    if (missing > 0) {
      const followed = game.save.state.course === course.id;
      const follow = button(t(followed ? 'journal.following' : 'journal.follow'), () => {
        game.save.update((draft) => {
          draft.course = course.id;
        });
        render('follow');
      });
      follow.dataset.key = 'follow';
      follow.setAttribute('aria-pressed', String(followed));
      node.append(follow);
    }
    return node;
  }

  function mapPage(): Node[] {
    const save = game.save.state;
    const top = el('div', 'cg-journal-continue cg-display');
    const next = continueWith(save, game.content);
    if (next) {
      const words = el('div');
      words.append(
        el('strong', '', t('journal.continue', { title: t(next.item.nameKey) })),
        el('span', '', t(next.course.titleKey)),
      );
      const go = action(next.item);
      go.className = 'cg-btn cg-btn-primary';
      go.dataset.key = 'continue';
      top.append(words, go);
    } else top.append(el('strong', '', t('journal.all-done')));

    const all = districts(save, game.content);
    // La mappa a tutta pagina; a destra da dove continuare, il corso scelto e ciò che c'è d'altro.
    const side = el('div', 'cg-journal-side');
    side.append(top, card(all));
    const sheet = el('div', 'cg-journal-map');
    sheet.append(campus(all), side);
    const nodes: Node[] = [sheet];

    const loose = all.flatMap((district) => district.loose);
    const favours = openFavours(save, game.content);
    if (favours.length) {
      const asked = el('section', 'cg-journal-favours');
      asked.append(el('h3', '', t('journal.favours')));
      for (const favour of favours) {
        const name = game.content.npcs.get(favour.npcId)?.nameKey;
        const row = el('div', 'cg-journal-line');
        row.append(
          el('span', '', t('journal.favour', { title: t(favour.titleKey), name: name ? t(name) : '' })),
          action({ target: favour.target, nameKey: favour.titleKey, state: 'open' }),
        );
        asked.append(row);
      }
      side.append(asked);
    }
    if (loose.length) {
      const other = el('section', 'cg-journal-favours');
      other.append(el('h3', '', t('journal.loose')), ...loose.map((item) => line(item)));
      side.append(other);
    }
    return nodes;
  }

  /** Una riga del Diario, col timbro come su un libretto vero. */
  function page(date: string, when: string, title: TextKey, words: string, item: Item): HTMLElement {
    const entry = el('li');
    const stamp = el('span', 'cg-journal-stamp');
    stamp.setAttribute('aria-hidden', 'true');
    stamp.append(el('b', '', t('journal.stamp')), el('span', '', date));
    const text = el('div', 'cg-journal-words');
    text.append(el('span', 'cg-journal-date', when), el('strong', '', t(title)), el('span', '', words));
    entry.append(stamp, text, action(item));
    return entry;
  }

  function diaryPage(): Node[] {
    const save = game.save.state;
    const pages = diary(save, game.content);
    const favours = favoursWon(save, game.content);
    if (!pages.length && !favours.length) return [el('p', 'cg-journal-hint', t('journal.diary.empty'))];
    const format = new Intl.DateTimeFormat('it', { day: 'numeric', month: 'long' });
    const list = el('ol', 'cg-journal-diary');
    for (const { activity, at } of pages) {
      const date = at === null ? '' : format.format(at);
      const learned = activity.learnedKeys?.[0];
      list.append(
        page(
          date,
          date || t('journal.before'),
          activity.titleKey,
          learned ? t('journal.can', { text: t(learned) }) : '',
          {
            target: { kind: 'activity', activityId: activity.id },
            nameKey: activity.titleKey,
            state: 'done',
          },
        ),
      );
    }
    for (const favour of favours) {
      const name = game.content.npcs.get(favour.npcId)?.nameKey;
      list.append(
        page('', t('journal.diary.favour', { name: name ? t(name) : '' }), favour.titleKey, '', {
          target: favour.target,
          nameKey: favour.titleKey,
          state: 'done',
        }),
      );
    }
    return [list];
  }

  function albumPage(): Node[] {
    const save = game.save.state;
    const nodes: Node[] = [];
    // Finché è tutto sbloccato si vedono tutti i giochi; poi soltanto quelli trovati.
    const games = [...game.content.minigames.values()].flatMap((definition) => {
      const progress = save.minigames[definition.id];
      return progress || OPEN_ALL_CONTENT ? [{ definition, progress }] : [];
    });
    if (games.length) {
      const list = el('div', 'cg-journal-stickers');
      for (const { definition, progress } of games) {
        const card = el('div', 'cg-journal-sticker');
        card.append(
          el('strong', '', t(definition.titleKey)),
          el('span', '', t(definition.placeKey)),
          el(
            'span',
            '',
            progress?.reached
              ? t('journal.games.level', { n: progress.reached })
              : t(progress ? 'journal.games.found' : 'journal.games.new'),
          ),
        );
        const again = button(
          t(progress ? 'journal.replay' : 'journal.play'),
          () => void go({ kind: 'play', minigameId: definition.id }, true, again),
        );
        card.append(again);
        list.append(card);
      }
      nodes.push(
        el('h3', '', t(OPEN_ALL_CONTENT ? 'journal.games.all' : 'journal.games', { n: games.length })),
        list,
      );
    }
    const secrets = [...game.content.discoveries.values()];
    if (secrets.length) {
      const list = el('div', 'cg-journal-stickers');
      for (const secret of secrets) {
        const found = secret.id in save.discoveries;
        const card = el('div', 'cg-journal-sticker');
        if (found) card.append(el('strong', '', t(secret.titleKey)), el('span', '', t(secret.storyKey)));
        else {
          card.classList.add('cg-journal-dark');
          card.append(el('strong', '', '?'), el('span', '', t('journal.clue', { clue: t(secret.clueKey) })));
        }
        list.append(card);
      }
      nodes.push(el('h3', '', t('journal.secrets')), list);
    }
    return nodes.length ? nodes : [el('p', 'cg-journal-hint', t('journal.album.empty'))];
  }

  function skillsPage(): Node[] {
    const save = game.save.state;
    const list = el('ul', 'cg-journal-skills');
    for (const skill of game.content.skills.values()) {
      const state = skillState(skill.id, save, game.content);
      if (state === 'unknown') continue;
      const entry = el('li', '', t(skill.nameKey));
      entry.append(el('span', 'cg-journal-badge', t(`journal.skill.${state}`)));
      list.append(entry);
    }
    // Senza competenze scritte, valgono le frasi dei finali.
    if (!list.childElementCount)
      for (const { activity } of diary(save, game.content))
        for (const key of activity.learnedKeys ?? [])
          list.append(el('li', '', t('journal.can', { text: t(key) })));
    return list.childElementCount ? [list] : [el('p', 'cg-journal-hint', t('journal.skills.empty'))];
  }

  function copies(): HTMLElement {
    const status = el('p', 'cg-journal-status');
    status.setAttribute('role', 'status');
    const save = button(t('journal.copy.save'), () => {
      const link = el('a');
      link.href = URL.createObjectURL(new Blob([game.save.copy()], { type: 'application/json' }));
      link.download = 'cyber-garage-copia.json';
      link.click();
      URL.revokeObjectURL(link.href);
    });
    const file = el('input');
    file.type = 'file';
    file.accept = '.json,application/json';
    file.hidden = true;
    file.addEventListener('change', async () => {
      const [chosen] = file.files ?? [];
      if (!chosen) return;
      const result = await game.save.restore(await chosen.text());
      if (result === 'ok') location.reload();
      else status.textContent = t(`journal.copy.${result}`);
      file.value = '';
    });
    const load = button(t('journal.copy.load'), () => file.click());
    const row = el('div', 'cg-journal-copies');
    row.append(save, load, file, status);
    return row;
  }

  function render(focus?: string): void {
    if (!dialog) return;
    const head = el('header');
    const tabs = el('div', 'cg-journal-tabs');
    tabs.setAttribute('role', 'tablist');
    for (const name of TABS) {
      const node = button(
        t(`journal.tab.${name}`),
        () => {
          tab = name;
          render(`tab-${name}`);
        },
        'cg-journal-tab',
      );
      node.dataset.key = `tab-${name}`;
      node.setAttribute('role', 'tab');
      node.setAttribute('aria-selected', String(name === tab));
      tabs.append(node);
    }
    head.append(el('h2', '', t('journal.title')), tabs, button(t('journal.close'), close));
    const body = el('div', 'cg-journal-page');
    body.setAttribute('role', 'tabpanel');
    body.tabIndex = 0;
    body.append(...{ map: mapPage, diary: diaryPage, album: albumPage, skills: skillsPage }[tab]());
    const scroll = dialog.querySelector('.cg-journal-page')?.scrollTop ?? 0;
    dialog.replaceChildren(head, body, copies());
    body.scrollTop = scroll;
    const wanted = focus ? dialog.querySelector<HTMLElement>(`[data-key="${focus}"]`) : null;
    (wanted ?? dialog.querySelector<HTMLElement>('[data-key="continue"]') ?? body).focus();
  }

  function show(): void {
    if (dialog) return;
    const node = el('dialog', 'cg-journal cg-frame');
    node.setAttribute('aria-label', t('journal.title'));
    node.addEventListener('close', () => {
      node.remove();
      if (dialog === node) dialog = null;
    });
    node.addEventListener('keydown', (event) => {
      // Le frecce passano da una pagina all'altra.
      const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      const on = (event.target as HTMLElement).getAttribute('role') === 'tab';
      if (step && on) {
        tab = TABS[(TABS.indexOf(tab) + step + TABS.length) % TABS.length]!;
        render(`tab-${tab}`);
      } else if (event.key.toLowerCase() === 'l' && !event.repeat) close();
      else return;
      event.preventDefault();
    });
    document.body.append(node);
    dialog = node;
    node.showModal();
    render();
  }

  return {
    open(courseId) {
      tab = 'map';
      picked = courseId ? { courseId, index: 0 } : null;
      show();
    },
    close,
    get isOpen() {
      return dialog !== null;
    },
  };
}
