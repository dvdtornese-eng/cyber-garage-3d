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
  check(state: State, goalId: Id): GoalResult;
}
