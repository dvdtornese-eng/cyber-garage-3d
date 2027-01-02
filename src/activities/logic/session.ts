// Lo svolgimento di un'attività guidata: passo corrente, tre modalità di aiuto, uscita e ripresa.
// Funzioni pure su dati salvabili (ActivityProgress): nessuna grafica.

import {
  demoActions,
  startState,
  type ActivityDefinition,
  type ActivityModule,
  type ActivityProgress,
  type ActivityStep,
  type HelpMode,
  type Id,
  type Json,
  type SimAction,
  type Simulation,
  type TextKey,
} from '../../contracts';

export interface Session {
  progress: ActivityProgress;
  /** Stato della simulazione adesso, compresi i gesti del passo ancora aperto. */
  state: Json;
}

export interface Position {
  module: ActivityModule;
  step: ActivityStep;
  index: number;
}

export const positions = (activity: ActivityDefinition): Position[] =>
  activity.modules
    .flatMap((module) => module.steps.map((step) => ({ module, step })))
    .map((position, index) => ({ ...position, index }));

const keyOf = ({ module, step }: Position) => `${module.id}/${step.id}`;

export function currentPosition(activity: ActivityDefinition, session: Session): Position | null {
  const { current } = session.progress;
  if (!current) return null;
  return (
    positions(activity).find((p) => p.module.id === current.moduleId && p.step.id === current.stepId) ?? null
  );
}

/** Primo passo mai completato: oltre non si può saltare. Un modulo finito resta finito anche se ha passi nuovi. */
export function frontier(activity: ActivityDefinition, progress: ActivityProgress): number {
  const all = positions(activity);
  const index = all.findIndex(
    (p) => !(keyOf(p) in progress.completionMode) && !progress.completedModules.includes(p.module.id),
  );
  return index < 0 ? all.length : index;
}

/** Stato corretto all'inizio del passo `index`, ricostruito dalle dimostrazioni. */
export function stateBefore(activity: ActivityDefinition, simulation: Simulation, index: number): Json {
  return positions(activity)
    .slice(0, index)
    .flatMap((p) => demoActions(p.step.demo))
    .reduce((state, action) => simulation.apply(state, action).state, startState(simulation, activity));
}

const target = (position: Position | undefined) =>
  position ? { moduleId: position.module.id, stepId: position.step.id } : null;

/** Il valore salvato ha la forma di uno stato della simulazione: stesse voci, stessi tipi. */
export function fits(model: Json, value: unknown): boolean {
  // Una voce vuota all'inizio può riempirsi dopo, con qualunque cosa.
  if (model === null) return value !== undefined;
  if (Array.isArray(model)) return Array.isArray(value);
  if (typeof model !== 'object') return value === null || typeof value === typeof model;
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  return Object.entries(model).every(([key, item]) => fits(item, (value as Record<string, unknown>)[key]));
}

export function startSession(
  activity: ActivityDefinition,
  simulation: Simulation,
  saved?: ActivityProgress,
): Session {
  const all = positions(activity);
  const initial = startState(simulation, activity);
  const compatible =
    saved?.activityVersion === activity.version &&
    saved.simulationVersion === simulation.version &&
    fits(initial, saved.checkpoint);
  const progress: ActivityProgress = {
    activityVersion: activity.version,
    simulationVersion: simulation.version,
    completed: saved?.completed ?? false,
    times: saved?.times ?? 0,
    firstAt: saved?.firstAt ?? null,
    lastAt: saved?.lastAt ?? null,
    completedModules: [...(saved?.completedModules ?? [])],
    completionMode: { ...saved?.completionMode },
    current: saved ? saved.current : target(all[0]),
    checkpoint: saved?.checkpoint ?? initial,
  };
  const known = currentPosition(activity, { progress, state: null });
  // Salvataggio rovinato o di un'altra versione, o passo che non esiste più: si riparte dall'inizio del modulo.
  if (saved && (!compatible || (progress.current && !known))) {
    const moduleId = progress.current?.moduleId;
    const restart = moduleId ? (all.find((p) => p.module.id === moduleId) ?? all[0]) : undefined;
    progress.current = target(restart);
    progress.checkpoint = stateBefore(activity, simulation, restart?.index ?? all.length);
  }
  return { progress, state: progress.checkpoint };
}

export interface Outcome {
  session: Session;
  /** Passo appena completato. */
  completed?: Position;
  moduleCompleted?: Id;
  /** Si è arrivati in fondo, anche rifacendola. */
  activityCompleted?: boolean;
  /** L'azione è stata accettata dalla simulazione. */
  accepted: boolean;
  feedbackKey?: TextKey;
}

function advance(
  activity: ActivityDefinition,
  session: Session,
  at: Position,
  mode: HelpMode,
  state: Json,
): Outcome {
  const old = session.progress;
  // Rifare un passo da soli vale; rifarlo con un aiuto non toglie niente.
  const before = old.completionMode[keyOf(at)];
  const completionMode = { ...old.completionMode, [keyOf(at)]: mode === 'self' ? mode : (before ?? mode) };
  const moduleDone =
    !old.completedModules.includes(at.module.id) &&
    at.module.steps.every((step) => `${at.module.id}/${step.id}` in completionMode);
  const completedModules = moduleDone ? [...old.completedModules, at.module.id] : old.completedModules;
  const finished = completedModules.length === activity.modules.length;
  const current = target(positions(activity)[at.index + 1]);
  const progress: ActivityProgress = {
    ...old,
    completionMode,
    completedModules,
    completed: old.completed || finished,
    current,
    checkpoint: state,
  };
  const outcome: Outcome = { session: { progress, state }, completed: at, accepted: true };
  if (moduleDone) outcome.moduleCompleted = at.module.id;
  if (finished && !current) outcome.activityCompleted = true;
  return outcome;
}

/** Segna il giorno in cui si è arrivati in fondo. */
export const stamp = (progress: ActivityProgress, now: number): ActivityProgress => ({
  ...progress,
  times: progress.times + 1,
  firstAt: progress.times === 0 ? now : progress.firstAt,
  lastAt: now,
});

/** «Provo da solo», e gioco libero quando l'attività è finita. */
export function perform(
  activity: ActivityDefinition,
  simulation: Simulation,
  session: Session,
  action: SimAction,
): Outcome {
  const at = currentPosition(activity, session);
  if (at && !at.step.actionTypes.includes(action.type)) {
    return { session, accepted: false, feedbackKey: 'activity.not-yet' };
  }
  const result = simulation.apply(session.state, action);
  const next: Session = { progress: session.progress, state: result.state };
  const outcome: Outcome = { session: next, accepted: result.accepted };
  if (result.feedbackKey !== undefined) outcome.feedbackKey = result.feedbackKey;
  if (!at || !result.accepted) return outcome;
  const goal = simulation.check(result.state, at.step.goalId, at.step.goalParams);
  if (goal.reached) return advance(activity, next, at, 'self', result.state);
  const [first] = goal.feedbackKeys;
  if (first !== undefined) outcome.feedbackKey = first;
  return outcome;
}

/**
 * «Mostrami» (alla fine della dimostrazione) e «Completalo per me»: la soluzione del passo,
 * applicata allo stato di inizio passo. Ripetuta o in ritardo non fa nulla.
 */
export function solve(
  activity: ActivityDefinition,
  simulation: Simulation,
  session: Session,
  stepId: Id,
  mode: 'demo' | 'assisted',
): Outcome {
  const at = currentPosition(activity, session);
  if (at?.step.id !== stepId) return { session, accepted: false };
  const state = demoActions(at.step.demo).reduce(
    (before, action) => simulation.apply(before, action).state,
    session.progress.checkpoint,
  );
  return advance(activity, session, at, mode, state);
}

/** Azioni che si fanno toccando una cosa precisa: indicarla non svela la risposta di una scelta. */
const POINTED: ReadonlySet<string> = new Set(
  (
    'select-part place-breadboard place-led place-resistor connect-wire set-power clear speed hop inspect ' +
    'seal touch unmount check radio battery motors field slice view clean load start cool take cut follow'
  ).split(' '),
);

/** La cosa da indicare nel passo aperto: la prima azione della dimostrazione che ha ancora qualcosa da fare. */
export function nextTouch(simulation: Simulation, state: Json, step: ActivityStep): SimAction | null {
  const now = JSON.stringify(state);
  const action = demoActions(step.demo).find(
    (one) => POINTED.has(one.type) && JSON.stringify(simulation.apply(state, one).state) !== now,
  );
  return action ?? null;
}

/** «Ricomincia da capo»: si torna al primo passo, ciò che è completato resta completato. */
export function restart(activity: ActivityDefinition, simulation: Simulation, session: Session): Session {
  const checkpoint = stateBefore(activity, simulation, 0);
  const current = target(positions(activity)[0]);
  return { state: checkpoint, progress: { ...session.progress, current, checkpoint } };
}

/** Il passo da aprire scegliendo un modulo, oppure null se è ancora chiuso. */
export function moduleEntry(
  activity: ActivityDefinition,
  progress: ActivityProgress,
  moduleId: Id,
): Position | null {
  const inside = positions(activity).filter((p) => p.module.id === moduleId);
  const first = inside[0];
  const reached = frontier(activity, progress);
  if (!first || first.index > reached) return null;
  return inside.find((p) => p.index === reached) ?? first;
}

/** Rifare un modulo già raggiunto. Ciò che è completato resta completato. */
export function openModule(
  activity: ActivityDefinition,
  simulation: Simulation,
  session: Session,
  moduleId: Id,
): Session {
  if (session.progress.current?.moduleId === moduleId) return session;
  const entry = moduleEntry(activity, session.progress, moduleId);
  if (!entry) return session;
  const state = stateBefore(activity, simulation, entry.index);
  return { state, progress: { ...session.progress, current: target(entry), checkpoint: state } };
}
