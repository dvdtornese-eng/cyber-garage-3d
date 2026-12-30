// Oggetto da vicino: si gira, si smonta, si tocca una parte per sapere che cos'è. Nessuna valutazione.

import * as THREE from 'three';
import type { ExperienceFactory, ExplorableObject, Id, ObjectBuilder } from '../contracts';
import { createStage } from './stage';
import { createViewer } from './viewer';
import { createWorkspace } from './workspace';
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
  const sound = (cue: 'part-pick' | 'explode' | 'reassemble') => game.events.emit('sound', { cue });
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
  const turnButton = button(t('explorer.turn'), () => {
    turning = !turning;
    stage.autoRotate(turning);
    turnButton.setAttribute('aria-pressed', String(turning));
  });
  turnButton.setAttribute('aria-pressed', 'false');
  turnButton.hidden = game.reducedMotion;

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

  root.append(
    paragraph(t(object.introKey)),
    row(openButton, closeButton),
    row(
      turnButton,
      button(t('explorer.zoom-in'), () => stage.zoom(0.82)),
      button(t('explorer.zoom-out'), () => stage.zoom(1.22)),
      button(t('explorer.reset'), () => {
        choose(null);
        showFlow(null);
        frameAll();
      }),
    ),
    row(...flowButtons.values()),
    details,
    list,
    paragraph(t('explorer.keys'), 'explorer-keys'),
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

  function choose(id: Id | null): void {
    viewer.select(id);
    for (const [partId, node] of partButtons) node.setAttribute('aria-pressed', String(partId === id));
    const part = object.parts.find((item) => item.id === id);
    label.textContent = part ? t(part.nameKey) : '';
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
        choose(pickAt(event));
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
      else return;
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
      label.hidden = !point;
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
