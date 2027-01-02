// Il pannello comune a ogni attività guidata: moduli, compito, tre modalità, suggerimenti.
// Ciò che cambia da un'attività all'altra arriva da `GuideParts`.

import './panel.css';
import type {
  ActivityStep,
  GameContext,
  Id,
  InteractionTarget,
  Json,
  SimAction,
  SoundCue,
  TextKey,
} from '../../contracts';
import { briefing, howtoOf } from '../../explorer/briefing';
import { touchKey } from '../../explorer/touch';
import { actionTargets, beatMs, demoView } from './demo';
import { button, group, make } from './dom';
import { createFinale, openedSince, openThings } from './finale';
import {
  currentPosition,
  moduleEntry,
  nextTouch,
  openModule,
  perform,
  restart,
  solve,
  stamp,
  startSession,
  type Outcome,
} from './session';

export interface GuideView {
  state: Json;
  /** Ciò che si indica: il gesto della dimostrazione, o la cosa da toccare. */
  highlights: string[];
  /** Nel passo aperto non si è ancora mosso niente. */
  untouched: boolean;
  moduleId: Id | undefined;
  step: ActivityStep | null;
  demo: boolean;
}

export interface GuideParts {
  /** Prefisso dei testi delle spie: `<prefisso>.lamp.<modulo>`. */
  prefix: string;
  safetyShortKey?: TextKey;
  /** Che cosa indicare mentre la dimostrazione compie un'azione. */
  targets?(action: SimAction): string[];
  /** Dati vivi sotto il compito, sul display. */
  readout?(state: Json, moduleIndex: number): HTMLElement | null;
  /** I comandi di «Provo da solo» per il passo aperto (null: attività finita). */
  selfControls(step: ActivityStep | null): HTMLElement | null;
  /** Dopo un'azione del giocatore: cosa dire, se è andata storta, che suono fare. */
  react(action: SimAction, outcome: Outcome, step: ActivityStep | null): Reaction;
  /** Suono quando lo stato cambia, con un'azione o con un aiuto. */
  cue?(before: Json, after: Json, completed: boolean): SoundCue | undefined;
  onStep?(step: ActivityStep | null): void;
  /** Dopo ogni disegno del pannello: qui si aggiorna la scena. */
  onView(view: GuideView): void;
  /** «Funziona!»: l'inquadratura va su ciò che si è fatto. */
  celebrate?(): void;
  /** Porta in fondo il disegno che si sta ancora muovendo. Vero se ce n'era uno. */
  finish?(): boolean;
}

export interface Reaction {
  feedback: string[];
  failed: boolean;
  cue: SoundCue;
}

export interface GuideOptions {
  game: GameContext;
  activityId: Id;
}

export type Guide = ReturnType<typeof createGuide>;

const SLOW = 1.8;
/** Quanto dura «Funziona!» prima della scheda finale. */
const CHEER_MS = 2000;

export function createGuide(host: HTMLElement, { game, activityId }: GuideOptions, parts: GuideParts) {
  const activity = game.content.activities.get(activityId)!;
  const simulation = game.content.simulations.get(activity.simulationId)!;
  const t = (key: TextKey) => game.text(touchKey(game, key));

  let session = startSession(activity, simulation, game.save.state.activities[activityId]);
  let demo: { beat: number; paused: boolean; slow: boolean } | null = null;
  let feedback: string[] = [];
  let cheer = false;
  let advised = '';
  const opened = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Il finale: prima «Funziona!», poi la scheda; con «Resto a provare» il banco resta libero.
  let ending: {
    phase: 'cheer' | 'card' | 'stay';
    opened: string[];
    first: boolean;
    shown: boolean;
  } | null = null;
  let cheering: ReturnType<typeof setTimeout> | undefined;
  /** I comandi sono fermi mentre il finale è in vista. */
  const over = () => ending !== null && ending.phase !== 'stay';

  const root = make('div', game.reducedMotion ? 'cg-activity cg-still' : 'cg-activity');
  // In cima il compito, o la targhetta del finale.
  const top = make('div', 'cg-activity-top');
  const controls = make('div', 'cg-activity-controls');
  // Sempre lo stesso nodo, così i lettori di schermo annunciano ciò che cambia.
  const status = make('div', 'cg-activity-status');
  status.setAttribute('role', 'status');
  root.append(top, status, controls);
  // L'avviso di sicurezza: una riga sola sotto il compito, il resto dietro «Di più».
  let safety: HTMLElement | null = null;
  if (activity.safetyKeys) {
    const sign = make('span', 'cg-ico');
    sign.dataset.icon = 'warning';
    const notes = activity.safetyKeys.map((key) => make('p', 'cg-activity-note', t(key)));
    const words = parts.safetyShortKey
      ? group(
          'cg-activity-warn',
          make('span', '', t(parts.safetyShortKey)),
          more('real', t('activity.more'), ...notes),
        )
      : group('', ...notes);
    safety = group('cg-activity-safety', sign, words);
  }
  host.append(root);

  // «Come si fa»: la spiegazione sopra la scena, prima di cominciare.
  const workspace = host.closest<HTMLElement>('.workspace');
  const surface = workspace?.querySelector<HTMLElement>('.workspace-surface');
  const howto = howtoOf(activityId);
  let card: HTMLElement | null = null;

  function closeCard(): void {
    if (!card) return;
    card.remove();
    card = null;
    if (surface) surface.inert = false;
  }

  /** `back` rimette il fuoco dove si era. */
  function openCard(back: () => void): void {
    if (!howto || !workspace || card) return;
    const begin = button(
      t('activity.begin'),
      'begin',
      () => {
        closeCard();
        back();
      },
      'cg-btn cg-btn-primary',
    );
    begin.autofocus = true;
    card = make('div', game.reducedMotion ? 'cg-howto mg-still' : 'cg-howto');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', t('how.help'));
    const words = briefing(activityId, howto, (key, values) => game.text(touchKey(game, key), values));
    card.append(group('cg-howto-sheet', words, begin));
    if (surface) surface.inert = true;
    workspace.append(card);
    begin.focus();
  }

  const step = () => currentPosition(activity, session)?.step ?? null;
  const sound = (cue: SoundCue) => game.events.emit('sound', { cue });
  const followStep = () => parts.onStep?.(step());

  function save(): void {
    game.save.update((draft) => {
      draft.activities[activityId] = structuredClone(session.progress);
    });
  }

  /** Applica il risultato di un gesto o di un aiuto: salvataggio, eventi, suoni. */
  function commit(outcome: Outcome, cue?: SoundCue): void {
    cheer = false;
    const before = session.state;
    session = outcome.session;
    const { completed } = outcome;
    const openBefore = outcome.activityCompleted ? openThings(game) : null;
    if (completed) {
      const moduleId = completed.module.id;
      const stepId = completed.step.id;
      const first = session.progress.times === 0;
      if (outcome.activityCompleted) session = { ...session, progress: stamp(session.progress, Date.now()) };
      const mode = session.progress.completionMode[`${moduleId}/${stepId}`]!;
      save();
      followStep();
      game.events.emit('step:completed', { activityId, moduleId, stepId, mode });
      if (outcome.moduleCompleted) game.events.emit('module:completed', { activityId, moduleId });
      if (outcome.activityCompleted) game.events.emit('activity:completed', { activityId, first });
      feedback = [...feedback, t(completed.step.successKey)];
      cheer = true;
      if (openBefore) finish(openedSince(game, openBefore), first);
    }
    const own = parts.cue?.(before, session.state, completed !== undefined);
    if (own) sound(own);
    else if (completed) sound('success');
    else if (cue) sound(cue);
  }

  function finish(opened: string[], first: boolean): void {
    stopDemo();
    closeCard();
    ending = { phase: 'cheer', opened, first, shown: false };
    parts.celebrate?.();
    clearTimeout(cheering);
    cheering = setTimeout(() => {
      ending!.phase = 'card';
      render();
    }, CHEER_MS);
  }

  /** Chiude la finestra dell'attività, come il tasto Chiudi. */
  const leave = () => host.closest('dialog')?.close();

  /** Esce e porta alla prossima cosa del corso, che poi si apre. */
  function goOn(target: InteractionTarget): void {
    const stop = game.events.on('experience:closed', () => {
      stop();
      void game.goTo(target).then(() => game.open(target));
    });
    leave();
  }

  /** «Funziona!» e poi la scheda, al posto di moduli, compito e comandi. */
  function renderEnding(): void {
    status.replaceChildren();
    const title = make('h3', '', t(ending!.phase === 'cheer' ? 'finale.wow' : 'finale.title'));
    top.replaceChildren(group('cg-activity-plate', title));
    controls.tabIndex = -1;
    if (ending!.phase === 'cheer') {
      const words = make('div', 'cg-activity-words cg-win cg-display');
      words.append(make('p', 'cg-finale-wow', t('finale.wow')), make('p', '', feedback.at(-1) ?? ''));
      controls.replaceChildren(group('cg-finale', mascot('pixel'), words));
      controls.focus();
      return;
    }
    const focused = root.contains(document.activeElement)
      ? (document.activeElement as HTMLElement).dataset.key
      : undefined;
    const card = createFinale({
      game,
      activityId,
      opened: ending!.opened,
      first: ending!.first,
      exit: () => void leave(),
      next: goOn,
      stay: () => {
        ending!.phase = 'stay';
        feedback = [];
        cheer = false;
        render();
      },
    });
    controls.replaceChildren(card.element);
    // Appena compare, il tasto principale è già scelto; ai disegni successivi il fuoco resta dov'era.
    const same = ending!.shown ? controls.querySelector<HTMLElement>(`[data-key="${focused}"]`) : null;
    (same ?? card.main).focus();
    ending!.shown = true;
  }

  // Sulla scheda finale anche E esce, come Invio ed Esc.
  root.addEventListener('keydown', (event) => {
    if (ending?.phase !== 'card' || event.repeat || event.key.toLowerCase() !== 'e') return;
    event.preventDefault();
    event.stopPropagation();
    leave();
  });

  /** Un gesto del giocatore. */
  function act(action: SimAction): void {
    if (demo || over()) return;
    closeCard();
    const current = step();
    const outcome = perform(activity, simulation, session, action);
    const reaction = parts.react(action, outcome, current);
    feedback = reaction.feedback;
    commit(outcome, reaction.cue);
    render();
  }

  /** Un consiglio senza azioni: per esempio un comando che in questo passo non serve. */
  function say(key: TextKey): void {
    closeCard();
    feedback = [t(key)];
    cheer = false;
    render();
  }

  function schedule(): void {
    clearTimeout(timer);
    const beats = step()?.demo;
    if (!demo || demo.paused || !beats || demo.beat >= beats.length - 1) return;
    timer = setTimeout(
      () => {
        demo!.beat++;
        render();
        schedule();
      },
      beatMs(beats[demo.beat]!) * (demo.slow ? SLOW : 1),
    );
  }

  function startDemo(): void {
    closeCard();
    demo = { beat: 0, paused: false, slow: demo?.slow ?? false };
    feedback = [];
    cheer = false;
    render();
    schedule();
  }

  function stopDemo(): void {
    clearTimeout(timer);
    demo = null;
  }

  function helpWith(mode: 'demo' | 'assisted'): void {
    const current = step();
    if (!current) return;
    // Premuto di nuovo mentre BYTE lavora: si salta alla fine, senza andare avanti.
    if (mode === 'assisted' && parts.finish?.()) return;
    closeCard();
    stopDemo();
    feedback =
      mode === 'assisted' ? current.demo.flatMap((b) => (b.kind === 'say' ? [t(b.textKey)] : [])) : [];
    commit(solve(activity, simulation, session, current.id, mode), 'part-place');
    render();
  }

  const key = button;

  function startOver(): void {
    closeCard();
    stopDemo();
    clearTimeout(cheering);
    ending = null;
    feedback = [];
    cheer = false;
    session = restart(activity, simulation, session);
    save();
    followStep();
    render();
  }

  function toggle(label: string, id: string, pressed: boolean, onClick: () => void): HTMLButtonElement {
    const node = key(label, id, onClick);
    node.setAttribute('aria-pressed', String(pressed));
    return node;
  }

  /** Un comando secondario: solo l'icona, il nome resta per chi non vede e al passaggio del mouse. */
  function tool(icon: string, label: string, id: string, onClick: () => void): HTMLButtonElement {
    const node = key('', id, onClick, 'cg-btn cg-tool');
    node.dataset.icon = icon;
    node.title = label;
    node.setAttribute('aria-label', label);
    return node;
  }

  /** Ciò che si apre a richiesta resta com'era anche dopo un nuovo disegno. */
  function more(id: string, summary: string, ...children: Node[]): HTMLDetailsElement {
    const node = make('details', 'cg-more');
    node.open = opened.has(id);
    const head = make('summary', '', summary);
    head.dataset.key = id;
    node.append(head, ...children);
    node.addEventListener('toggle', () => (node.open ? opened.add(id) : opened.delete(id)));
    return node;
  }

  function mascot(who: 'byte' | 'pixel'): HTMLElement {
    const node = make('span', 'cg-mascot');
    node.dataset.who = who;
    node.setAttribute('role', 'img');
    node.setAttribute('aria-label', t(`activity.${who}`));
    return node;
  }

  function modules(): HTMLElement {
    const list = make('ol', 'cg-activity-modules');
    list.setAttribute('aria-label', t('activity.modules'));
    activity.modules.forEach((module) => {
      const done = session.progress.completedModules.includes(module.id);
      const node = key(
        '',
        `module-${module.id}`,
        () => {
          closeCard();
          stopDemo();
          feedback = [];
          session = openModule(activity, simulation, session, module.id);
          save();
          followStep();
          render();
        },
        'cg-activity-module',
      );
      node.append(make('span', 'cg-activity-lamp'), make('span', '', t(`${parts.prefix}.lamp.${module.id}`)));
      node.title = t(module.titleKey);
      node.setAttribute('aria-label', t(module.titleKey));
      node.disabled = !moduleEntry(activity, session.progress, module.id);
      if (session.progress.current?.moduleId === module.id) node.setAttribute('aria-current', 'step');
      const item = make('li', done ? 'cg-done' : '');
      item.append(node);
      list.append(item);
    });
    return list;
  }

  /** Il compito, sul display. */
  function task(live: Node | null): HTMLElement {
    const position = currentPosition(activity, session);
    const words = make('div', 'cg-activity-words cg-display');
    words.append(make('p', 'cg-activity-task', t(position ? position.step.instructionKey : 'activity.done')));
    // I dettagli del compito (righe, valori) stanno dietro «Di più».
    const detail = position?.step.instructionKey.replace(/\.task$/, '.more');
    if (position && detail && detail !== position.step.instructionKey && game.content.texts.has(detail))
      words.append(more(`task-${position.step.id}`, t('activity.more'), make('p', '', t(detail))));
    if (live) words.append(live);
    return group('cg-activity-card', words);
  }

  function modeCard(mode: 'self' | 'demo' | 'assisted', icon: string, onClick?: () => void): HTMLElement {
    const title = t(`activity.mode.${mode}`);
    const symbol = make('span', 'cg-ico');
    symbol.dataset.icon = icon;
    const hint = make('small', '', t(`activity.mode.${mode}.hint`));
    hint.id = `cg-mode-${mode}`;
    const content = [symbol, make('span', '', title), hint];
    // «Provo da solo» è il modo in cui si è già: si vede scelto, non si preme.
    if (!onClick) {
      const card = group('cg-card cg-lit', ...content);
      card.setAttribute('aria-current', 'true');
      return card;
    }
    const card = key('', `mode-${mode}`, onClick, 'cg-btn cg-light cg-card');
    card.setAttribute('aria-label', title);
    card.setAttribute('aria-describedby', hint.id);
    card.append(...content);
    return card;
  }

  function demoControls(textKey: TextKey | null): HTMLElement {
    const current = step()!;
    const atEnd = demo!.beat >= current.demo.length - 1;
    const main = atEnd
      ? key(t('activity.understood'), 'demo-main', () => helpWith('demo'), 'cg-btn cg-btn-primary')
      : key(
          t(demo!.paused ? 'activity.resume' : 'activity.pause'),
          'demo-main',
          () => {
            demo!.paused = !demo!.paused;
            render();
            schedule();
          },
          'cg-btn cg-btn-primary',
        );
    return group(
      'cg-activity-demo',
      make('p', 'cg-activity-explain', textKey ? t(textKey) : ''),
      group(
        'cg-activity-row',
        main,
        tool('repeat', t('activity.repeat'), 'demo-repeat', startDemo),
        toggleTool('slow', t('activity.slow'), 'demo-slow', demo!.slow, () => {
          demo!.slow = !demo!.slow;
          render();
          schedule();
        }),
        tool('close', t('common.close'), 'demo-close', () => {
          stopDemo();
          render();
        }),
      ),
    );
  }

  function toggleTool(icon: string, label: string, id: string, pressed: boolean, onClick: () => void) {
    const node = tool(icon, label, id, onClick);
    node.setAttribute('aria-pressed', String(pressed));
    return node;
  }

  /** Il suggerimento in vista è uno; il resto si apre. Quando il passo riesce, festeggia PIXEL. */
  function advice(): Node[] {
    if (feedback.length === 0) {
      advised = '';
      return [];
    }
    const main = cheer ? feedback.at(-1)! : feedback[0]!;
    const rest = cheer ? feedback.slice(0, -1) : feedback.slice(1);
    const words = make('div', main === advised ? 'cg-activity-words' : 'cg-activity-words cg-new');
    advised = main;
    const who = cheer ? 'pixel' : 'byte';
    const line = make('p', '', main);
    line.prepend(make('strong', '', `${t(`activity.${who}`)} `));
    if (cheer) {
      words.classList.add('cg-win');
      const tick = make('span', 'cg-ico');
      tick.dataset.icon = 'check';
      line.prepend(tick);
    }
    words.append(line);
    if (rest.length > 0)
      words.append(more('advice', t('activity.more'), ...rest.map((text) => make('p', '', text))));
    return [mascot(cheer ? 'pixel' : 'byte'), words];
  }

  function render(): void {
    // Per i comandi attorno alla scena, che il pannello non disegna.
    host.closest('dialog')?.classList.toggle('cg-ending', over());
    if (over()) {
      renderEnding();
      parts.onView({
        state: session.state,
        highlights: [],
        untouched: false,
        moduleId: session.progress.current?.moduleId,
        step: step(),
        demo: false,
      });
      return;
    }
    const focused = root.contains(document.activeElement)
      ? (document.activeElement as HTMLElement).dataset.key
      : undefined;
    const current = step();
    const view =
      demo && current
        ? demoView(simulation, session.progress.checkpoint, current.demo, demo.beat, parts.targets)
        : null;

    const moduleIndex = activity.modules.findIndex((m) => m.id === session.progress.current?.moduleId);
    const shown = view?.state ?? session.state;
    const live = parts.readout?.(shown, moduleIndex) ?? null;
    top.replaceChildren(task(live), ...(safety ? [safety] : []));
    const content: (HTMLElement | null)[] = [];
    if (!current) {
      if (ending) content.push(key(t('finale.done'), 'finale-done', () => leave(), 'cg-btn cg-btn-primary'));
      content.push(key(t('activity.restart'), 'restart', startOver), parts.selfControls(null));
    } else if (view) content.push(demoControls(view.textKey));
    else {
      content.push(
        parts.selfControls(current),
        group(
          'cg-activity-modes',
          modeCard('self', 'hand'),
          modeCard('demo', 'eye', startDemo),
          modeCard('assisted', 'spark', () => helpWith('assisted')),
        ),
      );
    }
    // L'unico contatore: le spie dei moduli.
    content.push(modules());
    if (howto) {
      const again = () => root.querySelector<HTMLElement>('[data-key="help"]')?.focus();
      content.push(key(t('how.help'), 'help', () => openCard(again), 'cg-btn cg-activity-help'));
    }
    controls.replaceChildren(...content.filter((node) => node !== null));
    status.replaceChildren(...advice());

    // Il fuoco resta dov'era; se quel comando non c'è più, va al primo del passo.
    if (focused !== undefined) {
      const same = root.querySelector<HTMLElement>(`[data-key="${focused}"]:not(:disabled)`);
      const next =
        same ??
        controls.querySelector<HTMLElement>('button:not(:disabled):not([data-key^="module-"])') ??
        controls.querySelector<HTMLElement>('button:not(:disabled)');
      // Finiti i comandi il fuoco resta sul pannello, non cade fuori dalla finestra.
      if (!next) controls.tabIndex = -1;
      (next ?? controls).focus();
    }

    const touch = !view && current ? nextTouch(simulation, session.state, current) : null;
    parts.onView({
      state: shown,
      highlights: view?.highlights ?? (touch ? (parts.targets ?? actionTargets)(touch) : []),
      untouched:
        !view &&
        current !== null &&
        JSON.stringify(session.state) === JSON.stringify(session.progress.checkpoint),
      moduleId: session.progress.current?.moduleId,
      step: current,
      demo: view !== null,
    });
  }

  return {
    get state(): Json {
      return session.state;
    },
    step,
    busy: () => demo !== null,
    act,
    say,
    render,
    more,
    toggle,
    /** Da chiamare quando i comandi dell'attività sono pronti. */
    start(): void {
      followStep();
      const fresh = Object.keys(session.progress.completionMode).length === 0;
      save();
      render();
      if (fresh) openCard(() => surface?.focus());
    },
    dispose(): void {
      stopDemo();
      clearTimeout(cheering);
      closeCard();
      root.remove();
    },
  };
}
