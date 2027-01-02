// La pianta dell'area: la mini-mappa rotonda e la mappa grande usano lo stesso disegno.

import type { GameContext, AreaDefinition, InteractableDefinition } from '../contracts';
import { nextStep } from '../contracts/progress';
import { otherFloor } from '../world/garage/floors';
import { isKnown, missing, requirementText, zoneAt, ZONES, type Zone } from './discovery';
import { el, svg } from './dom';
import {
  arrowDegrees,
  createProjection,
  footprint,
  nameWidth,
  placeNames,
  wrapName,
  type Projection,
} from './map';
import { isTouchScreen, touchRoom } from './telefono';

export interface Plan {
  element: SVGElement;
  /** Sposta la freccia del giocatore. */
  player(x: number, z: number, heading: number): void;
}

const isExit = (station: InteractableDefinition) =>
  station.actions.some((action) => action.kind === 'travel');

const isOpen = (game: GameContext, station: InteractableDefinition) =>
  station.availability === 'ready' && game.meets(station.requires);

/** true se il punto sta in una zona non ancora scoperta. */
function isCovered(game: GameContext, area: AreaDefinition, x: number, z: number): boolean {
  const zone = zoneAt(ZONES[area.id] ?? [], x, z);
  return zone !== null && !isKnown(game.save.state, area.id, zone.id);
}

/** Posti e persone che la mappa può mostrare. */
const visibleStations = (game: GameContext, area: AreaDefinition) =>
  area.interactables.filter(
    ({ position, secret }) => !secret && !isCovered(game, area, position[0], position[2]),
  );
const visiblePeople = (game: GameContext, area: AreaDefinition) =>
  area.npcIds
    .flatMap((id) => game.content.npcs.get(id) ?? [])
    .filter(({ start }) => !isCovered(game, area, start.position[0], start.position[2]));

/** Lucchetto, disegnato attorno all'origine. */
function padlock(): SVGElement {
  const lock = svg('g', { class: 'cg-map-lock' });
  lock.append(
    svg('path', { d: 'M-2.6 -.5V-2.6a2.6 2.6 0 0 1 5.2 0V-.5' }),
    svg('rect', { x: -4.2, y: -0.8, width: 8.4, height: 6.6, rx: 1 }),
  );
  return lock;
}

/** Una zona: coperta finché non ci si arriva, con il lucchetto se è chiusa. */
function drawZone(game: GameContext, area: AreaDefinition, view: Projection, zone: Zone): SVGElement {
  const box = {
    x: view.x(zone.min[0]),
    y: view.y(zone.min[1]),
    width: view.x(zone.max[0]) - view.x(zone.min[0]),
    height: view.y(zone.max[1]) - view.y(zone.min[1]),
  };
  const known = isKnown(game.save.state, area.id, zone.id);
  const group = svg('g', { 'data-zone': zone.id, 'data-known': String(known) });
  group.append(svg('rect', { ...box, class: known ? 'cg-map-zone' : 'cg-map-fog' }));
  if (known) return group;
  const center = svg('g', { transform: `translate(${box.x + box.width / 2} ${box.y + box.height / 2})` });
  if (!game.meets(zone.requires)) center.append(padlock());
  else {
    const mark = svg('text', { class: 'cg-map-unknown', 'text-anchor': 'middle', dy: '.36em' });
    mark.textContent = '?';
    center.append(mark);
  }
  group.append(center);
  return group;
}

/** Corpo dei nomi, nelle unità del disegno: lo stesso di .cg-map-name. */
const NAME_SIZE = 4.2;
/** Come .cg-map-room-name: più piccolo, le stanze sono strette. */
const ROOM_SIZE = 3;
const ROOM_SIZE_TOUCH = 4;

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

/** La postazione del prossimo passo del corso seguito, fra quelle di quest'area. */
function nextStation(game: GameContext, area: AreaDefinition): InteractableDefinition | undefined {
  const chosen = game.save.state.course;
  const course = chosen === null ? undefined : game.content.courses.get(chosen);
  const target = course && nextStep(course, game.save.state, game.content);
  if (!target) return undefined;
  const stationId =
    target.kind === 'activity' ? game.content.activities.get(target.activityId)?.stationId : undefined;
  return area.interactables.find((station) =>
    stationId
      ? station.id === stationId
      : station.actions.some((action) =>
          target.kind === 'explore'
            ? action.kind === 'explore' && action.objectId === target.objectId
            : target.kind === 'activity' &&
              action.kind === 'activity' &&
              action.activityId === target.activityId,
        ),
  );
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

  const zones = ZONES[area.id] ?? [];
  for (const zone of zones) element.append(drawZone(game, area, view, zone));

  const stations = visibleStations(game, area);
  stations.forEach((station, index) => {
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

  for (const npc of visiblePeople(game, area)) {
    const [x, , z] = npc.start.position;
    element.append(svg('circle', { cx: view.x(x), cy: view.y(z), r: size * 0.85, class: 'cg-map-npc' }));
  }

  // Nella mini-mappa i nomi sarebbero illeggibili: stanno solo nella mappa grande.
  /** Nomi delle zone: se il segno del giocatore ci finisce sopra, passano sul lato opposto. */
  const zoneNames: Array<{ node: SVGElement; x: number; half: number; top: number; bottom: number }> = [];

  if (!round) {
    // Il nome di una zona sta in alto al suo interno: gli altri nomi gli girano attorno.
    const reserved = zones
      .filter((zone) => isKnown(game.save.state, area.id, zone.id))
      .map((zone) => {
        const text = game.text(zone.nameKey);
        const x = (view.x(zone.min[0]) + view.x(zone.max[0])) / 2;
        const y = view.y(zone.min[1]) + NAME_SIZE * 1.4;
        const name = svg('text', { x, y, class: 'cg-map-zone-name', 'text-anchor': 'middle' });
        name.textContent = text;
        element.append(name);
        const half = nameWidth(text, NAME_SIZE) / 2;
        const bottom = view.y(zone.max[1]) - NAME_SIZE * 0.6;
        zoneNames.push({ node: name, x, half, top: y, bottom });
        return { left: x - half, right: x + half, y };
      });
    // Dove ci sono stanze, i loro nomi, su più righe se serve: col dito quelli corti, in grande.
    const touch = isTouchScreen();
    const size = touch ? ROOM_SIZE_TOUCH : ROOM_SIZE;
    // I segni numerati: nessun nome ci va sopra.
    const marks = area.rooms
      ? stations.map(({ position }) => ({ x: view.x(position[0]), y: view.y(position[2]) }))
      : [];
    for (const room of area.rooms ?? []) {
      const x = (view.x(room.min[0]) + view.x(room.max[0])) / 2;
      const [top, bottom] = [view.y(room.min[1]), view.y(room.max[1])];
      const lines = wrapName(
        game.text(touchRoom(room.nameKey, touch)),
        view.x(room.max[0]) - view.x(room.min[0]) - 2,
        size,
      );
      const half = Math.max(...lines.map((text) => nameWidth(text, size))) / 2;
      const tall = (lines.length - 1) * size * 1.1;
      // In alto nella stanza; se lì c'è un segno, in basso o in mezzo.
      const starts = [top + size * 1.5, bottom - tall - size * 0.8, (top + bottom - tall) / 2];
      const free = (first: number) =>
        marks.every((m) => Math.abs(m.x - x) > half + 3 || m.y < first - size - 3 || m.y > first + tall + 3);
      const first = starts.find(free) ?? starts[0]!;
      lines.forEach((text, line) => {
        const y = first + size * line * 1.1;
        const name = svg('text', { x, y, class: 'cg-map-room-name', 'text-anchor': 'middle' });
        name.textContent = text;
        element.append(name);
        const wide = nameWidth(text, size) / 2;
        reserved.push({ left: x - wide, right: x + wide, y });
      });
    }
    // Nessun nome di passaggio sopra un segno numerato.
    for (const { x, y } of marks) reserved.push({ left: x - 4, right: x + 4, y: y + 1.5 });
    if (area.rooms) element.classList.add('cg-plan-rooms');
    if (area.rooms && touch) element.classList.add('cg-plan-touch');
    // Con le stanze bastano i loro nomi e quelli dei passaggi: i posti sono già nell'elenco, con il numero.
    const spots = (area.rooms ? stations.filter(isExit) : stations).map(({ position, labelKey }) => ({
      x: view.x(position[0]),
      y: view.y(position[2]),
      text: game.text(labelKey),
    }));
    placeNames(spots, view, area.rooms ? size : NAME_SIZE, reserved, !!area.rooms).forEach((at, index) => {
      if (!at) return;
      const name = svg('text', { ...at, class: 'cg-map-name', 'text-anchor': 'middle' });
      name.textContent = spots[index]!.text;
      element.append(name);
    });
  }

  // Il prossimo passo del corso scelto, se è in quest'area.
  const next = nextStation(game, area);
  if (next && stations.includes(next))
    element.append(
      svg('circle', {
        cx: view.x(next.position[0]),
        cy: view.y(next.position[2]),
        r: size * 2.1,
        class: 'cg-map-next',
      }),
    );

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
      for (const name of zoneNames) {
        const covered = Math.abs(view.x(x) - name.x) < name.half + 5 && Math.abs(view.y(z) - name.top) < 9;
        name.node.setAttribute('y', String(covered ? name.bottom : name.top));
      }
    },
  };
}

/** Elenco scritto accanto alla mappa grande: i numeri corrispondono ai segni sulla pianta. */
export function drawLegend(game: GameContext, area: AreaDefinition): HTMLElement {
  const legend = el('div', 'cg-legend');
  const stations = visibleStations(game, area);
  if (stations.length > 0) {
    const list = el('ol', 'cg-legend-places');
    stations.forEach((station, index) => {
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
  const people = visiblePeople(game, area);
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
  legend.append(...drawDiscoveries(game, area));
  return legend;
}

/** Un posto nell'elenco delle scoperte: il nome si legge solo dopo esserci arrivati. */
function discovery(
  game: GameContext,
  place: Pick<Zone, 'nameKey' | 'requires'>,
  known: boolean,
  hidden: 'ui.map.room-unknown' | 'ui.map.room-locked' | 'ui.map.zone-locked',
): HTMLElement {
  const needs = missing(place.requires, game.save.state, game.content);
  const item = el('li', needs.length > 0 ? 'cg-locked' : known ? 'cg-found' : 'cg-unfound');
  const sign = el('span', 'cg-sign', needs.length > 0 ? '' : known ? '✓' : '?');
  sign.setAttribute('aria-hidden', 'true');
  const name = el('span', 'cg-legend-name', game.text(known ? place.nameKey : hidden));
  for (const condition of needs)
    name.append(el('small', '', requirementText(condition, game.content, game.text.bind(game))));
  item.append(sign, name);
  return item;
}

/** Zone scoperte di quest'area e stanze delle altre: che cosa si è visto e che cosa resta. */
function drawDiscoveries(game: GameContext, area: AreaDefinition): HTMLElement[] {
  const parts: HTMLElement[] = [];
  const zones = ZONES[area.id] ?? [];
  if (zones.length > 0) {
    const found = zones.filter((zone) => isKnown(game.save.state, area.id, zone.id));
    const list = el('ul', 'cg-legend-zones');
    for (const zone of zones) {
      const known = found.includes(zone);
      if (known || !game.meets(zone.requires))
        list.append(discovery(game, zone, known, 'ui.map.zone-locked'));
    }
    const title = game.text('ui.map.zones', { found: found.length, total: zones.length });
    parts.push(el('h3', '', title), list);
  }
  for (const other of game.content.areas.values()) {
    // L'altro piano ha la sua pianta: non si ripete qui.
    if (other.id === area.id || !other.rooms || otherFloor(area.id) === other.id) continue;
    const list = el('ul', 'cg-legend-zones');
    for (const room of other.rooms) {
      const known = isKnown(game.save.state, other.id, room.id);
      const locked = !game.meets(room.requires);
      list.append(discovery(game, room, known, locked ? 'ui.map.room-locked' : 'ui.map.room-unknown'));
    }
    parts.push(el('h3', '', game.text('ui.map.inside', { area: game.text(other.nameKey) })), list);
  }
  return parts;
}
