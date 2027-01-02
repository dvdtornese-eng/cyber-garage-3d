import { describe, expect, it } from 'vitest';
// Le prove degli sblocchi usano le regole vere, anche con lo sblocco acceso.
import { lockedContent as content } from '../../src/content';
import { newMinigame } from '../../src/contracts/minigame';
import { newSave, SUBJECTS, type ActivityProgress } from '../../src/contracts';
import { continueWith, diary, districts, favoursWon, opensAfter } from '../../src/ui/journal/model';

const done = (lastAt: number | null): ActivityProgress => ({
  activityVersion: 1,
  simulationVersion: 1,
  completed: true,
  times: 1,
  firstAt: lastAt,
  lastAt,
  completedModules: [],
  completionMode: {},
  current: null,
  checkpoint: null,
});

describe('Libretto', () => {
  it('in una partita nuova propone da dove cominciare e non mostra favori mai chiesti', () => {
    const save = newSave();
    expect(continueWith(save, content)?.item.target).toEqual({
      kind: 'explore',
      objectId: 'electronics-board',
    });
    const all = districts(save, content);
    expect(all).toHaveLength(SUBJECTS.length);
    expect(all.flatMap((district) => district.loose)).toEqual([]);
  });

  it('accende la finestra di ciò che è fatto e dice che cosa apre quelle chiuse', () => {
    const save = newSave();
    save.activities['led-circuit'] = done(1000);
    const electronics = districts(save, content)[0]!;
    expect(electronics.buildings[0]!.windows.map((item) => item.state)).toEqual(['open', 'done']);
    expect(opensAfter({ kind: 'activity', activityId: 'robot-arm' }, content)).toBe('led.title');
  });

  it('il diario va dal più recente, e ciò che non ha data sta in fondo', () => {
    const save = newSave();
    save.activities['led-circuit'] = done(null);
    save.activities['robot-arm'] = done(2000);
    save.activities['second-brain'] = done(3000);
    expect(diary(save, content).map((page) => page.activity.id)).toEqual([
      'second-brain',
      'robot-arm',
      'led-circuit',
    ]);
  });

  it('ciò che si sa fare continua la frase dopo «So»', () => {
    const texts = [...content.activities.values()].flatMap((activity) => activity.learnedKeys ?? []);
    expect(texts.filter((key) => !/^\p{Ll}/u.test(content.texts.get(key)!))).toEqual([]);
  });

  it('un favore chiuso con un gioco ha la sua riga nel Diario, solo se è stato chiesto', () => {
    const save = newSave();
    save.minigames['radio-tuner'] = { ...newMinigame(), reached: 1 };
    expect(favoursWon(save, content)).toEqual([]);
    save.favours = ['una-voce-nel-fruscio'];
    expect(favoursWon(save, content).map((favour) => favour.id)).toEqual(['una-voce-nel-fruscio']);
    save.minigames = {};
    expect(favoursWon(save, content)).toEqual([]);
  });
});
