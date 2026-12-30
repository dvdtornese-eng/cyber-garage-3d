// La pianta dell'area: la mini-mappa rotonda e la mappa grande usano lo stesso disegno.

import { meetsAll, type GameContext, type AreaDefinition, type InteractableDefinition } from '../contracts';
import { el, svg } from './dom';
import { arrowDegrees, createProjection, footprint, placeNames } from './map';

export interface Plan {
  element: SVGElement;
  /** Sposta la freccia del giocatore. */
  player(x: number, z: number, heading: number): void;
}

const isExit = (station: InteractableDefinition) =>
  station.actions.some((action) => action.kind === 'travel');

const isOpen = (game: GameContext, station: InteractableDefinition) =>
  station.availability === 'ready' && meetsAll(station.requires, game.save.state);

/** Corpo dei nomi, nelle unità del disegno: lo stesso di .cg-map-name. */
const NAME_SIZE = 4.2;

/** Forme diverse per cose diverse: non si distinguono solo dal colore. */
function marker(game: GameContext, station: InteractableDefinition, size: number): SVGElement {
  if (isExit(station))
    return svg('path', {
      d: `M0 ${-size * 1.3}L${size * 1.3} 0L0 ${size * 1.3}L${-size * 1.3} 0Z`,
      class: 'cg-map-exit',
    });
  return svg('rect', {
    x: -size,
    y: -size,
    width: size * 2,
    height: size * 2,
    rx: size / 3,
    class: isOpen(game, station) ? 'cg-map-station' : 'cg-map-soon',
  });
}

export function drawPlan(game: GameContext, area: AreaDefinition, round: boolean): Plan {
  const view = createProjection(area.bounds, round);
  const size = round ? 3.4 : 3;
  const pad = 5;
  const element = svg('svg', {
    viewBox: round ? '0 0 100 100' : `${-pad} ${-pad} ${view.width + pad * 2} ${view.height + pad * 2}`,
    class: 'cg-plan',
    'aria-hidden': 'true',
  });
  element.append(
    svg('rect', {
      x: view.x(area.bounds.min[0]),
      y: view.y(area.bounds.min[1]),
      width: view.width,
      height: view.height,
      rx: 4,
      class: 'cg-map-floor',
    }),
  );
  for (const collider of area.colliders) {
    const [tag, shape] = footprint(view, collider);
    element.append(svg(tag, { ...shape, class: 'cg-map-obstacle' }));
  }

  area.interactables.forEach((station, index) => {
    const [x, , z] = station.position;
    const group = svg('g', { transform: `translate(${view.x(x)} ${view.y(z)})` });
    group.append(marker(game, station, round ? size : size * 1.25));
    if (!round) {
      const number = svg('text', { class: 'cg-map-number', 'text-anchor': 'middle', dy: '.36em' });
      number.textContent = String(index + 1);
      group.append(number);
    }
    element.append(group);
  });

  for (const id of area.npcIds) {
    const npc = game.content.npcs.get(id);
    if (!npc) continue;
    const [x, , z] = npc.start.position;
    element.append(svg('circle', { cx: view.x(x), cy: view.y(z), r: size * 0.85, class: 'cg-map-npc' }));
  }

  // Nella mini-mappa i nomi sarebbero illeggibili: stanno solo nella mappa grande.
  if (!round) {
    const spots = area.interactables.map(({ position, labelKey }) => ({
      x: view.x(position[0]),
      y: view.y(position[2]),
      text: game.text(labelKey),
    }));
    placeNames(spots, view, NAME_SIZE).forEach((at, index) => {
      if (!at) return;
      const name = svg('text', { ...at, class: 'cg-map-name', 'text-anchor': 'middle' });
      name.textContent = spots[index]!.text;
      element.append(name);
    });
  }

  const arrow = svg('path', {
    d: 'M0 -7 L5 6 L0 3 L-5 6 Z',
    class: 'cg-map-me',
  });
  element.append(arrow);

  return {
    element,
    player(x, z, heading) {
      arrow.setAttribute(
        'transform',
        `translate(${view.x(x)} ${view.y(z)}) rotate(${arrowDegrees(heading)})`,
      );
    },
  };
}

/** Elenco scritto accanto alla mappa grande: i numeri corrispondono ai segni sulla pianta. */
export function drawLegend(game: GameContext, area: AreaDefinition): HTMLElement {
  const legend = el('div', 'cg-legend');
  if (area.interactables.length > 0) {
    const list = el('ol', 'cg-legend-places');
    area.interactables.forEach((station, index) => {
      const item = el('li');
      const number = el(
        'span',
        isExit(station) ? 'cg-key cg-key-exit' : isOpen(game, station) ? 'cg-key' : 'cg-key cg-key-soon',
        String(index + 1),
      );
      number.setAttribute('aria-hidden', 'true');
      item.append(number, el('span', 'cg-legend-name', game.text(station.labelKey)));
      if (station.availability === 'soon') item.append(el('span', 'cg-chip', game.text('common.soon')));
      else if (!isOpen(game, station)) item.append(el('span', 'cg-chip', game.text('ui.prompt.locked')));
      else if (isExit(station)) item.append(el('span', 'cg-chip', game.text('ui.map.exit')));
      list.append(item);
    });
    legend.append(el('h3', '', game.text('ui.map.places')), list);
  }
  const people = area.npcIds.flatMap((id) => game.content.npcs.get(id) ?? []);
  if (people.length > 0) {
    const list = el('ul');
    for (const npc of people) {
      const item = el('li');
      item.append(el('span', 'cg-dot'), el('span', 'cg-legend-name', game.text(npc.nameKey)));
      list.append(item);
    }
    legend.append(el('h3', '', game.text('ui.map.people')), list);
  }
  const you = el('p', 'cg-legend-you');
  const arrow = svg('svg', { viewBox: '-8 -9 16 18', class: 'cg-icon', 'aria-hidden': 'true' });
  arrow.append(svg('path', { d: 'M0 -7 L5 6 L0 3 L-5 6 Z', class: 'cg-map-me' }));
  you.append(arrow, el('span', '', game.text('ui.map.you')));
  legend.append(you);
  return legend;
}
