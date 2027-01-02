// Il drone: comandi del banco e del campo di volo, scena e pannello guidato. Le regole stanno nella simulazione.

import {
  demoActions,
  type ExperienceInstance,
  type GameContext,
  type Id,
  type ModelScope,
  type SimAction,
  type TextKey,
} from '../../contracts';
import {
  COMMANDS,
  CORNERS,
  PARTS,
  mounted,
  type Corner,
  type DroneState,
  type Spin,
} from '../../simulation/drone-build';
import { isTouch, touchKey } from '../../explorer/touch';
import { commands, compactScreen, createBench, program, row } from '../bench';
import { button, group, make } from '../logic/dom';
import { createGuide, type Guide } from '../logic/guide';
import { createDroneScene, type Mode } from './scene';
import './drone.css';

export function actionTargets(action: SimAction): string[] {
  switch (action.type) {
    case 'touch':
      return [`part-${action.part}`];
    case 'mount':
      return [`spin-${action.spin}`, `corner-${action.corner}`];
    case 'check':
      return [`check-${action.item}`];
    case 'fly':
      return [`fly-${action.command}`];
    case 'add':
      return [`command-${action.command}`];
    default:
      return [action.type];
  }
}

const KEYS: Record<string, string> = {
  ArrowUp: 'forward',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  s: 'up',
  a: 'down',
};
const CUES: Record<string, 'part-place' | 'part-pick'> = { mount: 'part-place', fly: 'part-pick' };

export async function createDrone(
  body: HTMLElement,
  game: GameContext,
  activityId: Id,
  models: ModelScope,
): Promise<ExperienceInstance> {
  const [drone, person] = await Promise.all([models.load('object-drone'), models.load('npc-tullio')]);
  const t = (key: TextKey) => game.text(touchKey(game, key));
  const bench = createBench(body, game, 'drone.scene');
  bench.view.parentElement!.classList.add('bench-drone');
  /** Sul telefono di traverso la scena è bassa: si guarda più da vicino. */
  const low = compactScreen();
  const scene = createDroneScene(
    game.quality.level === 'low' ? 'low' : 'high',
    drone,
    person,
    game.reducedMotion,
  );
  bench.stage.scene.add(scene.group);

  const act = (action: SimAction) => guide.act(action);
  /** Finita l'attività si continua a volare. */
  const offered = (): readonly string[] => guide.step()?.actionTypes ?? ['add', 'remove', 'run'];
  let spin: Spin = 'cw';
  let framed = '';

  function part(name: string): void {
    act({ type: 'touch', part: name });
  }

  function draw(state: DroneState, highlights: readonly string[]): void {
    const types = offered();
    const moduleId = guide.step() ? currentModule : undefined;
    // La batteria si collega al banco oppure, controllato il campo, sul tappeto di volo.
    const mode: Mode =
      types.some((type) => ['field', 'fly', 'add'].includes(type)) ||
      (types.includes('battery') && state.field)
        ? 'field'
        : 'bench';
    const open = types.includes('touch');
    const key = `${mode}/${open}`;
    const command = commands(act, highlights);
    const parts: HTMLElement[] = [];

    if (types.includes('touch')) {
      const names = PARTS.map((name) => {
        const node = button(t(`drone.name.${name}`), `part-${name}`, () => part(name));
        node.classList.toggle('bench-hint', highlights.includes(`part-${name}`));
        return node;
      });
      parts.push(row(t(state.signal < 5 ? 'drone.signal' : 'drone.power'), ...names));
    }
    if (types.includes('mount')) {
      const spins = (['cw', 'ccw'] as const).map((way) => {
        const node = button(t(`drone.spin.${way}`), `spin-${way}`, () => {
          spin = way;
          draw(state, highlights);
        });
        node.setAttribute('aria-pressed', String(spin === way));
        node.classList.toggle('bench-hint', highlights.includes(`spin-${way}`));
        return node;
      });
      const corners = CORNERS.map((corner) => {
        const node = button(t(`drone.corner.${corner}`), `corner-${corner}`, () =>
          act({ type: 'mount', corner, spin }),
        );
        node.classList.toggle('bench-hint', highlights.includes(`corner-${corner}`));
        return node;
      });
      parts.push(row(t('drone.spin'), ...spins), row(t('drone.corner'), ...corners));
    }
    if (types.includes('unmount')) {
      const off = command(t('drone.unmount'), 'unmount', { type: 'unmount' });
      off.disabled = !mounted(state);
      parts.push(off);
    }
    if (types.includes('check'))
      // Un controllo per volta: quello che il passo chiede.
      for (const action of demoActions(guide.step()?.demo ?? [])) {
        const item = action.item as 'frame' | 'cell';
        const node = command(t(`drone.check.${item}.do`), `check-${item}`, { type: 'check', item });
        node.setAttribute('aria-pressed', String(state[item]));
        parts.push(node);
      }
    if (types.includes('radio')) {
      const node = command(t('drone.radio'), 'radio', { type: 'radio' });
      node.setAttribute('aria-pressed', String(state.radio));
      parts.push(node);
    }
    if (types.includes('field')) {
      const node = command(t('drone.field'), 'field', { type: 'field' });
      node.setAttribute('aria-pressed', String(state.field));
      parts.push(node);
    }
    if (types.includes('battery'))
      parts.push(
        command(t(`drone.battery.${state.battery ? 'off' : 'on'}`), 'battery', {
          type: 'battery',
          on: !state.battery,
        }),
      );
    if (types.includes('motors')) parts.push(command(t('drone.motors'), 'motors', { type: 'motors' }, true));
    if (types.includes('fly'))
      parts.push(
        row(
          t('drone.readout.keys'),
          ...(['up', 'left', 'forward', 'right', 'down'] as const).map((way) =>
            command(t(`drone.fly.${way}`), `fly-${way}`, { type: 'fly', command: way }),
          ),
        ),
      );
    if (types.includes('add')) {
      const remove = command(t('drone.program.remove'), 'remove', { type: 'remove' });
      remove.disabled = state.program.length === 0;
      parts.push(
        program({
          title: t('drone.program'),
          empty: t('drone.program.empty'),
          lines: state.program.map((name) => t(`drone.fly.${name}`)),
          stopped: state.ran ? state.failedAt : -1,
          stoppedText: t('drone.program.stopped'),
          choices: COMMANDS.map((name) =>
            command(t(`drone.fly.${name}`), `command-${name}`, { type: 'add', command: name }),
          ),
          choicesLabel: t('drone.program.commands'),
          actions: [remove, command(t('drone.program.run'), 'run', { type: 'run' }, true)],
        }),
      );
    }
    bench.show(...parts);
    // Col dito i tasti non ci sono.
    help.hidden = isTouch() || !types.includes('fly');
    bench.view.dataset.mode = mode;
    bench.view.setAttribute(
      'aria-label',
      `${t(mode === 'field' ? 'drone.scene.field' : 'drone.scene')}: ${readout(state, mode)}`,
    );
    scene.set({
      state,
      mode,
      open,
      arrows: moduleId === 'eliche' || moduleId === 'controlli',
      programming: types.includes('add') && guide.step() !== null,
      blind: game.content.activities.get(activityId)?.kind === 'favour',
      highlights,
    });
    if (key !== framed) {
      framed = key;
      const { center, radius, direction } = scene.focus(mode, open);
      // Più lontano con i pezzi separati e sul campo, che toccano i bordi.
      const near = mode === 'field' ? 0.85 : open ? 0.9 : 0.75;
      bench.stage.frame(center, low ? radius * near : radius, direction);
    }
  }

  function readout(state: DroneState, mode: Mode): string {
    const power = t(state.battery ? 'drone.readout.on' : 'drone.readout.off');
    if (mode === 'bench') {
      const n = CORNERS.filter((c: Corner) => state.props[c] !== '').length;
      return `${game.text('drone.readout.props', { n })} · ${power}`;
    }
    const way = t(`drone.way.${state.heading}`);
    return game.text(state.alt ? 'drone.readout.flying' : 'drone.readout.landed', { way });
  }

  let currentModule: Id | undefined;
  bench.onPick((ray) => {
    const found = scene.pick(ray);
    if (offered().includes('touch') && found.part) part(found.part);
    else if (offered().includes('mount') && found.corner) act({ type: 'mount', corner: found.corner, spin });
  });
  bench.onKey((event) => {
    const command = KEYS[event.key.length === 1 ? event.key.toLowerCase() : event.key];
    if (!command || !offered().includes('fly') || event.ctrlKey || event.metaKey || event.altKey)
      return false;
    act({ type: 'fly', command });
    return true;
  });

  const host = make('div');
  const help = make('p', 'bench-keys', t('drone.keys'));
  bench.side.append(host, help);
  const guide: Guide = createGuide(
    host,
    { game, activityId },
    {
      prefix: 'drone',
      safetyShortKey: 'drone.safety.short',
      targets: actionTargets,
      readout(value, moduleIndex) {
        const state = value as DroneState;
        if (moduleIndex < 1) return null;
        return group(
          'cg-activity-readout',
          make('span', '', readout(state, moduleIndex < 3 ? 'bench' : 'field')),
        );
      },
      selfControls(step) {
        const type = step?.actionTypes[0];
        if (!type) return null;
        return group('cg-activity-self', make('p', 'cg-activity-touch', t(`drone.act.${type}.how`)));
      },
      celebrate: () => bench.stage.zoom(0.8),
      finish: () => scene.finish(),
      react(action, outcome) {
        const failed =
          !outcome.accepted || (action.type === 'run' && (outcome.session.state as DroneState).failedAt >= 0);
        const key = outcome.completed ? undefined : outcome.feedbackKey;
        return {
          feedback: key ? [t(key)] : [],
          failed,
          cue: failed ? 'try-again' : (CUES[action.type] ?? 'part-pick'),
        };
      },
      onView({ state, highlights, moduleId }) {
        currentModule = moduleId;
        draw(state as DroneState, highlights);
      },
    },
  );
  guide.start();

  return {
    view: { scene: bench.stage.scene, camera: bench.stage.camera },
    update(delta) {
      bench.stage.update(delta);
      scene.animate(delta);
    },
    dispose() {
      guide.dispose();
      bench.dispose();
    },
  };
}
