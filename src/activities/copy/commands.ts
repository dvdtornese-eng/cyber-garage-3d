// La parte pura del banco «Copia»: dai tasti e dalla scena alle azioni della simulazione.

import type { SimAction } from '../../contracts';

export const blockAction: SimAction = { type: 'block' };
export const copyAction: SimAction = { type: 'copy' };
export const printAction = (on: 'original' | 'copy'): SimAction => ({ type: 'print', on });
export const compareAction: SimAction = { type: 'compare' };
export const changeAction: SimAction = { type: 'change' };

/** Ciò che si illumina mentre la dimostrazione compie un'azione. */
export function actionTargets(action: SimAction): string[] {
  switch (action.type) {
    case 'block':
      return ['block'];
    case 'copy':
      return ['copy'];
    case 'print':
      return [`print-${action.on}`];
    case 'compare':
      return ['compare'];
    default:
      return ['change'];
  }
}
