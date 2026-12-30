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
      state: { version: 2, exploredObjects: ['board'], visited: ['garage'], location: { areaId: 'garage' } },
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
