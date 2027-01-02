// Il circuito LED dentro il pannello guidato: dati del circuito, comandi, avvisi.
// La scena 3D riceve ciò che deve mostrare con `onScene` e rimanda qui i tocchi; tutto si fa anche da tastiera.

import type { ActivityStep, GameContext, Id, Json, SimAction, TextKey } from '../../contracts';
import { BREADBOARD_COLUMNS, BREADBOARD_ROWS, PINS } from '../../simulation/electronics/circuit';
import { RESISTOR_CHOICES, simulateState, type ElectronicsState } from '../../simulation/electronics';
import { button as key, group, make } from './dom';
import { createGuide, type Guide } from './guide';
import { pickTerminal, toolFor, type Picking, type Tool } from './pick';

export interface ActivityScene {
  state: ElectronicsState;
  highlights: string[];
  /** La dimostrazione sta indicando; altrimenti `highlights` è la cosa da toccare. */
  demo: boolean;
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
  /** Finita l'attività: la scena si avvicina al lavoro fatto. */
  onCelebrate?(): void;
}

export function createActivityPanel(
  host: HTMLElement,
  { game, activityId, onScene, onCelebrate }: ActivityPanelOptions,
) {
  const activity = game.content.activities.get(activityId)!;
  const objectParts = game.content.objects.get(activity.objectId ?? '')?.parts ?? [];
  const t = (key: TextKey) => game.text(key);

  let picking: Picking = { tool: 'led', ohms: 330, first: null };
  let hole = 'pin-uscita';
  const lit = (state: Json) => simulateState(state as ElectronicsState).brightness !== 'off';
  const state = () => guide.state as ElectronicsState;

  const guide: Guide = createGuide(
    host,
    { game, activityId },
    {
      prefix: 'led',
      safetyShortKey: 'led.panel.real-short',
      // Sul banco il display dà anche i dati del circuito, in diretta.
      readout: (shown, moduleIndex) => (moduleIndex > 0 ? readout(shown as ElectronicsState) : null),
      selfControls,
      celebrate: () => onCelebrate?.(),
      react(action, outcome, step) {
        const part = action.type === 'select-part' ? String(action.part) : null;
        const feedback = outcome.feedbackKey ? [t(outcome.feedbackKey)] : [];
        const found = objectParts.find((p) => p.id === part);
        if (found && !outcome.completed) feedback.push(`${t(found.nameKey)}: ${t(found.functionKey)}`);
        const failed = !outcome.accepted || (step !== null && !outcome.completed && feedback.length > 0);
        // Gioco libero: si dice come sta il circuito.
        const free = !step && !part && outcome.accepted;
        const status = free && simulateState(outcome.session.state as ElectronicsState).status;
        return {
          feedback: status ? [t(`electronics.circuit.${status}`)] : feedback,
          failed,
          cue: failed ? 'try-again' : part ? 'part-pick' : 'part-place',
        };
      },
      cue: (before, after) => (lit(after) && !lit(before) ? 'led-on' : undefined),
      onStep(current) {
        picking = { ...picking, tool: (current && toolFor(current)) ?? picking.tool, first: null };
      },
      onView({ state: shown, highlights, moduleId, demo }) {
        onScene({
          state: shown as ElectronicsState,
          highlights: picking.first && !demo ? [...highlights, picking.first] : highlights,
          demo,
          view: moduleId === activity.modules[0]?.id ? 'board' : 'bench',
          tool: picking.tool,
          ohms: picking.ohms,
          first: picking.first,
        });
      },
    },
  );
  const { toggle, more } = guide;
  const doAction = (action: SimAction) => guide.act(action);

  function pick(terminal: string): void {
    const current = guide.step();
    if (guide.busy() || (current && toolFor(current) === null)) return;
    const result = pickTerminal(picking, terminal);
    picking = result.picking;
    if (result.action) doAction(result.action);
    else guide.render();
  }

  function chooseTool(tool: Tool, ohms?: number): void {
    const current = guide.step();
    const wanted = current && toolFor(current);
    if (guide.busy()) return;
    if (wanted && tool !== wanted) return guide.say('activity.not-yet');
    picking = { tool, ohms: ohms ?? picking.ohms, first: null };
    guide.render();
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

  function selfControls(current: ActivityStep | null): HTMLElement | null {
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

  function switchPower(): void {
    doAction({ type: 'set-power', on: !state().powered });
  }

  guide.start();

  return {
    selectPart: (part: Id) => doAction({ type: 'select-part', part }),
    pickTerminal: pick,
    switchPower,
    chooseTool,
    dispose: () => guide.dispose(),
  };
}
