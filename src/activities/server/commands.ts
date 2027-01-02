// La parte pura del banco «Server»: da ciò che si tocca nella scena all'azione della simulazione,
// e che cosa si deve vedere dato lo stato. Niente grafica.

import type { SimAction } from '../../contracts';
import type { ServerDeskState, ServerService } from '../../simulation/server-desk';

export type ServerPick =
  { kind: 'power' } | { kind: 'service'; service: ServerService } | { kind: 'client'; request: string };

/** Che fine fa una richiesta: torna con la risposta, torna a mani vuote o si perde. */
export type Answer = 'answer' | 'refused' | 'silent';

export function actionFor(pick: ServerPick): SimAction {
  if (pick.kind === 'power') return { type: 'power' };
  if (pick.kind === 'service') return { type: 'service', id: pick.service };
  return { type: 'ask', id: pick.request };
}

/** Il nome del comando che corrisponde a un'azione: è ciò che la dimostrazione indica. */
export function targetOf(action: SimAction): string {
  if (action.type === 'service') return `service-${String(action.id)}`;
  if (action.type === 'ask') return `ask-${String(action.id)}`;
  return action.type;
}

export function answerTo(state: ServerDeskState, requestId: string): Answer {
  const request = state.requests.find(({ id }) => id === requestId);
  if (!state.power) return 'silent';
  return request && state.services[request.service] ? 'answer' : 'refused';
}

/** A server spento `served` resta, ma lucine e schermi si spengono. */
export const isServed = (state: ServerDeskState, requestId: string): boolean =>
  state.power && state.served.includes(requestId);

/** Un servizio è «in funzione» solo se la macchina è accesa. */
export const isRunning = (state: ServerDeskState, service: ServerService): boolean =>
  state.power && state.services[service];

/**
 * Le richieste da far viaggiare quando lo stato cambia senza un gesto del giocatore («Completalo per me»):
 * quelle appena servite e, se è partita a vuoto, l'ultima richiesta di una pagina.
 */
export function sentBetween(before: ServerDeskState, after: ServerDeskState): string[] {
  const sent = after.served.filter((id) => !before.served.includes(id));
  if (after.silent && !before.silent) {
    const page = after.requests.findLast(({ service }) => service === 'pages');
    if (page) sent.push(page.id);
  }
  return sent;
}
