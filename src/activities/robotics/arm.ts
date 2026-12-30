// Braccio robotico: il disegno di lato, i comandi dei giunti e il programma. Le regole stanno nella simulazione.

import '../studio/board.css';
import './arm.css';
import type { ExperienceInstance, GameContext, Id, SimAction, TextKey } from '../../contracts';
import { createWorkspace } from '../../explorer/workspace';
import {
  COMMANDS,
  LIMITS,
  POSES,
  STAND,
  START,
  STEP,
  WALL,
  collision,
  execute,
  joints,
  tip,
  type ArmState,
  type Hit,
  type Joint,
  type Pose,
} from '../../simulation/robot-arm';
import { button, group, make } from '../logic/dom';
import { createGuide, type Guide } from '../logic/guide';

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

/** Ciò che il disegno mostra in un istante. */
type Frame = Pose & Pick<ArmState, 'closed' | 'piece'>;

/** Gradi al secondo del braccio disegnato. */
const SPEED = 120;
/** Sosta quando si muove solo la pinza, in secondi. */
const PAUSE = 0.35;
const FREE: readonly string[] = ['add'];
/** Segno tratteggiato: dove deve arrivare la pinza in ogni passo. */
const MARKS: Record<string, keyof typeof POSES> = { over: 'sopra', holding: 'pezzo', placed: 'supporto' };

function svg(
  tag: string,
  attributes: Record<string, string | number> = {},
  ...children: SVGElement[]
): SVGElement {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  node.append(...children);
  return node;
}

/** In disegno l'altezza cresce verso l'alto. */
const rect = (name: string, [x1, y1]: readonly number[], [x2, y2]: readonly number[]) =>
  svg('rect', { class: name, x: x1!, y: -y2!, width: x2! - x1!, height: y2! - y1!, rx: 0.06 });

function drawArm(name: string): { element: SVGElement; place(pose: Pose, closed: boolean): void } {
  const upper = svg('line', { class: 'robot-bone' });
  const fore = svg('line', { class: 'robot-bone robot-fore' });
  const wrist = svg('line', { class: 'robot-wrist' });
  const fingers = svg('path', { class: 'robot-fingers' });
  const knobs = [0.34, 0.26, 0.18].map((r) => svg('circle', { class: 'robot-knob', r }));
  const element = svg('g', { class: name }, upper, fore, wrist, fingers, ...knobs);
  return {
    element,
    place(pose, closed) {
      const points = joints(pose);
      const [a, b, c, d] = points;
      for (const [line, from, to] of [
        [upper, a, b],
        [fore, b, c],
        [wrist, c, [d[0], d[1] + 0.45]],
      ] as const) {
        line.setAttribute('x1', String(from[0]));
        line.setAttribute('y1', String(-from[1]));
        line.setAttribute('x2', String(to[0]));
        line.setAttribute('y2', String(-to[1]!));
      }
      const open = closed ? 0.31 : 0.5;
      const [x, y] = d;
      fingers.setAttribute('d', `M${x - open} ${-y + 0.2}V${-y - 0.45}H${x + open}V${-y + 0.2}`);
      knobs.forEach((knob, i) => {
        knob.setAttribute('cx', String(points[i]![0]));
        knob.setAttribute('cy', String(-points[i]![1]));
      });
    },
  };
}

export function createArm(body: HTMLElement, game: GameContext, activityId: Id): ExperienceInstance {
  const t = (key: TextKey) => game.text(key);
  const space = createWorkspace(body, t('robot.scene'));
  const act = (action: SimAction) => guide.act(action);
  /** Finita l'attività resta il programma; i giunti si riprovano riaprendo un modulo. */
  const offered = (step: { actionTypes: readonly string[] } | null) => step?.actionTypes ?? FREE;
  const can = (type: string) => offered(guide.step()).includes(type);

  const root = make('div', 'robot');
  const picture = svg('svg', { viewBox: '-2.6 -8.4 10.8 9.2', class: 'robot-picture', role: 'img' });
  const grid = svg('g', { class: 'robot-grid' });
  for (let x = -2; x <= 8; x++) grid.append(svg('line', { x1: x, y1: -8.4, x2: x, y2: 0 }));
  for (let y = 1; y <= 8; y++) grid.append(svg('line', { x1: -2.6, y1: -y, x2: 8.2, y2: -y }));

  const stripes = svg(
    'pattern',
    {
      id: 'robot-stripes',
      width: 0.36,
      height: 0.36,
      patternUnits: 'userSpaceOnUse',
      patternTransform: 'rotate(45)',
    },
    svg('rect', { class: 'robot-stripe-light', width: 0.36, height: 0.36 }),
    svg('rect', { class: 'robot-stripe-dark', width: 0.18, height: 0.36 }),
  );
  const wall = rect('robot-wall', WALL.min, WALL.max);
  wall.setAttribute('fill', 'url(#robot-stripes)');
  const [px] = tip(POSES.pezzo);

  const mark = svg('circle', { class: 'robot-mark', r: 0.55 });
  const tool = svg(
    'g',
    { class: 'robot-tool' },
    rect('robot-hit-area', [1.2, 0], [3, 1]),
    rect('robot-grip-handle', [1.4, 0.08], [2.1, 0.45]),
    rect('robot-shaft', [2.1, 0.2], [2.85, 0.33]),
  );
  tool.addEventListener('click', () => act({ type: 'clear' }));
  const piece = rect('robot-piece', [-0.25, -0.25], [0.25, 0.25]);
  const arm = drawArm('robot-arm');
  const ghost = drawArm('robot-ghost');
  const cross = svg('path', { class: 'robot-cross', d: 'M-.3 -.3 .3 .3 M.3 -.3 -.3 .3' });

  picture.append(
    svg('defs', {}, stripes),
    grid,
    rect('robot-table', [-2.6, -0.8], [8.2, 0]),
    rect('robot-base', [-0.9, 0], [0.9, 0.5]),
    rect('robot-column', [-0.3, 0.5], [0.3, 2]),
    rect('robot-tray', [px - 0.7, 0], [px + 0.7, 0.2]),
    rect('robot-stand', STAND.min, STAND.max),
    wall,
    mark,
    tool,
    ghost.element,
    arm.element,
    piece,
    cross,
  );

  const controls = make('div', 'studio-tray robot-controls');
  root.append(picture as unknown as HTMLElement, controls);
  space.surface.append(root);

  // Il disegno raggiunge lo stato un fotogramma alla volta.
  let shown: Frame = { ...START, closed: false, piece: 'tray' };
  let queue: Frame[] = [];
  let waited = 0;
  let drawn = '';
  let ran = false;
  let flash: Hit | null = null;

  function paint(): void {
    arm.place(shown, shown.closed);
    const at =
      shown.piece === 'held' ? tip(shown) : tip(POSES[shown.piece === 'tray' ? 'pezzo' : 'supporto']);
    piece.setAttribute('transform', `translate(${at[0]} ${-at[1]})`);
  }

  /** L'urto si vede quando il braccio è arrivato lì. */
  function paintHit(hit: Hit | null): void {
    const visible = hit !== null && queue.length === 0;
    ghost.element.toggleAttribute('hidden', !visible);
    cross.toggleAttribute('hidden', !visible);
    if (!visible) return;
    ghost.place(hit.pose, shown.closed);
    cross.setAttribute('transform', `translate(${hit.at[0]} ${-hit.at[1]})`);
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

  /** Porta il disegno allo stato: con un programma appena eseguito, riga per riga. */
  function move(state: ArmState, programming: boolean): void {
    const run = state.ran ? execute(state.program) : null;
    hit = flash ?? (run && state.failedAt >= 0 ? (run.hit ?? null) : null);
    // Mentre si scrive il programma si vede da dove partirà.
    const target: Frame =
      programming && !state.ran
        ? { ...START, closed: false, piece: 'tray' }
        : { shoulder: state.shoulder, elbow: state.elbow, closed: state.closed, piece: state.piece };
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
    return group('robot-pair', ...keys);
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
      parts.push(clear, speed);
    }
    if (types.includes('joint')) {
      parts.push(jointKeys(state, 'shoulder', highlights), jointKeys(state, 'elbow', highlights));
      if (types.includes('grip'))
        parts.push(
          command(
            t(state.closed ? 'robot.grip.open' : 'robot.grip.close'),
            'grip',
            { type: 'grip', closed: !state.closed },
            highlights,
          ),
        );
    }
    if (types.includes('add')) parts.push(program(state, highlights));
    controls.replaceChildren(...parts);
    controls.classList.toggle('robot-programming', types.includes('add'));
    tool.toggleAttribute('hidden', state.cleared);
    tool.classList.toggle('robot-hint', highlights.includes('tool'));
    picture.setAttribute(
      'aria-label',
      `${t('robot.scene')}: ${game.text('robot.readout.pose', { shoulder: state.shoulder, elbow: -state.elbow })}, ${t(`robot.readout.${state.piece}`)}`,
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
        const state = value as ArmState;
        if (moduleIndex < 1) return null;
        return group(
          'cg-activity-readout',
          make(
            'span',
            '',
            game.text('robot.readout.pose', { shoulder: state.shoulder, elbow: -state.elbow }),
          ),
          make('span', '', t(`robot.readout.${state.piece}`)),
        );
      },
      selfControls(step) {
        const type = step?.actionTypes[0];
        if (!type) return null;
        return group('cg-activity-self', make('p', 'cg-activity-touch', t(`robot.act.${type}.how`)));
      },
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
      onStep() {
        flash = null;
      },
      onView({ state, highlights, step }) {
        const types = offered(step);
        mark.toggleAttribute('hidden', !MARKS[step?.goalId ?? '']);
        const target = MARKS[step?.goalId ?? ''];
        if (target) {
          const [x, y] = tip(POSES[target]);
          mark.setAttribute('cx', String(x));
          mark.setAttribute('cy', String(-y));
        }
        move(state as ArmState, types.includes('add') && step !== null);
        draw(state as ArmState, types, highlights);
      },
    },
  );
  help.hidden = false;
  guide.start();

  return {
    update: animate,
    dispose() {
      listeners.abort();
      guide.dispose();
      root.remove();
      space.dispose();
    },
  };
}
