// Braccio robotico: la scena 3D, i comandi dei giunti e il programma. Le regole stanno nella simulazione.

import '../studio/board.css';
import './arm.css';
import * as THREE from 'three';
import type { ExperienceInstance, GameContext, Id, SimAction, TextKey } from '../../contracts';
import { createWorkspace } from '../../explorer/workspace';
import { touchKey } from '../../explorer/touch';
import { compactScreen } from '../bench';
import {
  COMMANDS,
  LIMITS,
  POSES,
  START,
  STEP,
  collision,
  execute,
  type ArmState,
  type Hit,
  type Joint,
  type Pose,
} from '../../simulation/robot-arm';
import { button, group, make } from '../logic/dom';
import { createGuide, type Guide } from '../logic/guide';
import { createArmScene, SCALE } from './scene';
import { createStage } from '../../explorer/stage';

export function actionTargets(action: SimAction): string[] {
  switch (action.type) {
    case 'joint':
      return [`${action.joint}-${Number(action.by) > 0 ? 'up' : 'down'}`];
    case 'clear':
      return ['tool'];
    case 'speed':
      return [`speed-${action.value}`];
    case 'add':
      return [`command-${action.command}`];
    default:
      return [action.type];
  }
}

const NS = 'http://www.w3.org/2000/svg';

/** Un piccolo disegno per comando: la freccia del movimento, o le due dita della pinza. */
const DRAWINGS: Record<Joint | 'grip', string> = {
  shoulder: 'M16 4v24M9 11l7-7 7 7M9 21l7 7 7-7',
  elbow: 'M4 16h24M11 9l-7 7 7 7M21 9l7 7-7 7',
  grip: 'M16 3v8M7 29V17l9-6 9 6v12M7 29h4M25 29h-4',
};

function drawing(name: Joint | 'grip'): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 32 32');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'robot-drawing');
  const line = document.createElementNS(NS, 'path');
  line.setAttribute('d', DRAWINGS[name]);
  svg.append(line);
  return svg;
}

/** Ciò che il disegno mostra in un istante. */
type Frame = Pose & Pick<ArmState, 'closed' | 'piece'>;

/** Gradi al secondo del braccio disegnato. */
const SPEED = 120;
/** Sosta quando si muove solo la pinza, in secondi. */
const PAUSE = 0.35;
const FREE: readonly string[] = ['add'];
/** Segno tratteggiato: dove deve arrivare la pinza in ogni passo. */
const MARKS: Record<string, keyof typeof POSES> = { over: 'sopra', holding: 'pezzo', placed: 'supporto' };

export function createArm(body: HTMLElement, game: GameContext, activityId: Id): ExperienceInstance {
  const t = (key: TextKey) => game.text(touchKey(game, key));
  const space = createWorkspace(body, t('robot.scene'));
  const act = (action: SimAction) => guide.act(action);
  /** Finita l'attività resta il programma; i giunti si riprovano riaprendo un modulo. */
  const offered = (step: { actionTypes: readonly string[] } | null) => step?.actionTypes ?? FREE;
  const can = (type: string) => offered(guide.step()).includes(type);

  const root = make('div', 'robot');
  const view = make('div', 'robot-view');
  const controls = make('div', 'studio-tray robot-controls');
  root.append(view, controls);
  space.surface.append(root);

  const stage = createStage({
    element: view,
    canvas: game.canvas,
    environment: (name) => game.environment(name),
    quality: game.quality,
    reducedMotion: game.reducedMotion,
  });
  const scene = createArmScene(game.quality.level === 'low' ? 'low' : 'high');
  stage.scene.add(scene.group);
  const { tool } = scene;

  // Un clic sul cacciavite lo toglie; trascinare gira la vista.
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pressed: { x: number; y: number } | null = null;
  view.addEventListener('pointerdown', (event) => (pressed = { x: event.clientX, y: event.clientY }));
  view.addEventListener('pointerup', (event) => {
    const moved = pressed ? Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) : Infinity;
    pressed = null;
    if (!tool.visible || moved >= 6) return;
    const box = game.canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      -((event.clientY - box.top) / box.height) * 2 + 1,
    );
    raycaster.setFromCamera(pointer, stage.camera);
    if (raycaster.intersectObject(tool, true).length > 0) act({ type: 'clear' });
  });

  // Il disegno raggiunge lo stato un fotogramma alla volta.
  let shown: Frame = { ...START, closed: false, piece: 'tray' };
  let queue: Frame[] = [];
  let waited = 0;
  let drawn = '';
  let ran = false;
  let flash: Hit | null = null;

  function paint(): void {
    scene.place(shown, shown.closed, shown.piece);
  }

  /** L'urto si vede quando il braccio è arrivato lì. */
  function paintHit(hit: Hit | null): void {
    const seen = queue.length === 0 ? hit : null;
    scene.showHit(seen, shown.closed);
    if (seen) view.dataset.hit = seen.part;
    else delete view.dataset.hit;
  }

  let hit: Hit | null = null;

  function animate(delta: number): void {
    const goal = queue[0];
    if (!goal) return;
    const step = SPEED * delta;
    const toward = (from: number, to: number) =>
      from + Math.sign(to - from) * Math.min(step, Math.abs(to - from));
    if (goal.shoulder === shown.shoulder && goal.elbow === shown.elbow) {
      waited += delta;
      if (goal.closed !== shown.closed || goal.piece !== shown.piece)
        shown = { ...shown, closed: goal.closed, piece: goal.piece };
      else if (waited < PAUSE) return;
      if (waited < PAUSE) return paint();
      queue.shift();
      waited = 0;
    } else
      shown = {
        ...shown,
        shoulder: toward(shown.shoulder, goal.shoulder),
        elbow: toward(shown.elbow, goal.elbow),
      };
    paint();
    if (queue.length === 0) paintHit(hit);
  }

  /** Mentre si scrive il programma si vede da dove partirà. */
  function seenState(state: ArmState, programming: boolean): Frame {
    return programming && !state.ran
      ? { ...START, closed: false, piece: 'tray' }
      : { shoulder: state.shoulder, elbow: state.elbow, closed: state.closed, piece: state.piece };
  }

  /** Porta il disegno allo stato: con un programma appena eseguito, riga per riga. */
  function move(state: ArmState, programming: boolean): void {
    const run = state.ran ? execute(state.program) : null;
    hit = flash ?? (run && state.failedAt >= 0 ? (run.hit ?? null) : null);
    const target = seenState(state, programming);
    const key = JSON.stringify([target, state.ran, state.program]);
    if (key !== drawn) {
      drawn = key;
      waited = 0;
      if (run && !ran && !game.reducedMotion) {
        shown = run.path[0]!;
        // Dopo un urto il braccio si ferma un momento contro l'ostacolo, poi torna indietro.
        queue = [...run.path.slice(1), target];
      } else if (game.reducedMotion) {
        shown = target;
        queue = [];
      } else queue = [target];
    }
    ran = state.ran;
    paint();
    paintHit(hit);
  }

  function command(
    label: string,
    id: string,
    action: SimAction,
    highlights: readonly string[],
    className = 'cg-btn',
  ): HTMLButtonElement {
    const node = button(label, id, () => act(action), className);
    node.classList.toggle('robot-hint', highlights.includes(id));
    return node;
  }

  /** Un comando del braccio: il suo disegno, il suo nome e i tasti. */
  function control(name: Joint | 'grip', ...keys: HTMLButtonElement[]): HTMLElement {
    const node = group(
      'robot-control',
      group('robot-name', drawing(name), make('span', '', t(`robot.control.${name}`))),
      group('robot-pair', ...keys),
    );
    node.setAttribute('role', 'group');
    node.setAttribute('aria-label', t(`robot.control.${name}`));
    return node;
  }

  function jointKeys(state: ArmState, joint: Joint, highlights: readonly string[]): HTMLElement {
    const keys = (['up', 'down'] as const).map((way) => {
      const by = way === 'up' ? STEP : -STEP;
      const node = command(
        t(`robot.joint.${joint}.${way}`),
        `${joint}-${way}`,
        { type: 'joint', joint, by },
        highlights,
      );
      const next = state[joint] + by;
      node.disabled = next < LIMITS[joint][0] || next > LIMITS[joint][1];
      return node;
    });
    return control(joint, ...keys);
  }

  function program(state: ArmState, highlights: readonly string[]): HTMLElement {
    const list = make('ol', 'robot-program cg-display');
    list.setAttribute('aria-label', t('robot.program'));
    state.program.forEach((name, i) => {
      const line = make('li', '', t(`robot.command.${name}`));
      if (state.ran && state.failedAt === i) {
        line.className = 'robot-stopped';
        line.append(make('strong', '', ` · ${t('robot.program.stopped')}`));
      }
      list.append(line);
    });
    if (state.program.length === 0) list.append(make('li', 'robot-empty', t('robot.program.empty')));

    const choices = group(
      'robot-commands',
      ...COMMANDS.map((name) =>
        command(t(`robot.command.${name}`), `command-${name}`, { type: 'add', command: name }, highlights),
      ),
    );
    choices.setAttribute('role', 'group');
    choices.setAttribute('aria-label', t('robot.program.commands'));
    const remove = command(t('robot.program.remove'), 'remove', { type: 'remove' }, highlights);
    remove.disabled = state.program.length === 0;
    const run = command(t('robot.program.run'), 'run', { type: 'run' }, highlights, 'cg-btn cg-btn-primary');
    return group('robot-editor', list, group('robot-side', choices, group('robot-pair', remove, run)));
  }

  function draw(state: ArmState, types: readonly string[], highlights: readonly string[]): void {
    const active = document.activeElement as HTMLElement | null;
    const focused = active && root.contains(active) ? active.dataset.key : undefined;

    const parts: HTMLElement[] = [];
    if (types.includes('clear')) {
      const clear = command(t('robot.tool'), 'tool', { type: 'clear' }, highlights);
      clear.hidden = state.cleared;
      parts.push(clear);
    }
    if (types.includes('speed')) {
      const speed = group(
        'robot-pair',
        ...(['slow', 'fast'] as const).map((value) => {
          const node = command(
            t(`robot.speed.${value}`),
            `speed-${value}`,
            { type: 'speed', value },
            highlights,
          );
          node.setAttribute('aria-pressed', String(value === 'slow' && state.slow));
          return node;
        }),
      );
      speed.setAttribute('role', 'group');
      speed.setAttribute('aria-label', t('robot.speed'));
      parts.push(speed);
    }
    if (types.includes('joint')) {
      parts.push(jointKeys(state, 'shoulder', highlights), jointKeys(state, 'elbow', highlights));
      if (types.includes('grip'))
        parts.push(
          control(
            'grip',
            command(
              t(state.closed ? 'robot.grip.open' : 'robot.grip.close'),
              'grip',
              { type: 'grip', closed: !state.closed },
              highlights,
            ),
          ),
        );
    }
    if (types.includes('add')) parts.push(program(state, highlights));
    controls.replaceChildren(...parts);
    controls.classList.toggle('robot-programming', types.includes('add'));
    tool.visible = !state.cleared;
    scene.hintTool(highlights.includes('tool') && !state.cleared);
    help.hidden = !types.includes('joint');
    const seen = seenState(state, types.includes('add') && guide.step() !== null);
    view.setAttribute(
      'aria-label',
      `${t('robot.scene')}: ${game.text('robot.readout.pose', { shoulder: seen.shoulder, elbow: -seen.elbow })}, ${t(`robot.readout.${seen.piece}`)}`,
    );

    // Il fuoco resta dov'era; se il comando non si può più usare, passa al disegno.
    if (focused !== undefined && !root.contains(document.activeElement))
      (root.querySelector<HTMLElement>(`[data-key="${focused}"]:not(:disabled)`) ?? space.surface).focus();
  }

  // Frecce e spazio muovono il braccio quando i giunti sono in gioco.
  const listeners = new AbortController();
  const KEYS: Record<string, [Joint, number]> = {
    ArrowUp: ['shoulder', STEP],
    ArrowDown: ['shoulder', -STEP],
    ArrowRight: ['elbow', STEP],
    ArrowLeft: ['elbow', -STEP],
  };
  space.surface.addEventListener(
    'keydown',
    (event) => {
      if (!can('joint')) return;
      const joint = KEYS[event.key];
      if (joint) act({ type: 'joint', joint: joint[0], by: joint[1] });
      else if (event.key === ' ' && !(event.target instanceof HTMLButtonElement) && can('grip'))
        act({ type: 'grip', closed: !(guide.state as ArmState).closed });
      else return;
      event.preventDefault();
    },
    { signal: listeners.signal },
  );

  const host = make('div');
  const help = make('p', 'bench-keys', t('robot.keys'));
  space.side.append(host, help);
  const guide: Guide = createGuide(
    host,
    { game, activityId },
    {
      prefix: 'robot',
      safetyShortKey: 'robot.safety.short',
      targets: actionTargets,
      readout(value, moduleIndex) {
        if (moduleIndex < 1) return null;
        const type = guide.step()?.actionTypes[0];
        const state = seenState(value as ArmState, type === 'add');
        const pose = game.text('robot.readout.pose', { shoulder: state.shoulder, elbow: -state.elbow });
        // Dove sta il pezzo si vede sempre; spalla, gomito e gradi solo per chi li cerca.
        return group(
          'cg-activity-readout',
          make('span', '', t(`robot.readout.${state.piece}`)),
          guide.more('pose', t('activity.more'), make('p', '', pose)),
        );
      },
      selfControls(step) {
        const type = step?.actionTypes[0];
        if (!type) return null;
        return group('cg-activity-self', make('p', 'cg-activity-touch', t(`robot.act.${type}.how`)));
      },
      celebrate: () => stage.zoom(0.8),
      react(action, outcome) {
        const state = outcome.session.state as ArmState;
        flash = null;
        if (!outcome.accepted && action.type === 'joint') {
          const joint = String(action.joint) as Joint;
          const value = state[joint] + Number(action.by);
          if (value >= LIMITS[joint][0] && value <= LIMITS[joint][1])
            flash = collision(state, { shoulder: state.shoulder, elbow: state.elbow, [joint]: value });
        }
        const failed = !outcome.accepted || (action.type === 'run' && state.failedAt >= 0);
        const key = outcome.completed ? undefined : outcome.feedbackKey;
        return {
          feedback: key ? [t(key)] : [],
          failed,
          cue: failed ? 'try-again' : action.type === 'joint' ? 'part-pick' : 'part-place',
        };
      },
      finish() {
        const last = queue.at(-1);
        if (!last) return false;
        shown = last;
        queue = [];
        waited = 0;
        paint();
        paintHit(hit);
        return true;
      },
      onStep() {
        flash = null;
      },
      onView({ state, highlights, step }) {
        const types = offered(step);
        const target = MARKS[step?.goalId ?? ''];
        scene.setTarget(target ? POSES[target] : null);
        move(state as ArmState, types.includes('add') && step !== null);
        draw(state as ArmState, types, highlights);
      },
    },
  );
  guide.start();
  // Si inquadra l'area di lavoro, un poco di lato e dall'alto.
  const reach = compactScreen() ? 3.3 : 4;
  stage.frame(
    new THREE.Vector3(2.7 * SCALE, 2.95 * SCALE, 0),
    reach * SCALE,
    new THREE.Vector3(0.22, 0.3, 1),
  );

  return {
    view: { scene: stage.scene, camera: stage.camera },
    update(delta) {
      stage.update(delta);
      animate(delta);
      if (!game.reducedMotion) scene.breathe(delta);
    },
    dispose() {
      listeners.abort();
      guide.dispose();
      stage.dispose();
      root.remove();
      space.dispose();
    },
  };
}
