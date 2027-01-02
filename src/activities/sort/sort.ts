// Banco «Smista»: si sceglie un pezzo, poi il suo cassetto; se serve lo si gira. Le regole stanno nella simulazione.

import type { ExperienceInstance, GameContext, Id, SimAction, TextKey } from '../../contracts';
import type { SortState } from '../../simulation/sort';
import { commands, createBench, row } from '../bench';
import { button, group, make } from '../logic/dom';
import { createGuide, type Guide } from '../logic/guide';
import { createCardScene } from './cards';
import { createSortScene, type SortScene } from './scene';

export const actionTargets = (action: SimAction): string[] =>
  action.type === 'put' ? [`item-${action.item}`, `bin-${action.bin}`] : [`item-${action.item}`, 'turn'];

export function createSort(body: HTMLElement, game: GameContext, activityId: Id): ExperienceInstance {
  const t = (key: TextKey, values?: Record<string, string>) => game.text(key, values);
  const bench = createBench(body, game, 'sort.scene', 0.6);
  let scene: SortScene | null = null;
  let selected = '';
  let last: { state: SortState; highlights: readonly string[] } | null = null;
  const act = (action: SimAction) => guide.act(action);

  function choose(id: string): void {
    // Toccare di nuovo il pezzo lo rimette giù.
    selected = selected === id ? '' : id;
    draw();
  }

  function put(bin: string): void {
    if (!selected) return guide.say('sort.pick');
    const item = selected;
    act({ type: 'put', item, bin });
  }

  function draw(): void {
    if (!last) return;
    const { state, highlights } = last;
    const cards = state.items.every((item) => item.look === 'card');
    if (!scene) {
      const detail = game.quality.level === 'low' ? 'low' : 'high';
      scene = cards
        ? createCardScene(detail, state, (key) => t(key), game.reducedMotion)
        : createSortScene(detail, state, (key) => t(key));
      bench.stage.scene.add(scene.group);
      const { center, radius, direction } = scene.focus();
      bench.stage.frame(center, radius, direction);
    }
    const types = guide.step()?.actionTypes ?? ['put', 'turn'];
    // Durante la dimostrazione si alza il pezzo di cui si parla.
    const shown = highlights.find((id) => id.startsWith('item-'))?.slice(5);
    scene.set({ state, selected: shown ?? selected });

    const command = commands(act, highlights);
    const seen = new Map<string, number>();
    const items = state.items.map((item) => {
      const n = (seen.get(item.nameKey) ?? 0) + 1;
      seen.set(item.nameKey, n);
      // Il numero serve solo a distinguere i pezzi che si chiamano uguale.
      const twins = state.items.filter((other) => other.nameKey === item.nameKey).length > 1;
      const name = twins ? `${t(item.nameKey)} ${n}` : t(item.nameKey);
      const placed = state.placed[item.id] !== undefined;
      const node = button(name, `item-${item.id}`, () => choose(item.id));
      node.setAttribute('aria-pressed', String(item.id === (shown ?? selected)));
      // A chi non vede la scena si dice da che parte sta.
      if (state.turned[item.id]) node.setAttribute('aria-label', t('sort.turned', { name }));
      else if (placed) node.setAttribute('aria-label', t('sort.placed', { name }));
      node.classList.toggle('bench-hint', highlights.includes(`item-${item.id}`));
      node.classList.toggle('sort-done', placed);
      return { node, placed };
    });
    // Con i biglietti si mostra una cosa alla volta, così la scena resta grande: i pezzi, poi dove metterlo.
    const held = cards && !shown ? state.items.findIndex((item) => item.id === selected) : -1;
    const offered = items.filter(({ placed }, i) =>
      held >= 0 ? i === held : !placed || types.includes('turn'),
    );
    const parts: HTMLElement[] = [row(t('sort.items'), ...offered.map(({ node }) => node))];
    const choosing = cards && held < 0 && !shown;
    if (types.includes('put') && !choosing && Object.keys(state.placed).length < state.items.length)
      parts.push(
        row(
          t('sort.bins'),
          ...state.bins.map((bin) => {
            const node = button(t(bin.nameKey), `bin-${bin.id}`, () => put(bin.id));
            node.classList.toggle('bench-hint', highlights.includes(`bin-${bin.id}`));
            return node;
          }),
        ),
      );
    if (types.includes('turn')) {
      const turn = command(t('sort.turn'), 'turn', { type: 'turn', item: selected }, true);
      turn.disabled = !selected;
      parts.push(turn);
    }
    bench.show(...parts);
  }

  bench.onPick((ray) => {
    const hit = scene?.pick(ray);
    if (!hit) return;
    if ('item' in hit) choose(hit.item);
    else if (guide.step()?.actionTypes.includes('put')) put(hit.bin);
  });

  const host = make('div');
  bench.side.append(host, make('p', 'bench-keys', t('sort.keys')));
  const guide: Guide = createGuide(
    host,
    { game, activityId },
    {
      prefix: activityId,
      targets: actionTargets,
      celebrate: () => bench.stage.zoom(0.85),
      selfControls(step) {
        const type = step?.actionTypes[0];
        return type
          ? group('cg-activity-self', make('p', 'cg-activity-touch', t(`sort.self.${type}`)))
          : null;
      },
      react(action, outcome) {
        const key = outcome.completed ? undefined : outcome.feedbackKey;
        // Posato il pezzo, o finito il lavoro, non resta niente di scelto.
        if (outcome.activityCompleted || (outcome.accepted && action.type === 'put')) selected = '';
        return {
          feedback: key ? [t(key)] : [],
          failed: !outcome.accepted,
          cue: outcome.accepted ? 'part-place' : 'try-again',
        };
      },
      onView({ state, highlights }) {
        last = { state: state as SortState, highlights };
        draw();
      },
    },
  );
  guide.start();

  return {
    view: { scene: bench.stage.scene, camera: bench.stage.camera },
    update(delta) {
      scene?.update?.(delta);
      bench.stage.update(delta);
    },
    dispose() {
      guide.dispose();
      bench.dispose();
    },
  };
}
