import type {
  AchievementDefinition,
  ActivityDefinition,
  AreaDefinition,
  CourseDefinition,
  DialogueDefinition,
  DiscoveryDefinition,
  ExplorableObject,
  FavourDefinition,
  GameContent,
  Id,
  MinigameDefinition,
  ModelDefinition,
  NpcDefinition,
  RoomDefinition,
  SkillDefinition,
  Simulation,
  SoundDefinition,
} from '../contracts';
import { joinRooms } from './join-rooms';
import { isReady } from './ready-rooms';
import { OPEN_ALL_CONTENT, unlockedContent } from './unlock';

type Files<T> = Record<string, T | readonly T[]>;

/** Un file per contenuto: aggiungerne uno non richiede di modificare questo elenco. */
const found = {
  areas: import.meta.glob('./areas/*.ts', { eager: true, import: 'default' }) as Files<AreaDefinition>,
  rooms: import.meta.glob('./rooms/*.ts', { eager: true, import: 'default' }) as Files<RoomDefinition>,
  objects: import.meta.glob('./objects/*.ts', { eager: true, import: 'default' }) as Files<ExplorableObject>,
  activities: import.meta.glob('./activities/*.ts', {
    eager: true,
    import: 'default',
  }) as Files<ActivityDefinition>,
  courses: import.meta.glob('./courses/*.ts', { eager: true, import: 'default' }) as Files<CourseDefinition>,
  skills: import.meta.glob('./skills/*.ts', { eager: true, import: 'default' }) as Files<SkillDefinition>,
  favours: import.meta.glob('./favours/*.ts', { eager: true, import: 'default' }) as Files<FavourDefinition>,
  discoveries: import.meta.glob('./discoveries/*.ts', {
    eager: true,
    import: 'default',
  }) as Files<DiscoveryDefinition>,
  minigames: import.meta.glob('./minigames/*.ts', {
    eager: true,
    import: 'default',
  }) as Files<MinigameDefinition>,
  achievements: import.meta.glob('./achievements/*.ts', {
    eager: true,
    import: 'default',
  }) as Files<AchievementDefinition>,
  simulations: import.meta.glob('../simulation/*/index.ts', {
    eager: true,
    import: 'default',
  }) as Files<Simulation>,
  npcs: import.meta.glob('./npcs/*.ts', { eager: true, import: 'default' }) as Files<NpcDefinition>,
  dialogues: import.meta.glob('./dialogues/*.ts', {
    eager: true,
    import: 'default',
  }) as Files<DialogueDefinition>,
  models: import.meta.glob('./models/*.ts', { eager: true, import: 'default' }) as Files<ModelDefinition>,
  sounds: import.meta.glob('./sounds/*.ts', { eager: true, import: 'default' }) as Files<SoundDefinition>,
};

const texts = import.meta.glob('./texts/it/*.ts', { eager: true, import: 'default' }) as Record<
  string,
  Record<string, string>
>;

export function byId<T extends { id: Id }>(source: Files<T>): ReadonlyMap<Id, T> {
  const result = new Map<Id, T>();
  for (const [file, value] of Object.entries(source)) {
    for (const item of [value].flat() as T[]) {
      if (result.has(item.id)) throw new Error(`Contenuto doppio «${item.id}» in ${file}`);
      result.set(item.id, item);
    }
  }
  return result;
}

export function mergeTexts(source: Record<string, Record<string, string>>): ReadonlyMap<string, string> {
  const result = new Map<string, string>();
  for (const [file, entries] of Object.entries(source)) {
    for (const [key, text] of Object.entries(entries)) {
      if (result.has(key)) throw new Error(`Testo doppio «${key}» in ${file}`);
      result.set(key, text);
    }
  }
  return result;
}

/** Il gioco con le regole scelte: con `open` a true gli sblocchi sono tolti (vedi `unlock.ts`). */
export function buildContent(open: boolean): GameContent {
  const files = unlockedContent(found, open);
  // Ordinate per nome del file: la pianta è la stessa a ogni avvio.
  const rooms = (Object.values(files.rooms).flat() as RoomDefinition[]).filter(isReady);
  return {
    areas: new Map(
      [...byId(files.areas)].map(([id, area]) => [
        id,
        joinRooms(
          area,
          rooms.filter((room) => room.areaId === id),
        ),
      ]),
    ),
    objects: byId(files.objects),
    activities: byId(files.activities),
    courses: byId(files.courses),
    skills: byId(files.skills),
    favours: byId(files.favours),
    discoveries: byId(files.discoveries),
    minigames: byId(files.minigames),
    achievements: byId(files.achievements),
    simulations: byId(files.simulations),
    npcs: byId(files.npcs),
    dialogues: byId(files.dialogues),
    models: byId(files.models),
    sounds: byId(files.sounds),
    texts: mergeTexts(texts),
  };
}

/** Il gioco come appare oggi: tutto sbloccato finché l'interruttore è acceso. */
export const content: GameContent = buildContent(OPEN_ALL_CONTENT);

/** Il gioco con le regole di sblocco vere, anche con l'interruttore acceso: per le prove che le controllano. */
export const lockedContent: GameContent = buildContent(false);
