// La lavagna di sughero: le prove di carta appuntate, i fili arancioni, le persone e la piantina dei minuti.

import { key, make } from '../shell/dom';
import type { ShellContext } from '../shell/types';
import { clock, WALK, type Game, type Pair, type Proof } from './logic';
import './board.css';

const NS = 'http://www.w3.org/2000/svg';

export function createBoard(
  host: HTMLElement,
  game: Game,
  t: ShellContext['t'],
  onPerson: (who: number) => void,
) {
  const { proofs, level } = game;
  const columns = Math.ceil(proofs.length / 2);
  const name = (who: number) => t(`npc.${game.people[who]}.name`);
  const root = make('div', 'cn');
  const side = make('div', 'cn-side');
  const people = make('div', 'cn-people');
  const chips = game.people.map((_, who) =>
    key(name(who), `who-${who}`, () => onPerson(who), 'cg-btn cn-chip'),
  );
  chips.forEach((chip) => chip.setAttribute('aria-pressed', 'false'));
  people.append(...chips);
  side.append(make('p', 'cn-case', t(`mg-conti.case.${game.story}`)), people);

  // La piantina: i minuti partono dal posto della prova che si ha in mano.
  const map = make('div', 'cn-map');
  const from = make('p', 'cn-from', t('mg-conti.map'));
  const rooms = WALK.map((_, place) => {
    const room = make('span', 'cn-room', t(`mg-conti.place.${place}`));
    const minutes = make('b', '', '–');
    room.append(minutes);
    map.append(room);
    return { room, minutes };
  });
  if (level.walk) side.append(from, map);
  const misses = make('p', 'cn-misses');
  side.append(misses);

  const board = make('div', 'cn-board');
  board.style.setProperty('--columns', String(columns));

  function face(proof: Proof): HTMLElement[] {
    const parts = [
      make('span', 'cn-kind', t(`mg-conti.src.${proof.source}`)),
      make('b', 'cn-time', clock(proof.time + proof.off)),
      make('span', 'cn-who', proof.who < 0 ? t('mg-conti.nobody') : name(proof.who)),
      make('span', 'cn-where', t(`mg-conti.place.${proof.place}`)),
    ];
    if (proof.off) parts.push(make('span', 'cn-clock', t(`mg-conti.clock.${proof.source}`)));
    return parts;
  }

  const cards = proofs.map((proof, i) => {
    const card = key('', `proof-${i}`, () => {}, `cn-card cn-${proof.source}`);
    card.dataset.at = String(i);
    card.style.setProperty('--tilt', `${((i * 37) % 5) - 2}deg`);
    card.append(...face(proof));
    return card;
  });
  const threads = document.createElementNS(NS, 'svg');
  threads.setAttribute('class', 'cn-threads');
  threads.setAttribute('aria-hidden', 'true');
  const zoom = make('div', 'cn-zoom');
  zoom.hidden = true;
  board.append(...cards, threads, zoom);
  root.append(side, board);
  host.append(root);

  /** La puntina di una carta, in percentuale della lavagna. */
  const pin = (i: number) =>
    [`${(((i % columns) + 0.5) / columns) * 100}%`, `${Math.floor(i / columns) * 50 + 5}%`] as const;

  return {
    cards,
    chips,
    columns,
    threads(pairs: readonly Pair[]): void {
      threads.replaceChildren(
        ...pairs.map(([a, b]) => {
          const line = document.createElementNS(NS, 'line');
          const [x1, y1] = pin(a);
          const [x2, y2] = pin(b);
          for (const [k, v] of Object.entries({ x1, y1, x2, y2 })) line.setAttribute(k, v);
          return line;
        }),
      );
    },
    origin(at: number | null): void {
      if (!level.walk) return;
      const here = at === null ? null : proofs[at]!.place;
      from.textContent =
        here === null ? t('mg-conti.map') : t('mg-conti.map-from', { from: t(`mg-conti.from.${here}`) });
      rooms.forEach(({ room, minutes }, place) => {
        room.classList.toggle('cn-here', place === here);
        minutes.textContent = here === null ? '–' : `${WALK[here]![place]}′`;
      });
    },
    misses(): void {
      misses.textContent = t(game.limit === Infinity ? 'mg-conti.misses' : 'mg-conti.misses-of', {
        n: game.misses,
        max: game.limit,
      });
    },
    /** La prova ingrandita, finché si tiene premuto. */
    zoom(at: number | null): void {
      zoom.hidden = at === null;
      if (at === null) return;
      zoom.className = `cn-zoom cn-${proofs[at]!.source}`;
      zoom.replaceChildren(...face(proofs[at]!));
    },
  };
}
