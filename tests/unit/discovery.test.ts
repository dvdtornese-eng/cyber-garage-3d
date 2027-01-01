import { describe, expect, it } from 'vitest';
import { newSave } from '../../src/contracts/save';
import { content } from '../../src/content';
import texts from '../../src/content/texts/it/ui';
import { isKnown, lockedPlaces, missing, requirementText, zoneAt, ZONES } from '../../src/ui/discovery';

const t = (key: string, values: Record<string, string | number> = {}) =>
  Object.entries(values).reduce(
    (text, [name, value]) => text.replace(`{${name}}`, String(value)),
    content.texts.get(key) ?? key,
  );

describe('scoperta della mappa', () => {
  it('le zone coprono tutta l’area, senza buchi, e hanno un nome', () => {
    for (const [areaId, zones] of Object.entries(ZONES)) {
      const { min, max } = content.areas.get(areaId)!.bounds;
      for (let x = min[0]; x <= max[0]; x++)
        for (let z = min[1]; z <= max[1]; z++) expect(zoneAt(zones, x, z), `${x},${z}`).not.toBeNull();
      for (const zone of zones) expect(texts, zone.id).toHaveProperty([zone.nameKey]);
    }
  });

  it('un salvataggio di prima si legge senza perdere nulla', () => {
    const save = newSave();
    save.visited = ['campus', 'garage', 'garage/hangar'];
    expect(isKnown(save, 'garage', 'hangar')).toBe(true);
    expect(isKnown(save, 'campus', 'viale')).toBe(false);
    expect(save.visited).toHaveLength(3);
  });

  it('dice che cosa serve per aprire, e si accorge di quando si apre', () => {
    const save = newSave();
    const requires = [{ kind: 'activity-completed', activityId: 'led-circuit' }] as const;
    const [need] = missing(requires, save, content);
    const title = t(content.activities.get('led-circuit')!.titleKey);
    expect(requirementText(need!, content, t)).toBe(`Si apre completando «${title}»`);
    expect(requirementText({ kind: 'flag', flag: 'x' }, content, t)).toBe('Si apre più avanti');

    const garage = content.areas.get('garage')!;
    const closed = { ...garage, rooms: garage.rooms!.map((room) => ({ ...room, requires })) };
    expect(lockedPlaces([closed], save, content).size).toBe(closed.rooms.length);
    save.activities['led-circuit'] = { completed: true } as never;
    expect(lockedPlaces([closed], save, content).size).toBe(0);
  });
});
