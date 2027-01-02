// La stampa 3D: comandi, anteprima e pannello guidato. Le regole stanno nella simulazione.

import type { ExperienceInstance, GameContext, Id, ModelScope, SimAction, TextKey } from '../../contracts';
import {
  FIXES,
  HEIGHTS,
  INFILLS,
  LAYERS,
  SPOTS,
  current,
  type Height,
  type Infill,
  type PrintState,
} from '../../simulation/print-3d';
import { commands, createBench, row } from '../bench';
import { group, make } from '../logic/dom';
import { createGuide, type Guide } from '../logic/guide';
import type { PieceLook } from './piece';
import { createPrintScene, type Mode } from './scene';

export function actionTargets(action: SimAction): string[] {
  switch (action.type) {
    case 'view':
      return ['layer-up'];
    case 'height':
    case 'infill':
      return [`${action.type}-${action.value}`];
    case 'supports':
      return [`supports-${action.on ? 'yes' : 'no'}`];
    case 'spot':
      return [`spot-${action.where}`];
    case 'fix':
      return [`fix-${action.how}`];
    default:
      return [action.type];
  }
}

const LAYER_STEP = 4;
const PRINTER = ['clean', 'load', 'start', 'cool', 'take'];
const COUNTS: Record<Height, number> = { fine: 40, medium: LAYERS, coarse: 13 };

/** Come si presenta il pezzo nel passo aperto. */
function lookOf(state: PrintState, step: string, types: readonly string[]): PieceLook {
  const look: PieceLook = {
    layers: LAYERS,
    shown: LAYERS,
    gap: 0.06,
    supports: false,
    sag: false,
    inside: null,
    warp: false,
    strings: false,
  };
  if (types.includes('slice')) {
    // Prima del taglio è un solido liscio; poi si vedono le fette.
    if (!state.sliced) return { ...look, layers: 0 };
    return { ...look, shown: state.layer, gap: 0.22 };
  }
  if (step === 'altezza' || step === 'riempimento' || step === 'supporti') {
    const layers = COUNTS[state.height || 'medium'];
    return {
      ...look,
      layers,
      shown: layers,
      gap: 0.1,
      supports: state.supports,
      sag: step === 'supporti' && !state.supports,
      inside: step === 'riempimento' ? state.infill || 'none' : null,
    };
  }
  if (types.includes('spot') || types.includes('fix')) {
    const strings = current(state) === 'strings';
    return {
      ...look,
      supports: true,
      warp: !state.warp,
      strings: strings && !state.strings,
    };
  }
  return { ...look, supports: true };
}

export async function createPrinting(
  body: HTMLElement,
  game: GameContext,
  activityId: Id,
  models: ModelScope,
): Promise<ExperienceInstance> {
  const printer = await models.load('object-printer');
  const t = (key: TextKey) => game.text(key);
  const bench = createBench(body, game, 'print.scene');
  const scene = createPrintScene(game.quality.level === 'low' ? 'low' : 'high', printer, game.reducedMotion);
  bench.stage.scene.add(scene.group);
  const act = (action: SimAction) => guide.act(action);
  let framed: Mode | '' = '';

  function draw(state: PrintState, highlights: readonly string[]): void {
    const step = guide.step();
    const types = step?.actionTypes ?? [];
    const mode: Mode = step === null || types.some((type) => PRINTER.includes(type)) ? 'printer' : 'preview';
    const command = commands(act, highlights);
    const pressed = (node: HTMLButtonElement, on: boolean) => {
      node.setAttribute('aria-pressed', String(on));
      return node;
    };
    const parts: HTMLElement[] = [];

    if (types.includes('slice') && !state.sliced)
      parts.push(command(t('print.slice'), 'slice', { type: 'slice' }, true));
    if (types.includes('view') && state.sliced) {
      const down = command(t('print.layer.down'), 'layer-down', {
        type: 'view',
        layer: Math.max(1, state.layer - LAYER_STEP),
      });
      const up = command(t('print.layer.up'), 'layer-up', {
        type: 'view',
        layer: Math.min(LAYERS, state.layer + LAYER_STEP),
      });
      down.disabled = state.layer <= 1;
      up.disabled = state.layer >= LAYERS;
      parts.push(row(game.text('print.readout.layer', { n: state.layer, total: LAYERS }), down, up));
    }
    if (types.includes('height'))
      parts.push(
        row(
          t('print.height'),
          ...(Object.keys(HEIGHTS) as Height[]).map((value) =>
            pressed(
              command(t(`print.height.${value}.do`), `height-${value}`, { type: 'height', value }),
              state.height === value,
            ),
          ),
        ),
      );
    if (types.includes('infill'))
      parts.push(
        row(
          t('print.infill'),
          ...(Object.keys(INFILLS) as Infill[]).map((value) =>
            pressed(
              command(t(`print.infill.${value}.do`), `infill-${value}`, { type: 'infill', value }),
              state.infill === value,
            ),
          ),
        ),
      );
    if (types.includes('supports'))
      parts.push(
        row(
          t('print.supports'),
          ...(['yes', 'no'] as const).map((value) =>
            pressed(
              command(t(`print.supports.${value}`), `supports-${value}`, {
                type: 'supports',
                on: value === 'yes',
              }),
              state.supports === (value === 'yes'),
            ),
          ),
        ),
      );
    for (const type of PRINTER)
      if (types.includes(type)) {
        const node = command(t(`print.${type}`), type, { type }, type === 'start');
        if (type === 'clean') pressed(node, state.clean);
        if (type === 'load') pressed(node, state.loaded);
        parts.push(node);
      }
    // Una domanda per volta: prima dov'è il difetto, poi come correggerlo.
    if (types.includes('spot'))
      parts.push(
        row(
          t('print.spot'),
          ...SPOTS.map((where) =>
            command(t(`print.spot.${where}`), `spot-${where}`, { type: 'spot', where }),
          ),
        ),
      );
    if (types.includes('fix'))
      parts.push(
        row(
          t('print.fix'),
          ...FIXES[current(state)].map((how) =>
            command(t(`print.fix.${how}`), `fix-${how}`, { type: 'fix', how }),
          ),
        ),
      );
    bench.show(...parts);
    bench.controls.hidden = parts.length === 0;
    bench.view.dataset.mode = mode;
    bench.view.setAttribute('aria-label', `${t('print.scene')}: ${readout(state, mode)}`);
    scene.set({ state, mode, look: lookOf(state, step?.id ?? '', types) });
    if (mode !== framed) {
      framed = mode;
      const { center, radius, direction } = scene.focus(mode);
      bench.stage.frame(center, radius, direction);
    }
  }

  function readout(state: PrintState, mode: Mode): string {
    if (mode === 'printer') {
      const heat = t(state.started && !state.cooled ? 'print.readout.hot' : 'print.readout.cold');
      return state.started && !state.removed ? `${t('print.readout.printed')} · ${heat}` : heat;
    }
    const minutes = HEIGHTS[state.height || 'medium'].minutes;
    return game.text('print.readout.time', { hours: Math.floor(minutes / 60), minutes: minutes % 60 });
  }

  bench.onPick((ray) => {
    const where = scene.pick(ray);
    if (where && guide.step()?.actionTypes.includes('spot')) act({ type: 'spot', where });
  });

  const host = make('div');
  bench.side.append(host);
  const guide: Guide = createGuide(
    host,
    { game, activityId },
    {
      prefix: 'print',
      safetyShortKey: 'print.safety.short',
      targets: actionTargets,
      readout(value, moduleIndex) {
        if (moduleIndex !== 1 && moduleIndex !== 2) return null;
        const state = value as PrintState;
        return group(
          'cg-activity-readout',
          make('span', '', readout(state, moduleIndex === 1 ? 'preview' : 'printer')),
        );
      },
      selfControls(step) {
        const type = step?.actionTypes[0];
        if (!type) return null;
        return group('cg-activity-self', make('p', 'cg-activity-touch', t(`print.act.${type}.how`)));
      },
      celebrate: () => bench.stage.zoom(0.8),
      finish: () => scene.finish(),
      react(action, outcome) {
        const key = outcome.completed ? undefined : outcome.feedbackKey;
        return {
          feedback: key ? [t(key)] : [],
          failed: !outcome.accepted,
          cue: !outcome.accepted ? 'try-again' : action.type === 'fix' ? 'part-place' : 'part-pick',
        };
      },
      onView({ state, highlights }) {
        draw(state as PrintState, highlights);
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
      scene.dispose();
      bench.dispose();
    },
  };
}
