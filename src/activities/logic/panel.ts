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
  let hole = 'pin-uscita';
  let timer: ReturnType<typeof setTimeout> | undefined;

  const root = make('div', 'cg-activity');
  const controls = make('div', 'cg-activity-controls');
  // Sempre lo stesso nodo, così i lettori di schermo annunciano ciò che cambia.
  const status = make('div', 'cg-activity-status');
  status.setAttribute('role', 'status');
  root.append(controls, status);
  if (activity.safetyKeys) {
    root.append(...activity.safetyKeys.map((key) => make('p', 'cg-activity-note', t(key))));
  }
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
    if (wanted && tool !== wanted) feedback = [t('electronics.hint.not-yet')];
    else picking = { tool, ohms: ohms ?? picking.ohms, first: null };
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

  function key(label: string, id: string, onClick: () => void, className = 'cg-button'): HTMLButtonElement {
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

  function modules(): HTMLElement {
    const list = make('ol', 'cg-activity-modules');
    activity.modules.forEach((module, i) => {
      const done = session.progress.completedModules.includes(module.id);
      const node = key(`${done ? '✓' : i + 1} ${t(module.titleKey)}`, `module-${module.id}`, () => {
        stopDemo();
        feedback = [];
        session = openModule(activity, simulation, session, module.id);
        save();
        followStep();
        render();
      });
      node.disabled = !moduleEntry(activity, session.progress, module.id);
      if (session.progress.current?.moduleId === module.id) node.setAttribute('aria-current', 'step');
      const item = make('li');
      item.append(node);
      list.append(item);
    });
    return list;
  }

  function demoControls(textKey: TextKey | null): HTMLElement {
    const current = step()!;
    const atEnd = demo!.beat >= current.demo.length - 1;
    return group(
      'cg-activity-demo',
      make('p', 'cg-activity-explain', textKey ? t(textKey) : ''),
      group(
        'cg-activity-row',
        atEnd
          ? key(t('led.panel.understood'), 'demo-main', () => helpWith('demo'), 'cg-button cg-primary')
          : key(t(demo!.paused ? 'led.panel.resume' : 'led.panel.pause'), 'demo-main', () => {
              demo!.paused = !demo!.paused;
              render();
              schedule();
            }),
        key(t('led.panel.repeat'), 'demo-repeat', startDemo),
        key(t(demo!.slow ? 'led.panel.fast' : 'led.panel.slow'), 'demo-slow', () => {
          demo!.slow = !demo!.slow;
          render();
          schedule();
        }),
        key(t('common.close'), 'demo-close', () => {
          stopDemo();
          render();
        }),
      ),
    );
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
      return list;
    }
    if (current && offers('place-breadboard')) {
      return group(
        'cg-activity-row',
        key(t('led.panel.put-breadboard'), 'breadboard', () => doAction({ type: 'place-breadboard' })),
      );
    }
    const parts: HTMLElement[] = [];
    const tool = current ? toolFor(current) : picking.tool;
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
    if (tool === 'resistor') {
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
    if (tool)
      parts.push(
        make('p', 'cg-activity-note', t(picking.first ? 'led.panel.first-picked' : 'led.panel.pick-two')),
        chooser(),
      );
    if (offers('set-power')) {
      const on = state().powered;
      parts.push(
        group(
          'cg-activity-row',
          key(t(on ? 'led.panel.switch-off' : 'led.panel.switch-on'), 'power', switchPower),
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

    const content: (HTMLElement | null)[] = [modules()];
    if (!current) {
      content.push(make('p', 'cg-activity-task', t('led.panel.done')), selfControls());
    } else {
      content.push(make('p', 'cg-activity-task', t(current.instructionKey)));
      if (view) content.push(demoControls(view.textKey));
      else {
        content.push(
          group(
            'cg-activity-modes',
            make('span', 'cg-activity-self-label', t('led.mode.self')),
            key(t('led.mode.demo'), 'mode-demo', startDemo),
            key(t('led.mode.assisted'), 'mode-assisted', () => helpWith('assisted')),
          ),
          selfControls(),
        );
      }
    }
    controls.replaceChildren(...content.filter((node) => node !== null));
    status.replaceChildren(...feedback.map((text) => make('p', '', text)));

    // Il fuoco resta dov'era; se quel comando non c'è più, va al primo del passo.
    if (focused !== undefined) {
      const same = controls.querySelector<HTMLElement>(`[data-key="${focused}"]:not(:disabled)`);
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
