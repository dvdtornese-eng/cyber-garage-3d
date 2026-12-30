// Oggetto da vicino: si gira, si smonta, si tocca una parte per sapere che cos'è. Nessuna valutazione.

import * as THREE from 'three';
import type { ExperienceFactory, ExplorableObject, Id, ObjectBuilder, SoundCue } from '../contracts';
import { createFindGame, type FindGame } from './find';
import { createStage } from './stage';
import { createViewer } from './viewer';
import { addToolbar, createWorkspace } from './workspace';
import './explorer.css';

const builders = import.meta.glob('./builders/*.ts', { eager: true, import: 'default' }) as Record<
  string,
  ObjectBuilder | ((detail: 'high' | 'low') => ReturnType<ObjectBuilder>)
>;

const factory: ExperienceFactory = async ({ game, targetId, models, panel }) => {
  const found = game.content.objects.get(targetId);
  if (!found) throw new Error(`Oggetto «${targetId}» sconosciuto`);
  const object: ExplorableObject = found;
  const model =
    object.model.kind === 'asset'
      ? (await models.load(object.model.assetId)).root
      : builders[`./builders/${object.model.builder}.ts`]?.(game.quality.level === 'low' ? 'low' : 'high');
  if (!model) throw new Error(`Manca il costruttore del modello di «${targetId}»`);

  const space = createWorkspace(panel.body, game.text(found.nameKey));
  const stage = createStage({
    element: space.surface,
    canvas: game.canvas,
    environment: (name) => game.environment(name),
    quality: game.quality,
    reducedMotion: game.reducedMotion,
  });
  const viewer = createViewer(object, model, game.reducedMotion);
  stage.scene.add(viewer.group);
  const frameAll = () => {
    const sphere = viewer.bounds(viewer.exploded());
    stage.frame(sphere.center, sphere.radius * 0.95);
  };

  const unanchor = game.provideAnchor('part', (id) => viewer.partCenter(id)?.toArray() ?? null);
  const label = document.createElement('div');
  label.className = 'explorer-label';
  label.hidden = true;
  space.surface.append(label);

  const t = game.text.bind(game);
  const sound = (cue: SoundCue) => game.events.emit('sound', { cue });
  panel.setTitle(t(object.nameKey));

  function button(text: string, onClick: () => void): HTMLButtonElement {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = 'button';
    node.textContent = text;
    node.addEventListener('click', onClick);
    return node;
  }
  function paragraph(text: string, className = ''): HTMLParagraphElement {
    const node = document.createElement('p');
    node.textContent = text;
    node.className = className;
    return node;
  }
  function row(...children: HTMLElement[]): HTMLDivElement {
    const node = document.createElement('div');
    node.className = 'explorer-row';
    node.append(...children);
    return node;
  }

  const root = document.createElement('div');
  root.className = 'explorer';
  const details = document.createElement('div');
  details.className = 'explorer-details';
  details.setAttribute('role', 'status');

  let turning = false;
  const openButton = button(t('explorer.structure'), () => setExploded(true));
  const closeButton = button(t('explorer.reassemble'), () => setExploded(false));
  const findButton = button(t('explorer.find'), () => setFinding(!quiz));

  const tools = addToolbar(space.surface, [
    ...(game.reducedMotion
      ? []
      : [
          {
            icon: 'rotate',
            label: t('explorer.turn'),
            onClick: (node: HTMLButtonElement) => {
              turning = !turning;
              stage.autoRotate(turning);
              node.setAttribute('aria-pressed', String(turning));
            },
          },
        ]),
    { icon: 'zoom-in', label: t('explorer.zoom-in'), onClick: () => stage.zoom(0.82) },
    { icon: 'zoom-out', label: t('explorer.zoom-out'), onClick: () => stage.zoom(1.22) },
    {
      icon: 'reset',
      label: t('explorer.reset'),
      onClick: () => {
        choose(null);
        showFlow(null);
        frameAll();
      },
    },
  ]);
  tools.get('rotate')?.setAttribute('aria-pressed', 'false');

  const flowButtons = new Map(
    (object.flows ?? []).map((flow) => [flow.id, button(t(flow.nameKey), () => showFlow(flow.id))]),
  );
  const partButtons = new Map(
    object.parts.map((part) => [part.id, button(t(part.nameKey), () => choose(part.id))]),
  );
  const list = row(...partButtons.values());
  list.classList.add('explorer-parts');
  list.setAttribute('role', 'group');
  list.setAttribute('aria-label', t('explorer.parts'));

  const findBox = document.createElement('div');
  findBox.className = 'explorer-find cg-display';
  findBox.setAttribute('role', 'status');
  findBox.hidden = true;

  const keys = document.createElement('details');
  keys.className = 'cg-more explorer-keys';
  const keysTitle = document.createElement('summary');
  keysTitle.textContent = t('explorer.keys-title');
  keys.append(keysTitle, paragraph(t('explorer.keys')));

  // L'elenco delle parti sta sopra la scheda della parte scelta: non si sposta quando il testo cambia.
  root.append(
    paragraph(t(object.introKey)),
    row(openButton, closeButton, findButton),
    row(...flowButtons.values()),
    findBox,
    list,
    details,
    keys,
    button(t('explorer.done'), () => panel.close()),
  );
  space.side.append(root);

  function setExploded(on: boolean): void {
    if (viewer.exploded() === on) return;
    viewer.setExploded(on);
    openButton.setAttribute('aria-pressed', String(on));
    closeButton.disabled = !on;
    sound(on ? 'explode' : 'reassemble');
    frameAll();
  }
  openButton.setAttribute('aria-pressed', 'false');
  closeButton.disabled = true;

  /** Scegliere di nuovo il percorso acceso lo spegne. */
  function showFlow(id: Id | null): void {
    const next = viewer.flow() === id ? null : id;
    viewer.showFlow(next);
    for (const [flowId, node] of flowButtons) node.setAttribute('aria-pressed', String(flowId === next));
    if (next) sound('part-pick');
  }
  showFlow(null);

  // La parte fissa (la base) non si cerca: la si tocca ovunque.
  const searchable = object.parts.filter((part) => part.explode.some((value) => value !== 0));
  const nameOf = (id: Id) => t(object.parts.find((part) => part.id === id)!.nameKey);
  let quiz: FindGame | null = null;
  /** Il cartellino col nome si vede solo quando non è la risposta da indovinare. */
  let named = true;
  let probe = 0;

  function showTask(feedback: string[]): void {
    const target = quiz!.target();
    const lines = [...feedback];
    if (target) {
      lines.push(
        t('explorer.find-task', { part: nameOf(target) }),
        t('explorer.find-score', { found: quiz!.found(), total: quiz!.total }),
      );
      const clue = object.parts.find((part) => part.id === target)!.functionKey;
      if (quiz!.misses() >= 2) lines.push(t('explorer.find-hint', { clue: t(clue) }));
      else if (lines.length === 2) lines.push(t('explorer.find-how'));
    } else {
      lines.push(t('explorer.find-done'));
    }
    findBox.replaceChildren(...lines.map((line) => paragraph(line)));
    findButton.textContent = t(target ? 'explorer.find-stop' : 'explorer.find-again');
  }

  function setFinding(on: boolean): void {
    const running = on || quiz?.target() === null;
    quiz = running ? createFindGame(searchable.map((part) => part.id)) : null;
    findBox.hidden = !running;
    list.hidden = running;
    details.hidden = running;
    findButton.setAttribute('aria-pressed', String(running));
    choose(null);
    if (running) showTask([]);
    else findButton.textContent = t('explorer.find');
  }
  findButton.setAttribute('aria-pressed', 'false');

  /** Un tocco sull'oggetto: di solito sceglie la parte, mentre si cerca è la risposta. */
  function touch(id: Id | null): void {
    if (!quiz?.target()) return choose(id);
    if (!id || !searchable.some((part) => part.id === id)) return;
    const result = quiz.answer(id);
    select(id, true);
    sound(result === 'right' ? 'success' : 'try-again');
    showTask([t(`explorer.find-${result}`, { part: nameOf(id) })]);
  }

  /** Accende la parte; `withName` mostra anche il cartellino. */
  function select(id: Id | null, withName: boolean): void {
    named = withName;
    viewer.select(id);
    label.textContent = id && withName ? nameOf(id) : '';
    for (const [partId, node] of partButtons) node.setAttribute('aria-pressed', String(partId === id));
  }

  function choose(id: Id | null): void {
    select(id, true);
    const part = object.parts.find((item) => item.id === id);
    if (!part) {
      details.replaceChildren(paragraph(t('explorer.choose')));
      return;
    }
    sound('part-pick');
    const title = document.createElement('h3');
    title.textContent = t(part.nameKey);
    const content: HTMLElement[] = [title, paragraph(t(part.functionKey))];
    if (part.relationKey) content.push(paragraph(t(part.relationKey)));
    if (part.curiosityKey) content.push(paragraph(t(part.curiosityKey), 'explorer-curiosity'));
    const related = object.parts.filter((item) => part.relatedPartIds?.includes(item.id));
    if (related.length > 0) {
      content.push(
        paragraph(t('explorer.related'), 'explorer-related'),
        row(...related.map((item) => button(t(item.nameKey), () => choose(item.id)))),
      );
    }
    details.replaceChildren(...content);
    game.save.update((draft) => {
      if (!draft.exploredObjects.includes(object.id)) draft.exploredObjects.push(object.id);
    });
  }
  choose(null);

  // Un click è una pressione senza trascinamento: trascinando si gira l'oggetto.
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pressed: { x: number; y: number } | null = null;
  const pickAt = (event: PointerEvent): Id | null => {
    const box = game.canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      -((event.clientY - box.top) / box.height) * 2 + 1,
    );
    raycaster.setFromCamera(pointer, stage.camera);
    return viewer.pick(raycaster);
  };
  const listeners = new AbortController();
  const { signal } = listeners;
  space.surface.addEventListener(
    'pointerdown',
    (event) => (pressed = { x: event.clientX, y: event.clientY }),
    {
      signal,
    },
  );
  space.surface.addEventListener(
    'pointerup',
    (event) => {
      if (pressed && Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) < 6)
        touch(pickAt(event));
      pressed = null;
    },
    { signal },
  );
  space.surface.addEventListener(
    'pointermove',
    (event) => {
      if (!pressed) space.surface.style.cursor = pickAt(event) ? 'pointer' : 'grab';
    },
    { signal },
  );
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const turn: Record<string, [number, number]> = {
        ArrowLeft: [-0.25, 0],
        ArrowRight: [0.25, 0],
        ArrowUp: [0, -0.15],
        ArrowDown: [0, 0.15],
      };
      const angles = turn[event.key];
      if (angles) stage.rotate(...angles);
      else if (event.key === '+') stage.zoom(0.82);
      else if (event.key === '-') stage.zoom(1.22);
      else if (event.key === 'e' && !event.repeat) setExploded(!viewer.exploded());
      else if (event.key === 'n' && quiz?.target()) {
        select(searchable[probe++ % searchable.length]!.id, false);
      } else if (event.key === 'Enter' && quiz?.target() && event.target === space.surface) {
        touch(viewer.selected());
      } else return;
      event.preventDefault();
    },
    { signal },
  );

  frameAll();

  const anchor = new THREE.Vector3();
  return {
    view: stage.view,
    update(delta) {
      stage.update(delta);
      viewer.update(delta);
      const id = viewer.selected();
      const point = id ? viewer.partTop(id, anchor) : null;
      label.hidden = !point || !named;
      if (point) {
        point.project(stage.camera);
        const x = ((point.x + 1) / 2) * game.canvas.clientWidth - stage.area.x;
        const y = ((1 - point.y) / 2) * game.canvas.clientHeight - stage.area.y;
        label.style.transform = `translate(${x}px, ${y}px) translate(-50%, -120%)`;
      }
    },
    dispose() {
      listeners.abort();
      unanchor();
      space.dispose();
      viewer.dispose();
      stage.dispose();
    },
  };
};

export default factory;
