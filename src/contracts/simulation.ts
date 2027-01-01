import type { Id, Json, TextKey } from './common';

/** Azione dichiarativa: solo dati, mai codice. */
export interface SimAction {
  readonly type: string;
  readonly [param: string]: string | number | boolean;
}

export interface SimResult<State extends Json = Json> {
  /** Nuovo stato, senza modificare quello ricevuto. Se l'azione non è valida, lo stato di prima. */
  state: State;
  accepted: boolean;
  /** Spiegazione gentile di cosa è successo. */
  feedbackKey?: TextKey;
}

export interface GoalResult {
  reached: boolean;
  /** Cosa manca, spiegato con gentilezza. */
  feedbackKeys: readonly TextKey[];
}

/**
 * Modello didattico deterministico, senza Three.js, orologio o numeri casuali.
 * Lo stato è JSON puro perché finisce nel salvataggio.
 */
export interface Simulation<State extends Json = Json> {
  id: Id;
  /** Cambia quando gli stati salvati non sono più leggibili: l'attività riparte dal modulo corrente. */
  version: number;
  goalIds: readonly Id[];
  initial(): State;
  apply(state: State, action: SimAction): SimResult<State>;
  /** `params`: dal passo dell'attività. Un obiettivo accetta ogni soluzione giusta, non solo quella della dimostrazione. */
  check(state: State, goalId: Id, params?: Json): GoalResult;
}

/** Stato di partenza di un'attività: quello della simulazione con sopra la situazione dell'attività. */
export const startState = (
  simulation: Simulation,
  { setup }: { setup?: { readonly [key: string]: Json } },
): Json => {
  const initial = simulation.initial();
  return setup ? { ...(initial as object), ...setup } : initial;
};
