import {
  AUDIO_CHANNELS,
  COMMANDS,
  ID_PATTERN,
  SAVE_VERSION,
  newSave,
  type SaveSession,
  type SaveState,
  type Settings,
  type TextKey,
} from '../contracts';

const DATABASE = 'cyber-garage';
const STORE = 'save';
const DELAY = 400;

type Parsed = { status: 'ok'; state: SaveState } | { status: 'corrupt' | 'newer' };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isCount = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0;
const isTime = (value: unknown): boolean => value === null || Number.isFinite(value);
const isIds = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string' && ID_PATTERN.test(item));

/** Tiene i valori del tipo giusto e usa quelli iniziali per il resto. */
function withDefaults<T>(defaults: T, value: unknown): T {
  if (!isRecord(defaults)) return typeof value === typeof defaults ? (value as T) : defaults;
  const source = isRecord(value) ? value : {};
  return Object.fromEntries(
    Object.entries(defaults).map(([key, item]) => [key, withDefaults(item, source[key])]),
  ) as T;
}

function readSettings(value: unknown): Settings {
  const defaults = newSave().settings;
  const settings = withDefaults(defaults, value);
  if (!['auto', 'low', 'medium', 'high'].includes(settings.quality)) settings.quality = defaults.quality;
  if (!['system', 'on', 'off'].includes(settings.reducedMotion))
    settings.reducedMotion = defaults.reducedMotion;
  settings.uiScale = Math.min(1.5, Math.max(0.85, settings.uiScale || 1));
  for (const channel of AUDIO_CHANNELS)
    settings.volumes[channel] = Math.min(1, Math.max(0, settings.volumes[channel] || 0));
  const keys = isRecord(value) && isRecord(value.keys) ? value.keys : {};
  settings.keys = Object.fromEntries(
    COMMANDS.map((command) => [command, keys[command]]).filter(([, code]) => typeof code === 'string'),
  ) as Settings['keys'];
  return settings;
}

const isActivity = (value: unknown): boolean =>
  isRecord(value) &&
  typeof value.activityVersion === 'number' &&
  typeof value.simulationVersion === 'number' &&
  typeof value.completed === 'boolean' &&
  isCount(value.times) &&
  isTime(value.firstAt) &&
  isTime(value.lastAt) &&
  isIds(value.completedModules) &&
  isRecord(value.completionMode) &&
  (value.current === null ||
    (isRecord(value.current) &&
      typeof value.current.moduleId === 'string' &&
      typeof value.current.stepId === 'string')) &&
  value.checkpoint !== undefined;

const isMinigame = (value: unknown): boolean =>
  isRecord(value) &&
  isCount(value.reached) &&
  isCount(value.plays) &&
  Array.isArray(value.best) &&
  value.best.every(isTime);

const isLocation = (value: unknown): boolean =>
  value === null ||
  (isRecord(value) &&
    typeof value.areaId === 'string' &&
    Number.isFinite(value.heading) &&
    Array.isArray(value.position) &&
    value.position.length === 3 &&
    value.position.every(Number.isFinite));

function upgrade(source: Record<string, unknown>): Record<string, unknown> {
  let raw = source;
  // La versione 1 non ricordava i posti visitati: si parte da quello in cui ci si trovava.
  if (raw.version === 1) {
    const area = isRecord(raw.location) ? raw.location.areaId : null;
    raw = { ...raw, version: 2, visited: typeof area === 'string' ? [area] : [] };
  }
  // La 2 non aveva date, scoperte, minigiochi e favori: ciò che era finito vale una volta, senza data.
  if (raw.version === 2 && isRecord(raw.activities)) {
    const activities = Object.entries(raw.activities).map(([id, item]) => [
      id,
      isRecord(item)
        ? { ...item, times: item.completed === true ? 1 : 0, firstAt: null, lastAt: null }
        : item,
    ]);
    raw = {
      ...raw,
      version: 3,
      activities: Object.fromEntries(activities),
      discoveries: {},
      minigames: {},
      favours: [],
      course: null,
    };
  }
  return raw;
}

/** Legge un salvataggio senza fidarsene. */
export function parseSave(source: unknown): Parsed {
  if (!isRecord(source) || typeof source.version !== 'number') return { status: 'corrupt' };
  const raw = upgrade(source);
  if (source.version > SAVE_VERSION) return { status: 'newer' };
  const valid =
    raw.version === SAVE_VERSION &&
    isRecord(raw.activities) &&
    Object.values(raw.activities).every(isActivity) &&
    isIds(raw.exploredObjects) &&
    isRecord(raw.discoveries) &&
    Object.values(raw.discoveries).every(Number.isFinite) &&
    isRecord(raw.minigames) &&
    Object.values(raw.minigames).every(isMinigame) &&
    isIds(raw.favours) &&
    (raw.course === null || typeof raw.course === 'string') &&
    Array.isArray(raw.visited) &&
    raw.visited.every((place) => typeof place === 'string') &&
    isLocation(raw.location) &&
    isRecord(raw.world) &&
    isRecord(raw.world.flags) &&
    Object.values(raw.world.flags).every((flag) => typeof flag === 'boolean') &&
    isRecord(raw.world.npcs);
  if (!valid) return { status: 'corrupt' };
  return {
    status: 'ok',
    state: {
      ...(raw as unknown as SaveState),
      // Arrivati dopo, senza cambiare versione: una partita di prima parte da vuoto e niente va perso.
      achievements: isRecord(raw.achievements)
        ? (Object.fromEntries(
            Object.entries(raw.achievements).filter(([, at]) => Number.isFinite(at)),
          ) as SaveState['achievements'])
        : {},
      welcomed: raw.welcomed === true,
      savedAt: Number(raw.savedAt) || 0,
      avatar: withDefaults(newSave().avatar, raw.avatar),
      settings: readSettings(raw.settings),
    },
  };
}

const request = <T>(source: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    source.onsuccess = () => resolve(source.result);
    source.onerror = () => reject(source.error);
  });

async function openDatabase(): Promise<IDBDatabase> {
  // Con i dati dei siti bloccati, già leggere `indexedDB` può dare errore.
  const opening = indexedDB.open(DATABASE, 1);
  opening.onupgradeneeded = () => opening.result.createObjectStore(STORE);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('IndexedDB non risponde')), 4000);
  });
  return Promise.race([request(opening), timeout]).finally(() => clearTimeout(timer));
}

const write = (database: IDBDatabase, work: (store: IDBObjectStore) => void): Promise<void> =>
  new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE, 'readwrite');
    transaction.oncomplete = () => resolve();
    transaction.onerror = transaction.onabort = () => reject(transaction.error);
    work(transaction.objectStore(STORE));
    // Senza aspettare altre richieste: così la scrittura arriva in fondo anche se la pagina si sta chiudendo.
    transaction.commit();
  });

export interface OpenedSave {
  session: SaveSession;
  /** Esiste una partita da continuare. */
  existing: boolean;
  /** Messaggio da mostrare, se qualcosa non va. */
  notice: TextKey | null;
}

/**
 * Apre il salvataggio. Se il browser lo impedisce, il gioco continua in memoria.
 * shortcut: con due schede aperte vale l'ultima che scrive; servirà un blocco se diventa un caso frequente.
 */
export async function openSave(onWriteError: () => void = () => {}): Promise<OpenedSave> {
  let database: IDBDatabase | null = null;
  let notice: TextKey | null = null;
  let state = newSave();
  let existing = false;
  try {
    database = await openDatabase();
    const raw: unknown = await request(database.transaction(STORE).objectStore(STORE).get('current'));
    if (raw !== undefined) {
      const parsed = parseSave(raw);
      if (parsed.status === 'ok') {
        state = parsed.state;
        existing = true;
      } else if (parsed.status === 'newer') {
        notice = 'save.newer';
        database.close();
        database = null;
      } else {
        notice = 'save.corrupt';
        await write(database, (store) => store.put(raw, 'backup'));
      }
    }
  } catch (error) {
    console.warn('Salvataggio non disponibile', error);
    notice = 'save.memory';
    database = null;
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  let warned = false;
  /** Dopo `restore` si aspetta la nuova partita: ciò che arriva da quella vecchia non conta più. */
  let sealed = false;
  const flush = async () => {
    if (timer === undefined) return;
    clearTimeout(timer);
    timer = undefined;
    if (!database) return;
    try {
      state.savedAt = Date.now();
      const copy = structuredClone(state);
      await write(database, (store) => store.put(copy, 'current'));
      warned = false;
    } catch (error) {
      console.warn('Scrittura del salvataggio non riuscita', error);
      if (!warned) onWriteError();
      warned = true;
    }
  };

  const session: SaveSession = {
    get state() {
      return state;
    },
    persistence: database ? 'device' : 'memory',
    update(change) {
      if (sealed) return;
      change(state);
      timer ??= setTimeout(() => void flush(), DELAY);
    },
    flush,
    async reset() {
      clearTimeout(timer);
      timer = undefined;
      state = { ...newSave(), settings: state.settings };
      if (database)
        await write(database, (store) => {
          store.clear();
          store.put(structuredClone(state), 'current');
        });
    },
    copy: () => JSON.stringify(state),
    async restore(copy) {
      if (!database) return 'memory';
      let raw: unknown;
      try {
        raw = JSON.parse(copy);
      } catch {
        return 'corrupt';
      }
      const parsed = parseSave(raw);
      if (parsed.status !== 'ok') return parsed.status;
      // Da subito: una scrittura della partita di adesso, arrivata dopo, coprirebbe la copia.
      clearTimeout(timer);
      timer = undefined;
      sealed = true;
      try {
        await write(database, (store) => store.put(parsed.state, 'current'));
      } catch (error) {
        console.warn('Copia non scritta', error);
        // Si continua con la partita di adesso, e si salva di nuovo.
        sealed = false;
        session.update(() => {});
        return 'memory';
      }
      state = parsed.state;
      return 'ok';
    },
  };
  return { session, existing, notice };
}
