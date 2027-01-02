// La parte pura del banco «Serratura»: dai tasti e dalla scena alle azioni della simulazione.

import type { SimAction } from '../../contracts';

/** Le rotelle crescono e calano a passi di tre, come nella simulazione. */
export const WHEEL_STEP = 3;

export const wheelAction = (by: number): SimAction => ({ type: 'wheel', by });
export const symbolsAction = (id: 'digits' | 'letters'): SimAction => ({ type: 'symbols', id });
export const pickAction = (id: 'random' | 'common'): SimAction => ({ type: 'pick', id });
export const brakeAction: SimAction = { type: 'brake' };
export const tryAction: SimAction = { type: 'try' };

/** Ciò che si illumina mentre la dimostrazione compie un'azione. */
export function actionTargets(action: SimAction): string[] {
  switch (action.type) {
    case 'wheel':
      return [Number(action.by) > 0 ? 'wheel-more' : 'wheel-less'];
    case 'symbols':
      return [`symbols-${action.id}`];
    case 'pick':
      return [`pick-${action.id}`];
    case 'brake':
      return ['brake'];
    default:
      return ['try'];
  }
}
