// Banco «Contatore»: si attaccano e staccano le spine, si rialza la levetta, si cambiano le ore di luce.
// Le regole stanno nella simulazione.

import type { ExperienceFactory, SimAction, TextKey } from '../../contracts';
import type { MeterState } from '../../simulation/meter';
import { commands, createBench, row } from '../bench';
import { group, make } from '../logic/dom';
import { createGuide, type Guide } from '../logic/guide';
import { actionFor, actionTargets, HOURS, KETTLE_WH, lampWh, power } from './logic';
import { createMeterScene, type MeterScene } from './scene';

export const createMeter: ExperienceFactory = async ({ game, targetId, panel }) => {
  const t = (key: TextKey, values?: Record<string, string>) => game.text(key, values);
  const activity = game.content.activities.get(targetId);
  if (activity) panel.setTitle(t(activity.titleKey));
  const bench = createBench(panel.body, game, 'bench.meter.scene');
  let scene: MeterScene | null = null;
  let last: MeterState | null = null;
  const act = (action: SimAction) => guide.act(action);
  const name = (id: string) => t(`bench.meter.appliance.${id}`);
  const watts = (n: number) => t('bench.meter.watts', { n: String(n) });
  const wh = (n: number) => t('bench.meter.wh', { n: String(n) });

  function draw(state: MeterState, highlights: readonly string[]): void {
    last = state;
    if (!scene) {
      scene = createMeterScene(
        game.quality.level === 'low' ? 'low' : 'high',
        state,
        {
          unit: t('bench.meter.unit'),
          plate: (id, n) => `${name(id)}\n${t('bench.meter.plate', { n: String(n) })}`,
          watts,
          lamp: (now) => `${t('bench.meter.column.lamp', { n: String(now.hours) })}\n${wh(lampWh(now))}`,
          kettle: `${t('bench.meter.column.kettle')}\n${wh(KETTLE_WH)}`,
        },
        game.reducedMotion,
        bench.stage.scene,
      );
      bench.stage.scene.add(scene.group);
      const { center, radius, direction } = scene.focus();
      bench.stage.frame(center, radius, direction);
    }
    scene.set(state, highlights);

    const command = commands(act, highlights);
    // Senza un passo aperto (attività finita) si può fare tutto.
    const types: readonly string[] = guide.step()?.actionTypes ?? ['plug', 'unplug', 'reset', 'hours'];
    const parts: HTMLElement[] = [];
    const plugs = state.appliances.flatMap((appliance) => {
      const plugged = state.plugged.includes(appliance.id);
      const type = plugged ? 'unplug' : 'plug';
      if (!types.includes(type)) return [];
      const node = command(
        t(`bench.meter.${type}`, { name: name(appliance.id) }),
        `${type}-${appliance.id}`,
        { type, id: appliance.id },
      );
      node.setAttribute('aria-pressed', String(plugged));
      return [node];
    });
    if (plugs.length > 0) parts.push(row(t('bench.meter.plugs'), ...plugs));
    if (types.includes('reset'))
      parts.push(
        row(t('bench.meter.lever'), command(t('bench.meter.reset'), 'reset', { type: 'reset' }, true)),
      );
    if (types.includes('hours'))
      parts.push(
        row(
          t('bench.meter.light'),
          ...HOURS.map((hours) => {
            const node = command(t('bench.meter.hours', { n: String(hours) }), `hours-${hours}`, {
              type: 'hours',
              value: hours,
            });
            node.setAttribute('aria-pressed', String(state.hours === hours));
            return node;
          }),
        ),
      );
    bench.show(...parts);
  }

  bench.onPick((ray) => {
    const hit = scene?.pick(ray);
    if (hit && last) act(actionFor(hit, last));
  });

  const host = make('div');
  bench.side.append(host, make('p', 'bench-keys', t('bench.meter.keys')));
  const guide: Guide = createGuide(
    host,
    { game, activityId: targetId },
    {
      prefix: targetId,
      targets: actionTargets,
      celebrate: () => bench.stage.zoom(0.85),
      // Gli stessi numeri del disegno, per chi non lo vede.
      readout(state) {
        const now = state as MeterState;
        return group(
          'bench-readout',
          make(
            'p',
            '',
            now.tripped ? t('bench.meter.off') : t('bench.meter.now', { watts: watts(power(now)) }),
          ),
          make('p', '', t('bench.meter.compare', { lamp: wh(lampWh(now)), kettle: wh(KETTLE_WH) })),
        );
      },
      selfControls(step) {
        const type = step?.actionTypes[0];
        return type
          ? group('cg-activity-self', make('p', 'cg-activity-touch', t(`bench.meter.self.${type}`)))
          : null;
      },
      react(_action, outcome) {
        const key = outcome.completed ? undefined : outcome.feedbackKey;
        return {
          feedback: key ? [t(key)] : [],
          failed: !outcome.accepted,
          cue: outcome.accepted ? 'part-place' : 'try-again',
        };
      },
      onView({ state, highlights }) {
        draw(state as MeterState, highlights);
      },
    },
  );
  guide.start();

  return {
    view: bench.stage.view,
    update(delta) {
      scene?.update(delta);
      bench.stage.update(delta);
    },
    dispose() {
      guide.dispose();
      bench.dispose();
    },
  };
};
