// Banco «Server»: accendere la macchina, avviare i servizi e far rispondere a chi chiede.
// Le richieste degli apparecchi arrivano dall'attività (`setup`).

import type { Id, Json, SimAction, SimResult, Simulation, TextKey } from '../../contracts';

export type ServerService = 'pages' | 'time';
export type ServerRequest = { id: Id; client: string; service: ServerService; nome: string };

export type ServerDeskState = {
  power: boolean;
  services: { pages: boolean; time: boolean };
  requests: ServerRequest[];
  /** Richieste che hanno avuto risposta. */
  served: string[];
  /** Una richiesta è partita a server spento. */
  silent: boolean;
};

const GOALS = ['on', 'service', 'served', 'silent'] as const;
const key = (name: string): TextKey => `sim.server-desk.${name}`;

const yes = (state: ServerDeskState, feedbackKey?: TextKey): SimResult<ServerDeskState> => ({
  state,
  accepted: true,
  ...(feedbackKey ? { feedbackKey } : {}),
});
const no = (state: ServerDeskState, name: string): SimResult<ServerDeskState> => ({
  state,
  accepted: false,
  feedbackKey: key(name),
});

const isService = (id: unknown): id is ServerService => id === 'pages' || id === 'time';

const serverDesk: Simulation<ServerDeskState> = {
  id: 'server-desk',
  version: 1,
  goalIds: GOALS,
  initial: () => ({
    power: false,
    services: { pages: false, time: false },
    requests: [],
    served: [],
    silent: false,
  }),
  apply(state, action: SimAction) {
    if (action.type === 'power') return yes({ ...state, power: !state.power });
    if (action.type === 'service') {
      const { id } = action;
      if (!isService(id)) return no(state, 'invalid');
      if (!state.power) return no(state, 'off');
      return yes({ ...state, services: { ...state.services, [id]: !state.services[id] } });
    }
    if (action.type !== 'ask') return no(state, 'invalid');
    const request = state.requests.find((candidate) => candidate.id === action.id);
    if (!request) return no(state, 'invalid');
    // A server spento la richiesta parte lo stesso: è proprio quello che si vuole far vedere.
    if (!state.power) return yes({ ...state, silent: true }, key('silent'));
    if (!state.services[request.service]) return no(state, 'no-service');
    const served = state.served.includes(request.id) ? state.served : [...state.served, request.id];
    return yes({ ...state, served }, key('served'));
  },
  check(state, goalId, params?: Json) {
    const { id, service } = (params ?? {}) as { id?: string; service?: string };
    let reached = false;
    if (goalId === 'on') reached = state.power;
    else if (goalId === 'service') reached = isService(id) && state.services[id];
    else if (goalId === 'silent') reached = state.silent;
    else if (goalId === 'served') {
      const wanted = state.requests.filter((r) => service === undefined || r.service === service);
      reached = wanted.length > 0 && wanted.every((r) => state.served.includes(r.id));
    }
    return { reached, feedbackKeys: reached ? [] : [key(`goal-${goalId}`)] };
  },
};

export default serverDesk;
