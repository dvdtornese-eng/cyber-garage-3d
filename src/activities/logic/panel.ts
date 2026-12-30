// Il pannello HTML dell'attività guidata: compito, tre modalità, suggerimenti.
// La scena 3D riceve ciò che deve mostrare con `onScene` e rimanda qui i tocchi; tutto si fa anche da tastiera.

import './panel.css';
import type { GameContext, Id, SimAction, SoundCue, TextKey } from '../../contracts';
import { BREADBOARD_COLUMNS, BREADBOARD_ROWS, PINS } from '../../simulation/electronics/circuit';
import { RESISTOR_CHOICES, simulateState, type ElectronicsState } from '../../simulation/electronics';
import { beatMs, demoView } from './demo';
import { pickTerminal, toolFor, type Picking, type Tool } from './pick';
import {
  currentPosition,
  moduleEntry,
  openModule,
  perform,
  solve,
  startSession,
  type Outcome,
} from './session';

export interface ActivityScene {
  state: ElectronicsState;
  highlights: string[];
  view: 'board' | 'bench';
  tool: Tool;
  ohms: number;
  /** Primo punto già scelto per il pezzo che si sta posando. */
  first: string | null;
}

export interface ActivityPanelOptions {
  game: GameContext;
  activityId: Id;
  onScene(scene: ActivityScene): void;
}

const SLOW = 1.8;

export function createActivityPanel(host: HTMLElement, { game, activityId, onScene }: ActivityPanelOptions) {
  const activity = game.content.activities.get(activityId)!;
  const simulation = game.content.simulations.get(activity.simulationId)!;
  const objectParts = game.content.objects.get(activity.objectId ?? '')?.parts ?? [];
  const t = (key: TextKey) => game.text(key);

  let session = startSession(activity, simulation, game.save.state.activities[activityId]);
  let picking: Picking = { tool: 'led', ohms: 330, first: null };
  let demo: { beat: number; paused: boolean; slow: boolean } | null = null;
  let feedback: string[] = [];
  let cheer = false;
  let advised = '';
  const opened = new Set<string>();
  let hole = 'pin-uscita';
  let timer: ReturnType<typeof setTimeout> | undefined;

  const root = make('div', game.reducedMotion ? 'cg-activity cg-still' : 'cg-activity');
  // Targhetta dello strumento: il modulo in corso e a che punto si è.
  const plate = make('div', 'cg-activity-plate');
  const controls = make('div', 'cg-activity-controls');
  // Sempre lo stesso nodo, così i lettori di schermo annunciano ciò che cambia.
  const status = make('div', 'cg-activity-status');
  status.setAttribute('role', 'status');
  root.append(plate, controls, status);
  // L'avviso sta in cima: per intero finché non si è fatto il primo passo, poi su una riga che si riapre.
  const safety = activity.safetyKeys ? make('div', 'cg-activity-safety') : null;
  let safetyShort: boolean | null = null;
  function renderSafety(): void {
    const short = Object.keys(session.progress.completionMode).length > 0;
    if (!safety || short === safetyShort) return;
    safetyShort = short;
    const sign = make('span', 'cg-ico');
    sign.dataset.icon = 'warning';
    const notes = activity.safetyKeys!.map((key) => make('p', 'cg-activity-note', t(key)));
    safety.replaceChildren(
      sign,
      short ? more('real', t('led.panel.real-short'), ...notes) : group('', ...notes),
    );
  }
  if (safety) root.insertBefore(safety, controls);
  host.append(root);

  const state = () => session.state as ElectronicsState;
  const step = () => currentPosition(activity, session)?.step ?? null;
  const sound = (cue: SoundCue) => game.events.emit('sound', { cue });

  function followStep(): void {
    const current = step();
    picking = { ...picking, tool: (current && toolFor(current)) ?? picking.tool, first: null };
  }

  function save(): void {
    game.save.update((draft) => {
      draft.activities[activityId] = structuredClone(session.progress);
    });
  }

  /** Applica il risultato di un gesto o di un aiuto: salvataggio, eventi, suoni. */
  function commit(outcome: Outcome, cue?: SoundCue): void {
    cheer = false;
    const wasLit = simulateState(state()).brightness !== 'off';
    session = outcome.session;
    const lit = simulateState(state()).brightness !== 'off';
    const { completed } = outcome;
    if (completed) {
      const moduleId = completed.module.id;
      const stepId = completed.step.id;
      const mode = session.progress.completionMode[`${moduleId}/${stepId}`]!;
      save();
      followStep();
      game.events.emit('step:completed', { activityId, moduleId, stepId, mode });
      if (outcome.moduleCompleted) game.events.emit('module:completed', { activityId, moduleId });
      if (outcome.activityCompleted) game.events.emit('activity:completed', { activityId });
      feedback = [...feedback, t(completed.step.successKey)];
      cheer = true;
    }
    if (lit && !wasLit) sound('led-on');
    else if (completed) sound('success');
    else if (cue) sound(cue);
  }

  function doAction(action: SimAction): void {
    if (demo) return;
    const outcome = perform(activity, simulation, session, action);
    const part = action.type === 'select-part' ? String(action.part) : null;
    feedback = outcome.feedbackKey ? [t(outcome.feedbackKey)] : [];
    const found = objectParts.find((p) => p.id === part);
    if (found && !outcome.completed) feedback.push(`${t(found.nameKey)}: ${t(found.functionKey)}`);
    const failed = !outcome.accepted || (step() !== null && !outcome.completed && feedback.length > 0);
    // Gioco libero: si dice come sta il circuito.
    if (!step() && !part && outcome.accepted)
      feedback = [
        t(`electronics.circuit.${simulateState(outcome.session.state as ElectronicsState).status}`),
      ];
    commit(outcome, failed ? 'try-again' : part ? 'part-pick' : 'part-place');
    render();
  }

  function pick(terminal: string): void {
    const current = step();
    if (demo || (current && toolFor(current) === null)) return;
    const result = pickTerminal(picking, terminal);
    picking = result.picking;
    if (result.action) doAction(result.action);
    else render();
  }

  function chooseTool(tool: Tool, ohms?: number): void {
    const current = step();
    const wanted = current && toolFor(current);
    if (demo) return;
    if (wanted && tool !== wanted) {
      feedback = [t('electronics.hint.not-yet')];
      cheer = false;
    } else picking = { tool, ohms: ohms ?? picking.ohms, first: null };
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
    stopDemo();
    feedback =
      mode === 'assisted' ? current.demo.flatMap((b) => (b.kind === 'say' ? [t(b.textKey)] : [])) : [];
    commit(solve(activity, simulation, session, current.id, mode), 'part-place');
    render();
  }

  function key(label: string, id: string, onClick: () => void, className = 'cg-btn'): HTMLButtonElement {
    const node = make('button', className, label);
    node.type = 'button';
    node.dataset.key = id;
    node.addEventListener('click', onClick);
    return node;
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
    node.setAttribute('aria-label', t(`led.panel.${who}`));
    return node;
  }

  function modules(): HTMLElement {
    const list = make('ol', 'cg-activity-modules');
    list.setAttribute('aria-label', t('led.panel.modules'));
    activity.modules.forEach((module) => {
      const done = session.progress.completedModules.includes(module.id);
      const node = key(
        '',
        `module-${module.id}`,
        () => {
          stopDemo();
          feedback = [];
          session = openModule(activity, simulation, session, module.id);
          save();
          followStep();
          render();
        },
        'cg-activity-module',
      );
      node.append(make('span', 'cg-activity-lamp'), make('span', '', t(`led.lamp.${module.id}` as TextKey)));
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

  /** Il compito, detto da BYTE. */
  function task(live: ElectronicsState | null): HTMLElement {
    const position = currentPosition(activity, session);
    const words = make('div', 'cg-activity-words cg-display');
    if (position) {
      const n = position.module.steps.indexOf(position.step) + 1;
      words.append(
        make(
          'p',
          'cg-activity-count',
          game.text('led.panel.step', { n, total: position.module.steps.length }),
        ),
      );
    }
    words.append(
      make('p', 'cg-activity-task', t(position ? position.step.instructionKey : 'led.panel.done')),
    );
    if (live) words.append(readout(live));
    return group('cg-activity-card', words);
  }

  function readout(live: ElectronicsState): HTMLElement {
    const result = simulateState(live);
    const loop = result.status === 'ok' ? 'closed' : result.status === 'open' ? 'open' : 'check';
    const current = result.milliamps.toLocaleString('it-IT', { maximumFractionDigits: 1 });
    return group(
      'cg-activity-readout',
      make('span', '', t(`led.readout.${loop}`)),
      make('span', '', t(`led.readout.${result.brightness}`)),
      make('span', '', game.text('led.readout.current', { ma: current })),
    );
  }

  function modeCard(mode: 'self' | 'demo' | 'assisted', icon: string, onClick?: () => void): HTMLElement {
    const title = t(`led.mode.${mode}`);
    const symbol = make('span', 'cg-ico');
    symbol.dataset.icon = icon;
    const hint = make('small', '', t(`led.mode.${mode}.hint`));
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
      ? key(t('led.panel.understood'), 'demo-main', () => helpWith('demo'), 'cg-btn cg-btn-primary')
      : key(
          t(demo!.paused ? 'led.panel.resume' : 'led.panel.pause'),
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
        tool('repeat', t('led.panel.repeat'), 'demo-repeat', startDemo),
        toggleTool('slow', t('led.panel.slow'), 'demo-slow', demo!.slow, () => {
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

  function selfControls(): HTMLElement | null {
    const current = step();
    const offers = (type: string) => !current || current.actionTypes.includes(type);
    if (current && offers('select-part')) {
      const known = (id: string) => state().selectedPart === id;
      const list = group(
        'cg-activity-grid',
        ...objectParts.map((part) =>
          key(t(known(part.id) ? part.nameKey : `led.look.${part.id}`), `part-${part.id}`, () =>
            doAction({ type: 'select-part', part: part.id }),
          ),
        ),
      );
      list.setAttribute('role', 'group');
      list.setAttribute('aria-label', t('led.panel.board'));
      return group(
        'cg-activity-self',
        make('p', 'cg-activity-touch', t('led.panel.touch-board')),
        more('parts', t('led.panel.list-parts'), list),
      );
    }
    if (current && offers('place-breadboard')) {
      return group(
        'cg-activity-self',
        key(
          t('led.panel.put-breadboard'),
          'breadboard',
          () => doAction({ type: 'place-breadboard' }),
          'cg-btn cg-btn-primary',
        ),
      );
    }
    const parts: HTMLElement[] = [];
    const chosen = current ? toolFor(current) : picking.tool;
    if (!current) {
      parts.push(
        group(
          'cg-activity-row',
          ...(['led', 'resistor', 'red', 'black'] as const).map((id) =>
            toggle(t(`led.tool.${id}`), `tool-${id}`, picking.tool === id, () => chooseTool(id)),
          ),
        ),
      );
    }
    if (chosen === 'resistor') {
      parts.push(
        group(
          'cg-activity-row',
          ...RESISTOR_CHOICES.map((ohms) =>
            toggle(t(`led.ohms.${ohms}`), `ohms-${ohms}`, picking.ohms === ohms, () =>
              chooseTool('resistor', ohms),
            ),
          ),
        ),
      );
    }
    if (chosen)
      parts.push(
        make('p', 'cg-activity-touch', t(picking.first ? 'led.panel.first-picked' : 'led.panel.pick-two')),
        more('holes', t('led.panel.list-holes'), chooser()),
      );
    if (offers('set-power')) {
      const on = state().powered;
      parts.push(
        key(
          t(on ? 'led.panel.switch-off' : 'led.panel.switch-on'),
          'power',
          switchPower,
          current ? 'cg-btn cg-btn-primary' : 'cg-btn',
        ),
      );
    }
    return group('cg-activity-self', ...parts);
  }

  /** La scelta del foro da tastiera. */
  function chooser(): HTMLElement {
    const select = make('select', 'cg-select');
    select.dataset.key = 'hole';
    select.setAttribute('aria-label', t('led.panel.hole'));
    const holes = [...BREADBOARD_COLUMNS].flatMap((column) =>
      Array.from({ length: BREADBOARD_ROWS }, (_, row) => `${column}${row + 1}`),
    );
    for (const value of [...PINS, ...holes]) {
      const option = make(
        'option',
        '',
        value.startsWith('pin-') ? t(`led.panel.${value}`) : `${t('led.panel.hole')} ${value.toUpperCase()}`,
      );
      option.value = value;
      select.append(option);
    }
    select.value = hole;
    select.addEventListener('change', () => (hole = select.value));
    return group(
      'cg-activity-row',
      select,
      key(t('led.panel.put'), 'put', () => pick(hole)),
    );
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
    line.prepend(make('strong', '', `${t(`led.panel.${who}`)} `));
    if (cheer) {
      words.classList.add('cg-win');
      const tick = make('span', 'cg-ico');
      tick.dataset.icon = 'check';
      line.prepend(tick);
    }
    words.append(line);
    if (rest.length > 0)
      words.append(more('advice', t('led.panel.more'), ...rest.map((text) => make('p', '', text))));
    return [mascot(cheer ? 'pixel' : 'byte'), words];
  }

  function switchPower(): void {
    doAction({ type: 'set-power', on: !state().powered });
  }

  function render(): void {
    const focused = root.contains(document.activeElement)
      ? (document.activeElement as HTMLElement).dataset.key
      : undefined;
    const current = step();
    const view =
      demo && current ? demoView(simulation, session.progress.checkpoint, current.demo, demo.beat) : null;

    renderSafety();
    const moduleIndex = activity.modules.findIndex((m) => m.id === session.progress.current?.moduleId);
    const shown = (view?.state ?? session.state) as ElectronicsState;
    plate.replaceChildren(
      make('h3', '', t(activity.modules[moduleIndex]?.titleKey ?? activity.titleKey)),
      make('span', '', moduleIndex < 0 ? '' : `${moduleIndex + 1} / ${activity.modules.length}`),
    );
    // Sul banco il display dà anche i dati del circuito, in diretta.
    const content: (HTMLElement | null)[] = [modules(), task(moduleIndex > 0 ? shown : null)];
    if (!current) content.push(selfControls());
    else if (view) content.push(demoControls(view.textKey));
    else {
      content.push(
        group(
          'cg-activity-modes',
          modeCard('self', 'hand'),
          modeCard('demo', 'eye', startDemo),
          modeCard('assisted', 'spark', () => helpWith('assisted')),
        ),
        selfControls(),
      );
    }
    controls.replaceChildren(...content.filter((node) => node !== null));
    status.replaceChildren(...advice());

    // Il fuoco resta dov'era; se quel comando non c'è più, va al primo del passo.
    if (focused !== undefined) {
      const same = root.querySelector<HTMLElement>(`[data-key="${focused}"]:not(:disabled)`);
      (
        same ?? controls.querySelector<HTMLElement>('button:not(:disabled):not([data-key^="module-"])')
      )?.focus();
    }

    const moduleId = session.progress.current?.moduleId;
    onScene({
      state: (view?.state ?? session.state) as ElectronicsState,
      highlights: view ? view.highlights : picking.first ? [picking.first] : [],
      view: moduleId === activity.modules[0]?.id ? 'board' : 'bench',
      tool: picking.tool,
      ohms: picking.ohms,
      first: picking.first,
    });
  }

  followStep();
  save();
  render();

  return {
    selectPart: (part: Id) => doAction({ type: 'select-part', part }),
    pickTerminal: pick,
    switchPower,
    chooseTool,
    dispose(): void {
      stopDemo();
      root.remove();
    },
  };
}

function make<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function group(className: string, ...children: Node[]): HTMLDivElement {
  const node = make('div', className);
  node.append(...children);
  return node;
}
