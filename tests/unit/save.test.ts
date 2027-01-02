import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { newSave } from '../../src/contracts';
import { openSave, parseSave } from '../../src/storage/save';

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

const put = (value: unknown) =>
  new Promise<void>((resolve, reject) => {
    const opening = indexedDB.open('cyber-garage', 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore('save');
    opening.onsuccess = () => {
      const transaction = opening.result.transaction('save', 'readwrite');
      transaction.objectStore('save').put(value, 'current');
      transaction.oncomplete = () => (opening.result.close(), resolve());
      transaction.onerror = () => reject(transaction.error);
    };
  });

describe('salvataggio', () => {
  it('scrive e rilegge', async () => {
    const first = await openSave();
    expect(first).toMatchObject({ existing: false, notice: null });
    first.session.update((draft) => {
      draft.exploredObjects.push('board');
      draft.world.flags['met-guide'] = true;
    });
    await first.session.flush();
    const second = await openSave();
    expect(second.existing).toBe(true);
    expect(second.session.state.exploredObjects).toEqual(['board']);
    expect(second.session.state.world.flags).toEqual({ 'met-guide': true });
  });

  it('azzera i progressi e tiene le impostazioni', async () => {
    const { session } = await openSave();
    session.update((draft) => {
      draft.exploredObjects.push('board');
      draft.settings.muted = true;
    });
    await session.reset();
    const { state } = (await openSave()).session;
    expect(state.exploredObjects).toEqual([]);
    expect(state.settings.muted).toBe(true);
  });

  it('con dati rovinati riparte e lo dice', async () => {
    await put({ version: 1, activities: 'x' });
    expect(await openSave()).toMatchObject({ existing: false, notice: 'save.corrupt' });
  });

  it('converte la versione 1 senza perdere niente', () => {
    const old: Record<string, unknown> = {
      ...newSave(),
      version: 1,
      exploredObjects: ['board'],
      location: { areaId: 'garage', position: [1, 0, 2], heading: 0 },
    };
    delete old.visited;
    expect(parseSave(old)).toMatchObject({
      status: 'ok',
      state: { version: 3, exploredObjects: ['board'], visited: ['garage'], location: { areaId: 'garage' } },
    });
  });

  it('una partita di prima riceve traguardi, accoglienza, tasti e volume delle voci', () => {
    const old = JSON.parse(JSON.stringify({ ...newSave(), exploredObjects: ['board'] }));
    for (const key of ['achievements', 'welcomed']) delete old[key];
    delete old.settings.keys;
    delete old.settings.volumes.voices;
    expect(parseSave(old)).toEqual({
      status: 'ok',
      state: { ...newSave(), exploredObjects: ['board'] },
    });
  });

  it('rilegge traguardi e tasti scelti, e lascia fuori ciò che non capisce', () => {
    const raw = JSON.parse(JSON.stringify(newSave()));
    raw.achievements = { 'first-light': 12, broken: 'ieri' };
    raw.welcomed = true;
    raw.settings.keys = { jump: 'KeyJ', run: 7, fly: 'KeyF' };
    expect(parseSave(raw)).toMatchObject({ status: 'ok', state: { welcomed: true } });
    const { state } = parseSave(raw) as { state: ReturnType<typeof newSave> };
    expect(state.achievements).toEqual({ 'first-light': 12 });
    expect(state.settings.keys).toEqual({ jump: 'KeyJ' });
  });

  it('converte la versione 2 senza perdere niente', () => {
    const activity = {
      activityVersion: 1,
      simulationVersion: 1,
      completedModules: ['conoscere'],
      completionMode: { 'conoscere/processore': 'demo' },
      current: null,
      checkpoint: { powered: true },
    };
    const { discoveries, minigames, favours, course, settings, ...rest } = newSave();
    expect([discoveries, minigames, favours, course]).toEqual([{}, {}, [], null]);
    const old = {
      ...rest,
      version: 2,
      savedAt: 1000,
      settings: { ...settings, muted: true, calm: undefined },
      activities: {
        'led-circuit': { ...activity, completed: true },
        'robot-arm': { ...activity, completed: false },
      },
      exploredObjects: ['electronics-board'],
      visited: ['campus', 'garage', 'garage/hangar'],
      location: { areaId: 'garage', position: [1, 0, 2], heading: 0.5 },
      world: { flags: { 'met-ada': true }, npcs: { ada: 3 } },
    };
    const parsed = parseSave(JSON.parse(JSON.stringify(old)));
    expect(parsed).toEqual({
      status: 'ok',
      state: {
        ...newSave(),
        ...JSON.parse(JSON.stringify(old)),
        version: 3,
        settings: { ...settings, muted: true, calm: false },
        activities: {
          'led-circuit': { ...activity, completed: true, times: 1, firstAt: null, lastAt: null },
          'robot-arm': { ...activity, completed: false, times: 0, firstAt: null, lastAt: null },
        },
      },
    });
  });

  it('una copia si riprende, e la partita di prima non la sporca', async () => {
    const first = (await openSave()).session;
    first.update((draft) => {
      draft.discoveries['under-the-table'] = 5;
      draft.minigames.blink = { reached: 1, best: [3], plays: 2 };
      draft.favours.push('guide-lamp');
    });
    const copy = first.copy();
    await first.reset();
    expect(await first.restore('{')).toBe('corrupt');
    expect(await first.restore(JSON.stringify({ ...newSave(), version: 99 }))).toBe('newer');
    const restoring = first.restore(copy);
    // Il gioco intanto va avanti: su un computer lento scrive mentre la copia si sta ancora salvando.
    first.update((draft) => draft.exploredObjects.push('board'));
    await first.flush();
    expect(await restoring).toBe('ok');
    first.update((draft) => draft.exploredObjects.push('board'));
    await first.flush();
    const { state } = (await openSave()).session;
    expect(state).toMatchObject({
      discoveries: { 'under-the-table': 5 },
      minigames: { blink: { reached: 1, best: [3], plays: 2 } },
      favours: ['guide-lamp'],
      exploredObjects: [],
    });
  });

  it('non tocca i dati di una versione più recente', async () => {
    await put({ ...newSave(), version: 99, future: true });
    const { session, notice } = await openSave();
    expect(notice).toBe('save.newer');
    expect(session.persistence).toBe('memory');
    session.update((draft) => draft.exploredObjects.push('board'));
    await session.flush();
    await session.reset();
    expect((await openSave()).notice).toBe('save.newer');
  });

  it('senza IndexedDB continua in memoria', async () => {
    vi.stubGlobal('indexedDB', undefined);
    const { session, notice } = await openSave();
    expect(notice).toBe('save.memory');
    session.update((draft) => draft.exploredObjects.push('board'));
    await session.flush();
    expect(session.state.exploredObjects).toEqual(['board']);
    vi.unstubAllGlobals();
  });

  it('corregge le impostazioni non valide senza perdere i progressi', () => {
    const raw = {
      ...newSave(),
      exploredObjects: ['board'],
      settings: { quality: 'ultra', uiScale: 90, volumes: { music: 7 } },
    };
    const parsed = parseSave(raw);
    expect(parsed).toMatchObject({
      status: 'ok',
      state: {
        exploredObjects: ['board'],
        settings: { quality: 'auto', uiScale: 1.5, volumes: { music: 1, effects: 0.8 } },
      },
    });
  });
});
