/**
 * La vita del campus fra una visita e l'altra: un progetto di gruppo avanza a tappe.
 * Tutto dipende dallo stato salvato e dall'orologio passato dall'esterno: nessun caso.
 */

export const PROJECTS = ['lantern', 'weather', 'lights'] as const;
export type ProjectId = (typeof PROJECTS)[number];
export const STAGES = 4;

/** Chiave in save.world.npcs. */
export const CAMPUS_KEY = 'campus-life';
/** Un'assenza più breve di così fa parte della stessa visita. */
export const NEW_VISIT_MS = 20 * 60 * 1000;
/** Dopo un giorno intero il gruppo ha fatto due tappe. Mai di più: si deve vedere che cosa è cambiato. */
export const LONG_AWAY_MS = 24 * 60 * 60 * 1000;

export type CampusState = {
  visits: number;
  /** Tappe completate dall'inizio: da qui si ricavano progetto e fase. */
  steps: number;
  /** Ultimo momento in cui il gioco era aperto, in millisecondi. */
  seen: number;
};

const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;

/** Legge uno stato salvato; qualunque cosa non valida vale come prima visita. */
export function readCampus(saved: unknown): CampusState | null {
  if (typeof saved !== 'object' || saved === null) return null;
  const { visits, steps, seen } = saved as Partial<CampusState>;
  return isCount(visits) && isCount(steps) && isCount(seen) ? { visits, steps, seen } : null;
}

export function evolve(saved: unknown, now: number): CampusState {
  const previous = readCampus(saved);
  if (!previous) return { visits: 1, steps: 0, seen: now };
  // Un orologio spostato indietro non fa né avanzare né arretrare.
  const away = Math.max(0, now - previous.seen);
  if (away < NEW_VISIT_MS) return { ...previous, seen: now };
  return {
    visits: previous.visits + 1,
    steps: previous.steps + (away >= LONG_AWAY_MS ? 2 : 1),
    seen: now,
  };
}

export const projectOf = (state: CampusState): ProjectId =>
  PROJECTS[Math.floor(state.steps / STAGES) % PROJECTS.length]!;
export const stageOf = (state: CampusState): number => state.steps % STAGES;

export const projectFlag = (project: ProjectId): string => `campus-project-${project}`;
export const stageFlag = (stage: number): string => `campus-stage-${stage}`;
/** Acceso a ogni nuova visita, lo spegne chi racconta le novità. */
export const NEWS_FLAG = 'campus-news';

/** Tutti i segni che i dialoghi possono controllare, veri o falsi. */
export function campusFlags(state: CampusState): Record<string, boolean> {
  const flags: Record<string, boolean> = {};
  for (const project of PROJECTS) flags[projectFlag(project)] = project === projectOf(state);
  for (let stage = 0; stage < STAGES; stage++) flags[stageFlag(stage)] = stage === stageOf(state);
  return flags;
}
