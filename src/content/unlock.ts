// Interruttore dello sblocco. Con `OPEN_ALL_CONTENT` a true tutte le stanze, le attività, i giochi, i varchi e gli
// oggetti nascosti sono subito disponibili, anche nelle partite già salvate. Le regole (`requires`) restano nei file dei
// contenuti: qui si tolgono solo al caricamento. Per rimetterle basta cambiare il valore in false.
// Le condizioni dei dialoghi (`when`) non si toccano: scelgono la strada del racconto, non l'accesso.

export const OPEN_ALL_CONTENT = true;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/** Copia del contenuto senza `requires`, a ogni livello. Funzioni, Map e altri oggetti restano come sono. */
export function withoutRequires<T>(value: T): T {
  if (Array.isArray(value)) return value.map((item) => withoutRequires(item)) as T;
  if (!isPlainObject(value)) return value;
  const copy: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) if (key !== 'requires') copy[key] = withoutRequires(item);
  return copy as T;
}

/** I contenuti da caricare: senza regole di sblocco se l'interruttore è acceso, altrimenti così come sono. */
export function unlockedContent<T>(files: T, open: boolean = OPEN_ALL_CONTENT): T {
  return open ? withoutRequires(files) : files;
}
