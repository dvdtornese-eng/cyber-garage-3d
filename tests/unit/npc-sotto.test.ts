// Le giornate di Vera ed Elio: nel loro giro passano dalle postazioni e si ritrovano nel Nodo.
import { describe, expect, it } from 'vitest';
import { joinRooms } from '../../src/content/join-rooms';
import { content } from '../../src/content';
import base from '../../src/content/areas/garage-sotto';
import energia from '../../src/content/rooms/garage-sotto-energia';
import indagini from '../../src/content/rooms/garage-sotto-indagini';
import nodo from '../../src/content/rooms/garage-sotto-nodo';
import radio from '../../src/content/rooms/garage-sotto-radio';
import server from '../../src/content/rooms/garage-sotto-server';
import sicurezza from '../../src/content/rooms/garage-sotto-sicurezza';
import virtuale from '../../src/content/rooms/garage-sotto-virtuale';
import { CARRIES, POSTS as STORY_POSTS } from '../../src/content/npcs/sotto';
import { POSTS as GUIDE_POSTS } from '../../src/content/npcs/guide';
import { createNavigator } from '../../src/navigation';
import { advance, createWalker } from '../../src/npc/logic/routine';

// Tutte le stanze del piano, anche quelle non ancora aperte: le giornate devono reggere quando si apriranno.
const area = joinRooms(base, [nodo, sicurezza, indagini, server, radio, energia, virtuale]);
const navigator = createNavigator(area);
const plan = (from: { x: number; z: number }, to: { x: number; z: number }) =>
  navigator.findPath(from, to).points;

function day(id: string) {
  const npc = content.npcs.get(id)!;
  const walker = createWalker(npc, plan);
  return { npc, walker };
}

describe('il piano sotto', () => {
  it.each(['vera', 'elio', 'irene', 'nives-energia', 'amal-virtuale', 'tullio-radio'])(
    '%s vive nella sua stanza e lavora a ogni suo posto',
    (id) => {
      const { npc, walker } = day(id);
      const left = new Set([...STORY_POSTS, ...GUIDE_POSTS].filter((post) => post.npc === id));
      for (let i = 0; i < 3000 && left.size > 0; i++) {
        advance(walker, npc.routine, 0.1, plan);
        for (const post of left)
          if (walker.animation !== 'walk' && Math.hypot(walker.x - post.at[0], walker.z - post.at[2]) < 0.3)
            left.delete(post);
      }
      expect([...left].map((post) => post.at)).toEqual([]);
    },
  );

  it('si incrociano nel Nodo, e il giro dopo ancora', () => {
    const vera = day('vera');
    const elio = day('elio');
    const meetings: number[] = [];
    let together = 0;
    for (let i = 0; i < 6000; i++) {
      advance(vera.walker, vera.npc.routine, 0.1, plan);
      advance(elio.walker, elio.npc.routine, 0.1, plan);
      const near =
        vera.walker.animation !== 'walk' &&
        elio.walker.animation !== 'walk' &&
        Math.hypot(vera.walker.x - elio.walker.x, vera.walker.z - elio.walker.z) <= 2;
      together = near ? together + 0.1 : 0;
      if (together > 8 && together <= 8.1) meetings.push(i / 10);
    }
    // In dieci minuti almeno tre incontri abbastanza lunghi per dirsi qualcosa.
    expect(meetings.length, meetings.join()).toBeGreaterThanOrEqual(3);
  });

  it('Elio porta il foglio fino alla bacheca, che è una tappa del suo giro', () => {
    for (const { npc, to } of CARRIES)
      expect(content.npcs.get(npc)!.routine).toContainEqual({ kind: 'walk', to });
  });
});
