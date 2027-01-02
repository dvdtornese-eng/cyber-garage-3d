// A stanze aperte ogni persona si deve poter raggiungere: nel posto da cui parte («Portami lì») e in quelli
// dove va durante la giornata.
import { describe, expect, it } from 'vitest';
import { standingBy } from '../../src/app/places';
import { content } from '../../src/content';
import { createNavigator } from '../../src/navigation';

const people = [...content.areas.values()].flatMap((area) => area.npcIds.map((id) => [id, area] as const));

describe('le persone si raggiungono', () => {
  it.each(people)('%s: «Portami lì» ci porta', (id) => {
    expect(standingBy({ kind: 'talk', npcId: id }, content, () => true)).not.toBeNull();
  });

  it.each(people)('%s: ogni tappa della giornata è a portata di voce', (id, area) => {
    const npc = content.npcs.get(id)!;
    const navigator = createNavigator(area);
    const [fromX, , fromZ] = area.spawns.default.position;
    const places = [
      [npc.start.position[0], npc.start.position[2]] as const,
      ...npc.routine.flatMap((step) => (step.kind === 'walk' ? [[step.to[0], step.to[2]] as const] : [])),
    ];
    for (const [x, z] of places) {
      const end = navigator.findPath({ x: fromX, z: fromZ }, { x, z }).points.at(-1);
      expect(end && Math.hypot(x - end.x, z - end.z), `${x.toFixed(2)}, ${z.toFixed(2)}`).toBeLessThan(0.75);
    }
  });
});
