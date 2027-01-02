// Il sistema delle scritte a schermo: area, etichetta della postazione, fumetti, notifiche e mappa.
// Menu, impostazioni e cornici dei pannelli non stanno qui.

import { type AreaDefinition, type GameContext, type Id, type Pose, type SystemFactory } from '../contracts';
import { otherFloor } from '../world/garage/floors';
import type { TextKey } from '../contracts/common';
import { isKnown, lockedPlaces, placeKey, zoneAt, ZONES } from './discovery';
import { el, icon } from './dom';
import { createJournal } from './journal/view';
import { liftPrompt } from './floor';
import { drawLegend, drawPlan, type Plan } from './minimap';
import { avoid, placeAbove, showsBubble, type Box } from './place';
import { isTouchScreen, touchKey, touchRoom, turnHint } from './telefono';
import { createQueue, readingSeconds, type Notice } from './queue';
import './tema.css';
import './theme.css';
import './ui.css';
import './telefono.css';

/** Fumetti visibili insieme. */
const BUBBLES = 3;

interface Bubble {
  element: HTMLParagraphElement;
  /** Riusato a ogni fotogramma per chiedere la posizione del personaggio. */
  target: { kind: 'npc'; id: Id };
  box: Box;
  /** Secondi che restano; 0 = libero. */
  left: number;
  shown: boolean;
  tail: number;
  /** Battuta di conversazione fra persone: si vede anche col cartellino «Premi E». */
  talking: boolean;
}

/** Scrive la posizione solo quando cambia. */
function moveTo(element: HTMLElement, box: Box, last: { x: number; y: number }): void {
  if (box.x === last.x && box.y === last.y) return;
  last.x = box.x;
  last.y = box.y;
  element.style.transform = `translate(${box.x}px, ${box.y}px)`;
}

function createHud(game: GameContext) {
  const t = game.text.bind(game);
  const touch = isTouchScreen();
  /** Le scritte per il dispositivo: sul telefono il tasto M è un tocco. */
  const tt = (key: TextKey) => t(touchKey(key, touch));
  const layer = el('div', 'cg-hud');
  layer.setAttribute('aria-label', t('ui.hud.label'));
  layer.setAttribute('role', 'region');

  // Nome dell'area, in alto a sinistra.
  const badge = el('div', 'cg-badge');
  const badgeName = el('span');
  badge.append(icon('pin'), badgeName);
  badge.hidden = true;

  // Mini-mappa, in alto a destra, e mappa grande.
  const mapButton = el('button', 'cg-minimap');
  mapButton.type = 'button';
  mapButton.hidden = true;
  mapButton.title = tt('ui.map.open');
  mapButton.setAttribute('aria-label', tt('ui.map.open'));

  const bigMap = el('div', 'cg-bigmap cg-frame');
  bigMap.setAttribute('role', 'dialog');
  bigMap.hidden = true;
  const bigTitle = el('h2');
  const bigClose = el('button', 'cg-button', tt('ui.map.close'));
  bigClose.type = 'button';
  const bigHead = el('header');
  bigHead.append(bigTitle, bigClose);
  const bigBody = el('div', 'cg-bigmap-body');
  bigMap.append(bigHead, bigBody);

  // Etichetta della postazione vicina.
  const promptRegion = el('div', 'cg-prompt-region');
  promptRegion.setAttribute('role', 'status');
  const prompt = el('div', 'cg-prompt');
  const promptIcon = el('span', 'cg-prompt-icon');
  promptIcon.append(icon('gear'));
  const promptName = el('strong');
  const promptHint = el('span', 'cg-prompt-hint');
  const promptText = el('span', 'cg-prompt-text');
  promptText.append(promptName, promptHint);
  prompt.append(promptIcon, promptText);
  prompt.hidden = true;
  // Sul telefono si tocca il cartellino: la stessa strada del tasto E, così c'è un solo modo di agire.
  prompt.addEventListener('click', () => {
    if (!prompt.hidden && !prompt.classList.contains('cg-off'))
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' }));
  });
  promptRegion.append(prompt);

  // Fumetti: un numero fisso di elementi, riusati.
  const bubbleLayer = el('div', 'cg-bubbles');
  const bubbles: Bubble[] = Array.from({ length: BUBBLES }, () => {
    const element = el('p', 'cg-bubble');
    element.hidden = true;
    bubbleLayer.append(element);
    return {
      element,
      target: { kind: 'npc', id: '' },
      box: { x: 0, y: 0, width: 0, height: 0 },
      left: 0,
      shown: false,
      tail: 0,
      talking: false,
    };
  });
  const bubbleAt = bubbles.map(() => ({ x: NaN, y: NaN }));

  // Notifiche annunciate con calma. Gli avvisi urgenti (tone 'alert') li mostra già il motore.
  const toasts = el('div', 'cg-toasts');
  const calm = el('div');
  calm.setAttribute('role', 'status');
  toasts.append(calm);
  const notify = createQueue((notice: Notice | null) => {
    calm.replaceChildren();
    if (!notice) return;
    const toast = el('div', 'cg-toast');
    toast.dataset.tone = notice.tone;
    toast.append(icon(notice.tone === 'success' ? 'check' : 'info'), el('span', '', notice.text));
    calm.append(toast);
  });

  const finished: Notice[] = [];

  // Vista dall'alto: nomi delle stanze e istruzioni.
  const roomLayer = el('div', 'cg-rooms');
  const overviewBar = el('div', 'cg-overview');
  const overviewBack = el('button', 'cg-btn cg-btn-primary', tt('ui.overview.back'));
  overviewBack.type = 'button';
  // L'altro piano si guarda sulla pianta: non è in memoria, e non si può vedere dall'alto.
  const floorButton = el('button', 'cg-btn cg-floor');
  floorButton.type = 'button';
  floorButton.hidden = true;
  const overviewHint = el('p', '', tt('ui.overview.hint'));
  overviewBar.append(overviewHint, floorButton, overviewBack);
  overviewBar.hidden = roomLayer.hidden = true;

  // Comandi del corpo, in basso a sinistra: solo mentre si cammina.
  // Uno per la tastiera e uno per il tocco: quale si vede lo dice `data-input` sul documento.
  const keys = el('p', 'cg-keys');
  keys.append(el('span', 'cg-keys-board', t('ui.keys')), el('span', 'cg-keys-touch', t('ui.keys.touch')));
  game.events.on('dialogue:line', () => (keys.hidden = true));
  game.events.on('dialogue:ended', () => (keys.hidden = false));

  // Il Libretto: dal tasto in alto, con L, e dalla fine di un'attività.
  const journal = createJournal(game);
  const journalButton = el('button', 'cg-journal-button cg-btn', t('journal.open'));
  journalButton.type = 'button';
  journalButton.hidden = true;
  journalButton.append(el('kbd', '', 'L'));
  journalButton.addEventListener('click', () => {
    journalButton.blur();
    journal.open();
  });
  let asked: { courseId?: Id } | null = null;
  game.events.on('journal:open', (request) => {
    if (game.mode === 'experience') asked = request;
    else journal.open(request.courseId);
  });
  game.events.on('experience:closed', () => {
    if (!asked) return;
    const { courseId } = asked;
    asked = null;
    journal.open(courseId);
  });

  layer.append(
    turnHint(t('telefono.turn')),
    bubbleLayer,
    roomLayer,
    promptRegion,
    badge,
    journalButton,
    mapButton,
    overviewBar,
    bigMap,
    keys,
    toasts,
  );
  game.overlay.append(layer);

  let area: AreaDefinition | null = null;
  let prompted = false;
  // Ciò che l'etichetta indica: una postazione oppure un personaggio.
  const promptTarget: { kind: 'interactable' | 'npc'; id: Id } = { kind: 'interactable', id: '' };
  const promptBox: Box = { x: 0, y: 0, width: 0, height: 0 };
  const promptAt = { x: NaN, y: NaN };
  let viewWidth = 0;
  let viewHeight = 0;
  // Riquadri già occupati, che etichetta e fumetti non devono coprire: nome dell'area, mini-mappa,
  // poi l'etichetta della postazione e i fumetti man mano che si sistemano.
  const badgeBox: Box = { x: 0, y: 0, width: 0, height: 0 };
  const miniBox: Box = { x: 0, y: 0, width: 0, height: 0 };
  const placed: Box[] = [badgeBox, miniBox, promptBox, ...bubbles.map((bubble) => bubble.box)];
  let taken = 0;

  const measure = (box: Box, element: HTMLElement) => {
    box.x = element.offsetLeft;
    box.y = element.offsetTop;
    box.width = element.offsetWidth;
    box.height = element.offsetHeight;
  };

  let mini: Plan | null = null;
  let big: Plan | null = null;
  let mapReturn: HTMLElement | null = null;
  /** L'altro piano dell'edificio, e se la mappa grande sta mostrando quello. */
  let other: AreaDefinition | null = null;
  let elsewhere = false;
  let above = false;
  let overviewOpen = false;
  let roomTags: {
    element: HTMLElement;
    target: { kind: 'room'; id: Id };
    box: Box;
    at: { x: number; y: number };
  }[] = [];
  const player = { x: 0, z: 0, heading: 0 };
  const tagBoxes: Box[] = [];

  let mode: GameContext['mode'] | null = null;
  let still = false;
  let contrast = false;
  let scale = 0;

  /** Col dito si parla di tocchi e non di tasti: si decide quando il testo compare. */
  const said = (key: string) => t(document.documentElement.dataset.input === 'touch' ? `${key}.touch` : key);

  /** Le misure si rileggono al prossimo fotogramma. */
  const forgetSizes = () => {
    viewWidth = 0;
    promptBox.width = 0;
    promptAt.x = NaN;
    for (const tag of roomTags) {
      tag.box.width = 0;
      tag.at.x = NaN;
    }
    for (let i = 0; i < bubbles.length; i++) {
      bubbles[i]!.box.width = 0;
      bubbleAt[i]!.x = NaN;
    }
  };
  window.addEventListener('resize', forgetSizes);

  const closeMap = () => {
    elsewhere = false;
    if (bigMap.hidden) return;
    bigMap.hidden = true;
    big = null;
    bigBody.replaceChildren();
    layer.classList.remove('cg-mapping');
    mapReturn?.focus();
    mapReturn = null;
  };

  const openMap = (returnTo: HTMLElement | null) => {
    if (!area || game.mode !== 'world') return;
    bigClose.textContent = said('ui.map.close');
    const shown = elsewhere && other ? other : area;
    const title = `${t('ui.map.title')} · ${t(shown.nameKey)}`;
    bigTitle.textContent = title;
    bigMap.setAttribute('aria-label', title);
    drawBig();
    bigMap.hidden = false;
    layer.classList.add('cg-mapping');
    mapReturn = returnTo;
    bigClose.focus({ preventScroll: true });
  };

  /** Dove ci sono stanze la mappa è la stanza stessa, vista dall'alto. */
  const toggleMap = (returnTo: HTMLElement | null) => {
    if (area?.rooms) {
      // Sulla pianta dell'altro piano M la chiude e basta.
      if (elsewhere) closeMap();
      else game.events.emit('overview:toggle', {});
    } else if (bigMap.hidden) openMap(returnTo);
    else closeMap();
  };
  /** Passa dalla pianta dell'altro piano a questo, e ritorno. */
  const toggleFloor = (returnTo: HTMLElement | null) => {
    if (!other) return;
    if (elsewhere) return closeMap();
    elsewhere = true;
    openMap(returnTo);
    if (bigMap.hidden) elsewhere = false;
  };
  floorButton.addEventListener('click', (event) => {
    floorButton.blur();
    toggleFloor(event.detail === 0 ? floorButton : null);
  });
  overviewBack.addEventListener('click', () => {
    overviewBack.blur();
    game.events.emit('overview:toggle', {});
  });
  game.events.on('overview:changed', ({ open }) => {
    closeMap();
    above = open;
    overviewOpen = open;
    // Sul telefono, dall'alto, il cartellino già acceso si spegne subito.
    if (touch && open) prompt.hidden = true;
    overviewHint.textContent = said('ui.overview.hint');
    overviewBack.textContent = said('ui.overview.back');
    overviewBar.hidden = roomLayer.hidden = !open;
    keys.hidden = open;
    mapButton.hidden = open || !area;
    forgetSizes();
  });
  game.events.on('room:entered', ({ roomId }) => {
    const room = area?.rooms?.find((item) => item.id === roomId);
    if (!room) return;
    badgeName.textContent = t(room.nameKey);
    forgetSizes();
  });

  mapButton.addEventListener('click', (event) => {
    // Dopo un clic con il mouse il fuoco non resta sulla mini-mappa: Spazio non deve riaprirla.
    const byKeyboard = event.detail === 0;
    if (!byKeyboard) mapButton.blur();
    toggleMap(byKeyboard ? mapButton : null);
  });
  bigClose.addEventListener('click', closeMap);

  window.addEventListener(
    'keydown',
    (event) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      // Con una finestra aperta, Esc è suo: qui si chiuderebbe la mappa che sta dietro.
      if (event.key === 'Escape' && document.querySelector('dialog[open]')) return;
      if (event.key === 'Escape' && !bigMap.hidden) {
        event.preventDefault();
        event.stopImmediatePropagation();
        closeMap();
        return;
      }
      if (event.key === 'Escape' && above) {
        event.preventDefault();
        event.stopImmediatePropagation();
        toggleMap(null);
        return;
      }
      const pressed = event.key.toLowerCase();
      if (pressed !== 'm' && pressed !== 'l' && pressed !== 'p') return;
      const from = event.target;
      if (from instanceof HTMLElement && (from.isContentEditable || from.matches('input, select, textarea')))
        return;
      if (game.mode !== 'world' || !area || document.querySelector('dialog[open]')) return;
      event.preventDefault();
      if (pressed === 'l') journal.open();
      else if (pressed === 'p') toggleFloor(null);
      else toggleMap(null);
    },
    { capture: true },
  );

  const clearBubble = (bubble: Bubble) => {
    bubble.left = 0;
    bubble.element.hidden = true;
  };

  const focus = (interactableId: Id | null, npcId: Id | null) => {
    const station = area?.interactables.find((item) => item.id === interactableId) ?? null;
    const npc = npcId === null ? null : (game.content.npcs.get(npcId) ?? null);
    // Dall'alto, sul telefono, il cartellino non si mostra: la mappa è per scegliere dove andare.
    prompted = (station !== null || npc !== null) && !(touch && overviewOpen);
    prompt.hidden = !prompted;
    if (!prompted) return;
    const open = !station || (station.availability === 'ready' && game.meets(station.requires));
    promptTarget.kind = station ? 'interactable' : 'npc';
    promptTarget.id = station ? station.id : npc!.id;
    prompt.classList.toggle('cg-off', !open);
    promptName.textContent = t(station ? station.labelKey : npc!.nameKey);
    // Ciò che si è già scoperto non si presenta più come nuovo.
    const seen = station?.actions.every(
      (action) => action.kind === 'discover' && action.discoveryId in game.save.state.discoveries,
    );
    const lift = station && liftPrompt(station);
    const hint = !station
      ? 'ui.prompt.talk'
      : open
        ? (lift ??
          (station.actions.every(({ kind }) => kind === 'play')
            ? 'ui.prompt.play'
            : seen
              ? 'ui.prompt.again'
              : 'ui.prompt.hint'))
        : station.availability === 'soon'
          ? 'common.soon'
          : 'ui.prompt.locked';
    // Col dito non c'è un tasto E: c'è il pulsante «Usa». Il bloccato resta com'è.
    const touching = open && document.documentElement.dataset.input === 'touch';
    promptHint.textContent = t(
      touching && hint.startsWith('ui.prompt.') && hint !== 'ui.prompt.locked' ? `${hint}.touch` : hint,
    );
    promptBox.width = 0;
    promptAt.x = NaN;
  };

  /** Stanze e zone chiuse all'ultimo controllo: quando una sparisce da qui, si è aperta. */
  let locked = new Map<string, string>();
  const announceUnlocked = () => {
    const now = lockedPlaces(game.content.areas.values(), game.save.state, game.content);
    // Un avviso solo, con tutto ciò che si è aperto: lo stesso elenco della scheda «Hai finito».
    const names = [...locked].filter(([place]) => !now.has(place)).map(([, nameKey]) => t(nameKey));
    if (names.length) {
      const name = new Intl.ListFormat('it').format(names);
      notify({ text: t('ui.toast.unlocked', { name }), tone: 'success' });
    }
    locked = now;
  };

  const drawMini = () => {
    if (!area) return;
    mini = drawPlan(game, area, true);
    mini.player(player.x, player.z, player.heading);
    mapButton.replaceChildren(mini.element, el('span', 'cg-minimap-key', 'M'));
  };

  const drawBig = () => {
    if (!area) return;
    const shown = elsewhere && other ? other : area;
    const plan = drawPlan(game, shown, false);
    const legend = drawLegend(game, shown);
    // Con le stanze la pianta ha molto da dire: riquadro largo, pianta grande e l'elenco a fianco.
    bigMap.classList.toggle('cg-bigmap-rooms', !!shown.rooms);
    if (shown === area) {
      big = plan;
      plan.player(player.x, player.z, player.heading);
    } else {
      // Di sopra o di sotto il giocatore non c'è.
      big = null;
      plan.element.querySelector('.cg-map-me')?.remove();
      legend.querySelector('.cg-legend-you')?.remove();
    }
    bigBody.replaceChildren(plan.element, legend);
  };

  /** Arrivare in una zona la scopre: resta nel salvataggio. */
  const discover = () => {
    if (!area) return;
    const zone = zoneAt(ZONES[area.id] ?? [], player.x, player.z);
    const save = game.save.state;
    if (!zone || isKnown(save, area.id, zone.id) || !game.meets(zone.requires)) return;
    const areaId = area.id;
    // La zona da cui si parte non è una notizia.
    const first = !save.visited.some((place) => place.startsWith(`${areaId}/`));
    game.save.update((draft) => {
      draft.visited.push(placeKey(areaId, zone.id));
    });
    if (!first) notify({ text: t('ui.toast.discovered', { name: t(zone.nameKey) }), tone: 'success' });
    drawMini();
    if (!bigMap.hidden) drawBig();
  };

  const enterArea = (definition: AreaDefinition) => {
    if (area === definition) return;
    leaveArea();
    area = definition;
    badgeName.textContent = t(definition.nameKey);
    badge.hidden = false;
    journalButton.hidden = false;
    const spawn = definition.spawns.default;
    player.x = spawn.position[0];
    player.z = spawn.position[2];
    player.heading = spawn.heading;
    drawMini();
    locked = lockedPlaces(game.content.areas.values(), game.save.state, game.content);
    mapButton.hidden = false;
    const label = tt(definition.rooms ? 'ui.overview.open' : 'ui.map.open');
    mapButton.title = label;
    mapButton.setAttribute('aria-label', label);
    const floor = otherFloor(definition.id);
    other = (floor !== null && game.content.areas.get(floor)) || null;
    floorButton.hidden = other === null;
    if (other) floorButton.replaceChildren(t(other.nameKey), ' ', el('kbd', '', 'P'));
    roomTags = (definition.rooms ?? []).map((room) => ({
      element: el('span', 'cg-room-name', t(touchRoom(room.nameKey, touch))),
      target: { kind: 'room', id: room.id },
      box: { x: 0, y: 0, width: 0, height: 0 },
      at: { x: NaN, y: NaN },
    }));
    roomLayer.replaceChildren(...roomTags.map((tag) => tag.element));
    forgetSizes();
  };

  function leaveArea(): void {
    closeMap();
    focus(null, null);
    bubbles.forEach(clearBubble);
    area = null;
    mini = null;
    badge.hidden = true;
    journalButton.hidden = true;
    mapButton.hidden = true;
  }

  game.events.on('area:entered', ({ areaId }) => {
    const definition = game.content.areas.get(areaId);
    if (definition) enterArea(definition);
  });
  game.events.on('area:left', ({ areaId }) => {
    if (area?.id === areaId) leaveArea();
  });
  game.events.on('interaction:focus', ({ interactableId, npcId }) => focus(interactableId, npcId));
  game.events.on('experience:opened', () => {
    bubbles.forEach(clearBubble);
    // Sopra un gioco o un banco il tasto del Libretto sarebbe d'intralcio.
    journalButton.hidden = true;
  });
  game.events.on('experience:closed', () => (journalButton.hidden = area === null));
  game.events.on('experience:closed', announceUnlocked);

  game.events.on('npc:bark', ({ npcId, textKey }) => {
    if (game.mode !== 'world') return;
    // Lo stesso personaggio riusa il suo fumetto; altrimenti uno libero o quello che sta per sparire.
    const bubble =
      bubbles.find((item) => item.left > 0 && item.target.id === npcId) ??
      bubbles.reduce((best, item) => (item.left < best.left ? item : best));
    const text = t(textKey);
    bubble.target.id = npcId;
    bubble.talking = textKey.startsWith('conv.');
    bubble.left = readingSeconds(text, 3, 8);
    bubble.element.textContent = text;
    bubble.element.hidden = false;
    bubble.element.style.visibility = 'hidden';
    bubble.shown = false;
    bubble.box.width = 0;
    bubbleAt[bubbles.indexOf(bubble)]!.x = NaN;
  });

  game.events.on('notify', ({ textKey, tone, seconds }) => {
    if (tone === 'alert') return;
    notify(seconds === undefined ? { text: t(textKey), tone } : { text: t(textKey), tone, seconds });
  });
  game.events.on('module:completed', ({ activityId, moduleId }) => {
    const module = game.content.activities.get(activityId)?.modules.find((item) => item.id === moduleId);
    if (module) notify({ text: t('ui.toast.module-done', { title: t(module.titleKey) }), tone: 'success' });
  });
  // Una scoperta si annuncia la prima volta; dentro una finestra l'avviso aspetta il ritorno nel mondo.
  game.events.on('discovery:found', ({ discoveryId, first }) => {
    const discovery = game.content.discoveries.get(discoveryId);
    if (!first || !discovery) return;
    if (prompted && promptTarget.kind === 'interactable') focus(promptTarget.id, null);
    const notice: Notice = {
      text: t('ui.toast.discovered', { name: t(discovery.titleKey) }),
      tone: 'success',
    };
    if (game.mode === 'experience') finished.push(notice);
    else notify(notice);
  });
  game.events.on('activity:completed', ({ activityId }) => {
    const activity = game.content.activities.get(activityId);
    if (!activity) return;
    const notice: Notice = {
      text: t('ui.toast.activity-done', { title: t(activity.titleKey) }),
      tone: 'success',
    };
    // Sotto la finestra dell'attività l'avviso non si vedrebbe: esce quando si torna nel mondo.
    if (game.mode === 'experience') finished.push(notice);
    else notify(notice);
  });
  game.events.on('experience:closed', () => finished.splice(0).forEach((notice) => notify(notice)));
  // Anche a metà c'è un saluto: il lavoro resta, e si dice da dove si riprende.
  game.events.on('experience:closed', ({ target }) => {
    if (target.kind !== 'activity') return;
    const progress = game.save.state.activities[target.activityId];
    if (!progress || progress.completed || !Object.keys(progress.completionMode).length) return;
    const module = game.content.activities
      .get(target.activityId)
      ?.modules.find((item) => item.id === progress.current?.moduleId);
    if (module) notify({ text: t('ui.toast.resume', { step: t(module.titleKey) }), tone: 'status' });
  });

  /** Modo di gioco e preferenze. */
  function refresh(): void {
    if (game.mode !== mode) {
      mode = game.mode;
      layer.dataset.mode = mode;
      if (mode !== 'world') closeMap();
    }
    if (game.reducedMotion !== still) {
      still = game.reducedMotion;
      layer.classList.toggle('cg-still', still);
    }
    const settings = game.save.state.settings;
    if (settings.highContrast !== contrast) {
      contrast = settings.highContrast;
      layer.classList.toggle('cg-contrast', contrast);
      forgetSizes();
    }
    if (settings.uiScale !== scale) {
      scale = settings.uiScale;
      layer.style.setProperty('--cg-scale', String(scale));
      forgetSizes();
    }
  }
  game.events.on('settings:changed', refresh);
  refresh();

  function updatePlayer(): void {
    const location = game.save.state.location;
    if (!area) return;
    // La posizione di adesso; il salvataggio la segue solo ogni tanto, e dà la direzione.
    const at = game.locate({ kind: 'player' });
    const saved = location?.areaId === area.id ? location : null;
    const x = at?.[0] ?? saved?.position[0] ?? player.x;
    const z = at?.[2] ?? saved?.position[2] ?? player.z;
    const heading = saved?.heading ?? player.heading;
    const moved = x !== player.x || z !== player.z || heading !== player.heading;
    player.x = x;
    player.z = z;
    player.heading = heading;
    discover();
    if (!moved) return;
    mini?.player(x, z, heading);
    big?.player(x, z, heading);
  }

  function updateRooms(): void {
    if (!above) return;
    let done = 0;
    for (const tag of roomTags) {
      if (tag.box.width === 0) {
        tag.box.width = tag.element.offsetWidth;
        tag.box.height = tag.element.offsetHeight;
      }
      const anchor = game.anchor(tag.target);
      if (!anchor) continue;
      placeAbove(tag.box, anchor.x, anchor.y, viewWidth, viewHeight, 6);
      // Con la scena stretta i nomi si scostano invece di coprirsi.
      avoid(tag.box, tagBoxes, done, 4, 4);
      tagBoxes[done++] = tag.box;
      moveTo(tag.element, tag.box, tag.at);
    }
  }

  function updatePrompt(): void {
    taken = 2;
    if (!prompted) return;
    if (promptBox.width === 0) {
      promptBox.width = prompt.offsetWidth;
      promptBox.height = prompt.offsetHeight;
    }
    const anchor = game.anchor(promptTarget);
    if (anchor?.visible) {
      placeAbove(promptBox, anchor.x, anchor.y, viewWidth, viewHeight);
      avoid(promptBox, placed, taken);
    } // Postazione fuori vista o senza posizione: l'etichetta resta leggibile in basso al centro.
    else placeAbove(promptBox, viewWidth / 2, viewHeight - 10, viewWidth, viewHeight);
    moveTo(prompt, promptBox, promptAt);
    placed[taken++] = promptBox;
  }

  function updateBubbles(delta: number): void {
    for (let i = 0; i < bubbles.length; i++) {
      const bubble = bubbles[i]!;
      if (bubble.left <= 0) continue;
      bubble.left -= delta;
      if (bubble.left <= 0) {
        clearBubble(bubble);
        continue;
      }
      const anchor = game.anchor(bubble.target);
      const at = game.locate(bubble.target);
      const visible = showsBubble({
        inView: anchor?.visible === true,
        distance: at ? Math.hypot(at[0] - player.x, at[2] - player.z) : Infinity,
        above,
        prompted,
        talking: bubble.talking,
      });
      if (visible !== bubble.shown) {
        bubble.shown = visible;
        bubble.element.style.visibility = visible ? '' : 'hidden';
      }
      if (!anchor || !visible) continue;
      if (bubble.box.width === 0) {
        bubble.box.width = bubble.element.offsetWidth;
        bubble.box.height = bubble.element.offsetHeight;
      }
      placeAbove(bubble.box, anchor.x, anchor.y, viewWidth, viewHeight);
      avoid(bubble.box, placed, taken);
      placed[taken++] = bubble.box;
      moveTo(bubble.element, bubble.box, bubbleAt[i]!);
      const tail = Math.round(Math.max(18, Math.min(anchor.x - bubble.box.x, bubble.box.width - 18)));
      if (tail !== bubble.tail) {
        bubble.tail = tail;
        bubble.element.style.setProperty('--cg-tail', `${tail}px`);
      }
    }
  }

  return {
    areaEntered(_instance: unknown, definition: AreaDefinition, arrival: Pose): void {
      enterArea(definition);
      player.x = arrival.position[0];
      player.z = arrival.position[2];
      player.heading = arrival.heading;
      mini?.player(player.x, player.z, player.heading);
    },
    areaLeaving: leaveArea,
    update(delta: number): void {
      refresh();
      if (mode !== 'world') return;
      if (viewWidth === 0) {
        viewWidth = layer.clientWidth;
        viewHeight = layer.clientHeight;
        measure(badgeBox, badge);
        measure(miniBox, mapButton);
      }
      updatePlayer();
      updateRooms();
      updatePrompt();
      updateBubbles(delta);
    },
  };
}

export default createHud satisfies SystemFactory;
