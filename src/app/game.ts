import {
  ACESFilmicToneMapping,
  Mesh,
  PerspectiveCamera,
  Vector3,
  WebGLRenderer,
  type Scene,
  type Texture,
} from 'three';
import { CUT_HEIGHT, coursesEndedBy, meetsAll, newMinigame, restarted } from '../contracts';
import type {
  AnchorTarget,
  AreaDefinition,
  AreaFactory,
  AreaInstance,
  Condition,
  ExperienceFactory,
  ExperienceInstance,
  GameContent,
  GameContext,
  GameSystem,
  Id,
  InteractionTarget,
  ModelScope,
  Pose,
  QualityProfile,
  SaveSession,
  ScreenAnchor,
  SystemFactory,
  TextKey,
  Vec3,
} from '../contracts';
import { createEvents } from '../core/events';
import { disposeTree } from '../rendering/dispose';
import { createModelCache } from '../rendering/models';
import {
  createAutoQuality,
  pixelRatioFor,
  profileFor,
  startingLevel,
  type QualityLevel,
} from '../rendering/quality';
import { isPhone } from '../rendering/device';
import { capTextures } from '../rendering/phone-textures';
import { createEnvironments, createPhotographer } from '../rendering/environment';
import { createFinish, type Finish } from '../rendering/finish';
import { seeThrough } from '../rendering/see-through';
import { loadSurfaces } from '../rendering/surfaces';
import { button, el, openDialog } from './dom';
import { createLift, isRide, type Lift } from '../world/garage/lift';
import { standingBy } from './places';

const areaFiles = import.meta.glob<AreaFactory>('../world/*/index.ts', { import: 'default' });
const systemFiles = import.meta.glob<SystemFactory>(
  '../{player,interaction,npc,ui,audio,voce,segni}/index.ts',
  {
    eager: true,
    import: 'default',
  },
);
const experienceFiles = import.meta.glob<ExperienceFactory>(
  '../{explorer,activities,dialogue,minigames}/index.ts',
  {
    import: 'default',
  },
);
const EXPERIENCES = {
  explore: 'explorer',
  activity: 'activities',
  talk: 'dialogue',
  play: 'minigames',
} as const;

interface CurrentArea {
  definition: AreaDefinition;
  instance: AreaInstance;
  models: ModelScope;
}

const MAX_DELTA = 0.05;

function gpuName(renderer: WebGLRenderer): string {
  const context = renderer.getContext();
  const info = context.getExtension('WEBGL_debug_renderer_info');
  return String(context.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : context.RENDERER));
}

export class Game implements GameContext {
  readonly events = createEvents();
  readonly camera = new PerspectiveCamera(55, 1, 0.1, 200);
  readonly renderer: WebGLRenderer;
  readonly environment: GameContext['environment'];
  readonly photograph: GameContext['photograph'];
  quality: QualityProfile;
  mode: GameContext['mode'] = 'menu';

  private readonly systems: GameSystem[] = [];
  private readonly models: ReturnType<typeof createModelCache>;
  private readonly locators = new Map<AnchorTarget['kind'], (id: Id) => Vec3 | null>();
  private readonly loading: HTMLElement;
  private readonly systemMotion = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly point = new Vector3();
  private readonly programs = new WeakSet<object>();
  private readonly pictures = new Map<Id, Texture>();
  private readonly autoQuality = createAutoQuality();
  private area: CurrentArea | null = null;
  private experience: ExperienceInstance | null = null;
  /** Il riquadro dell'esperienza mentre si cammina, e come chiuderla. */
  private walkCard: HTMLElement | null = null;
  private leaveWalk: (() => void) | null = null;
  private finish: Finish | null = null;
  private travelling = false;
  /** Si sta cambiando area: il menu aspetta. */
  get busy(): boolean {
    return this.travelling;
  }
  private opening = false;
  private lastTime = 0;
  /** L'immagine sullo schermo non vale più: la tela è stata svuotata o il pannello è appena cambiato. */
  private stale = true;

  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly overlay: HTMLElement,
    readonly content: GameContent,
    readonly save: SaveSession,
  ) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    const { quality } = save.state.settings;
    this.quality = profileFor(
      quality === 'auto' ? startingLevel(gpuName(this.renderer), navigator.hardwareConcurrency) : quality,
      devicePixelRatio,
    );
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.info.autoReset = false;
    // Serve al taglio delle stanze visto dall'alto.
    this.renderer.localClippingEnabled = true;
    this.environment = createEnvironments(this.renderer);
    const photograph = createPhotographer(this.renderer);
    this.photograph = (name, at, subject) => {
      const picture = this.pictures.get(name) ?? photograph(subject(), at);
      this.pictures.set(name, picture);
      // Prima che la stanza butti i materiali della foto: la prossima usa gli stessi shader.
      this.keepPrograms();
      return picture;
    };
    // Si preparano mentre si legge il menu; un eventuale errore lo mostra chi entra in un'area.
    loadSurfaces().catch(() => {});
    this.models = createModelCache(content.models);
    this.loading = el('div', { class: 'loading', role: 'status' }, this.text('loading.area'));
    this.loading.hidden = true;
    overlay.append(this.loading);

    this.events.on('room:entered', ({ areaId, roomId }) => this.visit(`${areaId}/${roomId}`));
    this.events.on('activity:completed', ({ activityId, first }) => {
      if (!first) return;
      for (const { id } of coursesEndedBy(activityId, save.state, content))
        this.events.emit('course:completed', { courseId: id });
    });
    this.provideAnchor('interactable', (id) => {
      const item = this.area?.definition.interactables.find((candidate) => candidate.id === id);
      return item ? [item.position[0], item.position[1] + (item.labelHeight ?? 1.5), item.position[2]] : null;
    });
    this.provideAnchor('room', (id) => {
      const rooms = this.area?.definition.rooms ?? [];
      const room = rooms.find((candidate) => candidate.id === id);
      if (!room) return null;
      const x = (room.min[0] + room.max[0]) / 2;
      // Se dietro il muro c'è un'altra stanza, il nome resta dentro la sua.
      const behind = rooms.some(
        (r) => r !== room && r.max[1] <= room.min[1] + 0.5 && r.min[0] - 1 < x && r.max[0] + 1 > x,
      );
      return behind ? [x, 0, room.min[1] + 1.6] : [x, CUT_HEIGHT, room.min[1]];
    });
    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      this.events.emit('notify', { textKey: 'error.context', tone: 'alert' });
    });
    this.events.on('settings:changed', () => this.applySettings());
    this.applySettings();
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();

    for (const [file, create] of Object.entries(systemFiles)) {
      try {
        this.systems.push(create(this));
      } catch (error) {
        console.error(`Sistema ${file} non avviato`, error);
      }
    }
    this.renderer.setAnimationLoop((time) => this.frame(time));
  }

  get reducedMotion(): boolean {
    const { reducedMotion } = this.save.state.settings;
    return reducedMotion === 'system' ? this.systemMotion.matches : reducedMotion === 'on';
  }

  text(key: TextKey, values: Readonly<Record<string, string | number>> = {}): string {
    const text = this.content.texts.get(key);
    if (text === undefined) console.error(`Testo «${key}» mancante`);
    return (text ?? key).replace(/\{(\w+)\}/g, (match, name: string) => String(values[name] ?? match));
  }

  provideAnchor(kind: AnchorTarget['kind'], locate: (id: Id) => Vec3 | null): () => void {
    this.locators.set(kind, locate);
    return () => {
      if (this.locators.get(kind) === locate) this.locators.delete(kind);
    };
  }

  locate(target: AnchorTarget): Vec3 | null {
    return this.locators.get(target.kind)?.(target.kind === 'player' ? 'player' : target.id) ?? null;
  }

  anchor(target: AnchorTarget): ScreenAnchor | null {
    const position = this.locate(target);
    if (!position) return null;
    this.point.set(...position).project(this.view?.camera ?? this.camera);
    const { x, y, z } = this.point;
    return {
      x: ((x + 1) / 2) * this.canvas.clientWidth,
      y: ((1 - y) / 2) * this.canvas.clientHeight,
      visible: Math.abs(x) <= 1 && Math.abs(y) <= 1 && Math.abs(z) <= 1,
    };
  }

  /** Riprende dall'ultima posizione salvata, oppure entra nel campus. */
  async resume(): Promise<void> {
    const { location } = this.save.state;
    const area = location && this.content.areas.get(location.areaId);
    if (!location || !area) return this.travel('campus');
    const [x, , z] = location.position;
    const { min, max } = area.bounds;
    const inside = x >= min[0] && x <= max[0] && z >= min[1] && z <= max[1];
    // La quota è quella dell'area: chi ha salvato a metà di un salto non resta per aria.
    const y = area.spawns.default.position[1];
    return this.enter(area, inside ? { ...location, position: [x, y, z] } : area.spawns.default);
  }

  async travel(areaId: Id, spawnId: Id = 'default'): Promise<void> {
    const area = this.content.areas.get(areaId);
    if (!area) throw new Error(`Area «${areaId}» sconosciuta`);
    return this.enter(area, area.spawns[spawnId] ?? area.spawns.default);
  }

  private async enter(definition: AreaDefinition, arrival: Pose): Promise<void> {
    if (this.travelling) return;
    // Qui passano viaggi, «Portami lì» e la ripresa: un gioco a piedi non esce dal suo posto.
    const left = this.leaveWalk !== null;
    this.leaveWalk?.();
    this.travelling = true;
    // Fra un piano e l'altro si va in ascensore: si aspetta lì dentro, e il piano di partenza si libera subito,
    // perché i due non stiano in memoria insieme.
    const from = this.area?.definition;
    let lift: Lift | null = null;
    const back = this.save.state.location;
    if (from && isRide(from.id, definition.id)) {
      lift = createLift(this.overlay, {
        to: definition.id,
        name: this.text(definition.nameKey),
        still: this.reducedMotion,
        settings: this.save.state.settings,
      });
      await lift.ride();
      this.leaveArea();
    }
    this.loading.hidden = lift !== null;
    const models = this.models.scope();
    let instance: AreaInstance | null = null;
    try {
      const load = areaFiles[`../world/${definition.id}/index.ts`];
      if (!load) throw new Error(`Manca src/world/${definition.id}/index.ts`);
      const [create] = await Promise.all([load(), loadSurfaces()]);
      instance = await create({ game: this, definition, models });
      // Sul telefono le texture dell'area si riducono prima di andare in memoria grafica.
      if (isPhone()) await capTextures(instance.scene);
      this.placeCamera(arrival);
      await this.renderer.compileAsync(instance.scene, this.camera);
    } catch (error) {
      console.error(`Area «${definition.id}» non caricata`, error);
      if (instance) disposeTree(instance.scene);
      models.dispose();
      this.travelling = false;
      this.loading.hidden = true;
      // Il piano di partenza non c'è più: lo si ricarica, con le porte ancora chiuse.
      if (lift && from) await this.enter(from, back ?? from.spawns.default);
      await lift?.arrive();
      this.events.emit('notify', { textKey: 'error.area', tone: 'alert' });
      return;
    }
    // La vecchia area si libera solo quando la nuova è pronta: un errore lascia il giocatore dov'era.
    this.leaveArea();
    this.area = { definition, instance, models };
    this.aimFar();
    for (const system of this.systems) {
      try {
        await system.areaEntered?.(instance, definition, arrival, models);
      } catch (error) {
        console.error('Sistema non entrato nell’area', error);
      }
    }
    // Anche i personaggi, arrivati adesso: altrimenti il primo fotogramma si blocca.
    await this.renderer.compileAsync(instance.scene, this.camera);
    this.save.update((draft) => {
      draft.location = { areaId: definition.id, position: arrival.position, heading: arrival.heading };
    });
    this.mode = 'world';
    this.travelling = false;
    this.loading.hidden = true;
    this.canvas.focus({ preventScroll: true });
    this.visit(definition.id);
    this.events.emit('area:entered', { areaId: definition.id });
    await lift?.arrive();
    // Detto a viaggio finito, quando si può leggere.
    if (left) this.events.emit('notify', { textKey: 'walk.left', tone: 'status' });
    // Dalla piazza si va al Garage: le sue stanze si scaricano intanto.
    if (definition.id === 'campus') this.prefetch('room-');
    // Le stanze di sotto si scaricano entrando nel Garage, non dalla piazza.
    if (definition.id === 'garage') this.prefetch('sotto-');
  }

  private prefetch(prefix: string): void {
    for (const id of this.content.models.keys()) if (id.startsWith(prefix)) this.models.prefetch(id);
  }

  private visit(place: string): void {
    if (this.save.state.visited.includes(place)) return;
    this.save.update((draft) => {
      draft.visited.push(place);
    });
  }

  /**
   * Gli shader restano pronti: compilarli è quasi tutta l'attesa di un cambio di area, tenerli non costa
   * niente. Non quelli di ShaderMaterial (la chiave comincia con un numero): per three.js cambiano a ogni nuovo materiale.
   */
  private keepPrograms(): void {
    for (const program of this.renderer.info.programs ?? []) {
      if (this.programs.has(program) || /^\d/.test(program.cacheKey)) continue;
      this.programs.add(program);
      program.usedTimes++;
    }
  }

  private leaveArea(): void {
    if (!this.area) return;
    const { definition, instance, models } = this.area;
    this.keepPrograms();
    this.events.emit('area:left', { areaId: definition.id });
    for (const system of this.systems) system.areaLeaving?.();
    this.area = null;
    instance.dispose?.();
    disposeTree(instance.scene);
    models.dispose();
  }

  meets(conditions: readonly Condition[] | undefined): boolean {
    return meetsAll(conditions, this.save.state, this.content);
  }

  discover(discoveryId: Id): void {
    const first = !(discoveryId in this.save.state.discoveries);
    if (first)
      this.save.update((draft) => {
        draft.discoveries[discoveryId] = Date.now();
      });
    this.events.emit('discovery:found', { discoveryId, first });
  }

  offer(favourId: Id): void {
    if (this.save.state.favours.includes(favourId)) return;
    this.save.update((draft) => {
      draft.favours.push(favourId);
    });
    this.events.emit('favour:offered', { favourId });
  }

  async goTo(target: InteractionTarget): Promise<boolean> {
    if (this.mode !== 'world' || this.opening || this.travelling) return false;
    const place = standingBy(target, this.content, (conditions) => this.meets(conditions));
    if (!place) return false;
    if (place.area.id === this.area?.definition.id) this.events.emit('player:place', place.pose);
    else await this.enter(place.area, place.pose);
    const { interactableId, npcId, pose } = place;
    this.events.emit('player:brought', { interactableId, npcId, position: pose.position });
    return true;
  }

  /**
   * Prima di aprire: l'attività da rifare torna al primo passo, il minigioco trovato entra nel Libretto.
   * Se al minigioco manca qualcosa si apre lo stesso, per dirlo, ma non conta come trovato.
   */
  private prepare(target: InteractionTarget): void {
    if (target.kind === 'activity' && target.restart) {
      const activity = this.content.activities.get(target.activityId);
      const simulation = activity && this.content.simulations.get(activity.simulationId);
      const progress = this.save.state.activities[target.activityId];
      if (simulation && progress)
        this.save.update((draft) => {
          draft.activities[activity.id] = restarted(activity, simulation, progress);
        });
    }
    if (
      target.kind === 'play' &&
      !(target.minigameId in this.save.state.minigames) &&
      this.meets(this.content.minigames.get(target.minigameId)?.requires)
    ) {
      this.save.update((draft) => {
        draft.minigames[target.minigameId] = newMinigame();
      });
      this.events.emit('minigame:found', { minigameId: target.minigameId });
    }
  }

  async open(target: InteractionTarget): Promise<void> {
    if (target.kind === 'travel') return this.travel(target.areaId, target.spawnId);
    if (target.kind === 'discover') return this.discover(target.discoveryId);
    // Durante un viaggio l'area sta per cambiare: niente si apre finché non è finito.
    if (this.mode !== 'world' || this.opening || this.travelling) return;
    // Aprire altro lascia il gioco a piedi.
    this.leaveWalk?.();
    this.opening = true;
    const load = experienceFiles[`../${EXPERIENCES[target.kind]}/index.ts`];
    const targetId =
      target.kind === 'explore'
        ? target.objectId
        : target.kind === 'activity'
          ? target.activityId
          : target.kind === 'play'
            ? target.minigameId
            : target.npcId;
    const models = this.models.scope();
    let closed = false;
    let next: InteractionTarget | undefined;
    // A piedi non c'è una finestra che senta Esc: senza questo aprirebbe il menu.
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      close();
    };
    const close = () => {
      closed = true;
      window.removeEventListener('keydown', onEscape, true);
      const instance = this.experience;
      this.experience = null;
      this.walkCard?.remove();
      this.walkCard = null;
      this.leaveWalk = null;
      instance?.dispose?.();
      if (instance?.view) disposeTree(instance.view.scene);
      models.dispose();
      this.mode = 'world';
      this.canvas.focus({ preventScroll: true });
      this.events.emit('experience:closed', { target });
      if (next) void this.open(next);
    };
    try {
      if (!load) throw new Error(`Manca src/${EXPERIENCES[target.kind]}/index.ts`);
      const create = await load();
      this.prepare(target);
      const title = el('h2');
      const body = el('div');
      const dialog = openDialog('experience', '', close);
      const leave = () => (this.walkCard ? close() : dialog.close());
      const walk = () => {
        if (closed || this.walkCard) return;
        const card = el('aside', { class: 'walk' });
        card.setAttribute('aria-label', dialog.getAttribute('aria-label') ?? '');
        card.append(...dialog.childNodes);
        // Tolta senza chiuderla: l'esperienza non finisce.
        dialog.remove();
        document.body.append(card);
        this.walkCard = card;
        this.leaveWalk = close;
        window.addEventListener('keydown', onEscape, true);
        this.mode = 'world';
        this.canvas.focus({ preventScroll: true });
      };
      const setTitle = (text: string) => {
        title.textContent = text;
        dialog.setAttribute('aria-label', text);
      };
      dialog.append(el('header', {}, title, button(this.text('common.close'), leave)), body);
      dialog.showModal();
      this.mode = 'experience';
      try {
        const instance = await create({
          game: this,
          targetId,
          target,
          models,
          panel: {
            body,
            setTitle,
            close: (after) => {
              next = after;
              leave();
            },
            walk,
          },
        });
        if (closed) {
          instance.dispose?.();
          if (instance.view) disposeTree(instance.view.scene);
          return;
        }
        this.experience = instance;
        this.resize();
        this.events.emit('experience:opened', { target });
      } catch (error) {
        dialog.close();
        throw error;
      }
    } catch (error) {
      console.error('Esperienza non aperta', error);
      if (!closed) models.dispose();
      this.events.emit('notify', { textKey: 'error.experience', tone: 'alert' });
    } finally {
      this.opening = false;
    }
  }

  get walking(): boolean {
    return this.walkCard !== null;
  }

  snapshot(from: Vec3, to: Vec3, width: number, height: number): HTMLCanvasElement {
    const photo = document.createElement('canvas');
    photo.width = width;
    photo.height = height;
    const context = photo.getContext('2d');
    if (!this.area || !context) return photo;
    const { domElement } = this.renderer;
    const { camera } = this;
    const { instance } = this.area;
    // Scatta la telecamera di gioco, spostata per un istante: è da lei che l'area decide quali stanze e quale
    // esterno disegnare.
    const before = new PerspectiveCamera().copy(camera, false);
    camera.position.set(...from);
    camera.lookAt(...to);
    camera.fov = 45;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    instance.update?.(0);
    // Chi guarda la foto non deve trovarci il proprio avatar.
    const me = instance.scene.getObjectByName('player');
    const shown = me?.visible ?? false;
    if (me) me.visible = false;
    // Il diradamento di ciò che copre il giocatore vale per la telecamera di gioco, non per la foto.
    const thinning = seeThrough.value.w;
    seeThrough.value.w = 0;
    // Disegnata sulla tela di gioco e copiata subito: il fotogramma dopo la ricopre.
    this.renderer.render(instance.scene, camera);
    seeThrough.value.w = thinning;
    if (me) me.visible = shown;
    camera.copy(before, false);
    camera.updateMatrixWorld();
    instance.update?.(0);
    const scale = Math.max(width / domElement.width, height / domElement.height);
    const wide = width / scale;
    const high = height / scale;
    context.drawImage(
      domElement,
      (domElement.width - wide) / 2,
      (domElement.height - high) / 2,
      wide,
      high,
      0,
      0,
      width,
      height,
    );
    this.stale = true;
    return photo;
  }

  /** Numeri per le prove e per la pagina ?debug. */
  stats() {
    const { memory, render } = this.renderer.info;
    return {
      area: this.area?.definition.id ?? null,
      quality: this.quality.level,
      calls: render.calls,
      triangles: render.triangles,
      geometries: memory.geometries,
      textures: memory.textures,
      models: this.models.size,
    };
  }

  private get view(): { scene: Scene; camera: PerspectiveCamera; contact?: number } | null {
    return this.experience?.view ?? (this.area && { scene: this.area.instance.scene, camera: this.camera });
  }

  private frame(time: number): void {
    const elapsed = (time - this.lastTime) / 1000;
    this.lastTime = time;
    const delta = Math.min(elapsed, MAX_DELTA);
    if (this.mode !== 'menu' && !this.travelling) {
      if (!this.experience?.still) this.area?.instance.update?.(delta);
      for (const system of this.systems) system.update?.(delta);
      this.experience?.update?.(delta);
      if (this.save.state.settings.quality === 'auto') {
        const level = this.autoQuality(this.quality.level, elapsed);
        if (level !== this.quality.level) this.setQuality(level);
      }
    }
    const view = this.view;
    // Durante un viaggio resta l'ultima immagine: disegnare fermerebbe la preparazione degli shader.
    if (!view || this.travelling) return;
    if (this.experience?.still && !this.stale) return;
    this.stale = false;
    // Con più passaggi i conti si sommano: si azzerano una volta per fotogramma.
    this.renderer.info.reset();
    if (this.quality.level !== 'high') return this.renderer.render(view.scene, view.camera);
    if (!this.finish) {
      this.finish = createFinish(this.renderer, view.scene, view.camera);
      this.resize();
    }
    this.finish.render(view.scene, view.camera, view.contact ?? 0.7);
  }

  /** Inquadratura di partenza; poi la camera la muove src/player. */
  private placeCamera({ position: [x, y, z], heading }: Pose): void {
    this.camera.position.set(x - Math.sin(heading) * 5, y + 3, z - Math.cos(heading) * 5);
    this.camera.lookAt(x, y + 1.4, z);
  }

  private applySettings(): void {
    const { quality, uiScale, highContrast } = this.save.state.settings;
    const root = document.documentElement;
    root.style.setProperty('--ui-scale', String(uiScale));
    root.dataset.contrast = highContrast ? 'high' : 'normal';
    root.dataset.motion = this.reducedMotion ? 'reduced' : 'full';
    this.setQuality(quality === 'auto' ? this.quality.level : quality);
  }

  private aimFar(): void {
    this.camera.far = this.area?.instance.reach ?? this.quality.drawDistance;
    this.camera.updateProjectionMatrix();
  }

  private setQuality(level: QualityLevel): void {
    this.quality = profileFor(level, devicePixelRatio);
    this.aimFar();
    if (level !== 'high') {
      this.finish?.dispose();
      this.finish = null;
    }
    if (this.renderer.shadowMap.enabled !== this.quality.shadows) {
      this.renderer.shadowMap.enabled = this.quality.shadows;
      this.view?.scene.traverse((node) => {
        if (node instanceof Mesh) for (const material of [node.material].flat()) material.needsUpdate = true;
      });
    }
    this.resize();
  }

  private resize(): void {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (width === 0 || height === 0) return;
    this.renderer.setPixelRatio(pixelRatioFor(this.quality, width, height));
    this.renderer.setSize(width, height, false);
    this.stale = true;
    this.finish?.resize(width, height, this.renderer.getPixelRatio());
    for (const camera of [this.camera, this.experience?.view?.camera]) {
      if (!camera) continue;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    }
  }
}
