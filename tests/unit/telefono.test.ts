import { describe, expect, it } from 'vitest';
import type { TextKey } from '../../src/contracts/common';
import { content } from '../../src/content';
import { liftPrompt } from '../../src/ui/floor';
import { touchKey, touchRoom } from '../../src/ui/telefono';

describe('il telefono', () => {
  it('sul telefono il cartellino dice di toccare, sul computer resta «Premi E»', () => {
    expect(touchKey('ui.prompt.talk', true)).toBe('telefono.tocca.talk');
    expect(touchKey('ui.prompt.talk', false)).toBe('ui.prompt.talk');
    expect(touchKey('ui.prompt.locked', true)).toBe('ui.prompt.locked');
  });

  it('le scritte del tasto M diventano un tocco, sul computer restano com’erano', () => {
    expect(touchKey('ui.map.open', true)).toBe('telefono.map.open');
    expect(touchKey('ui.overview.hint', true)).toBe('telefono.overview.hint');
    expect(touchKey('ui.map.open', false)).toBe('ui.map.open');
  });

  it('ogni scritta del telefono esiste nei testi, e nessuna parla di tasti o del mouse', () => {
    const keys = [
      'ui.prompt.hint',
      'ui.prompt.again',
      'ui.prompt.play',
      'ui.prompt.talk',
      'ui.map.open',
      'ui.map.close',
      'ui.overview.open',
      'ui.overview.hint',
      'ui.overview.back',
    ];
    for (const key of keys) {
      const text = content.texts.get(touchKey(key as TextKey, true));
      expect(text, key).toBeTruthy();
      expect(text, key).not.toMatch(/\(M\)|tasto|Clicca|rotella|Premi/);
    }
    expect(content.texts.get('telefono.turn')).toBeTruthy();
  });

  it('sulla mappa dall’alto il telefono usa i nomi corti delle stanze, il computer quelli interi', () => {
    for (const key of ['room.garage.electronics', 'room.garage.ideas', 'room.garage.break']) {
      const short = touchRoom(key, true);
      expect(short, key).toBe(`telefono.${key}`);
      expect(content.texts.get(short), key).toBeTruthy();
      expect(touchRoom(key, false), key).toBe(key);
    }
    expect(touchRoom('area.garage', true)).toBe('area.garage');
  });

  it('ogni stanza scritta, anche quelle che aspettano il modello, ha il suo nome corto', () => {
    const files = import.meta.glob<{ default: { nameKey: string } }>('../../src/content/rooms/*.ts', {
      eager: true,
    });
    for (const { default: room } of Object.values(files))
      expect(content.texts.get(touchRoom(room.nameKey, true)), room.nameKey).toBeTruthy();
    expect(Object.keys(files).length).toBeGreaterThanOrEqual(15);
  });

  it('l’ascensore dice se si scende o si sale', () => {
    const travel = (labelKey: string) =>
      liftPrompt({ actions: [{ labelKey, kind: 'travel', areaId: 'garage', spawnId: 'default' }] });
    expect(content.texts.get(travel('action.down')!)).toBe('Premi E per scendere');
    expect(content.texts.get(travel('action.up')!)).toBe('Premi E per salire');
    expect(travel('action.leave')).toBeNull();
  });
});
