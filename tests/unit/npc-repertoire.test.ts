import { AnimationMixer, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createCarriage } from '../../src/animation/carriage';
import { createGesturer, GESTURE_EASE, type GestureName } from '../../src/animation/gesture';
import { LINE_PAUSE } from '../../src/npc/logic/conversation';
import { content } from '../../src/content';
import { POSTS as CAMPUS_POSTS } from '../../src/content/npcs/campus';
import { POSTS as GARAGE_POSTS } from '../../src/content/npcs/garage';
import { MANNERS } from '../../src/npc/bearing';
import {
  GESTURE_SECONDS,
  JOY,
  MASCOT,
  SEATED,
  conduct,
  newMind,
  pick,
  repertoireFor,
  type Mind,
  type Mood,
  type Repertoire,
} from '../../src/npc/logic/repertoire';
import { RUSH, rushing, speakingSeconds } from '../../src/npc/logic/social';
import { loadModel } from './glb';

const STEP = 1 / 20;

/** I gesti che si vedono, uno per ogni volta che ne comincia uno. */
function watch(
  mind: Mind,
  set: Repertoire,
  moods: readonly (readonly [Mood | null, number])[],
  work: GestureName | null = null,
): GestureName[] {
  const seen: GestureName[] = [];
  let before: GestureName | null = null;
  for (const [mood, seconds] of moods)
    for (let t = 0; t < seconds; t += STEP) {
      let now: GestureName | null = null;
      if (mood) now = conduct(mind, mood, STEP, set[mood], work);
      else mind.mood = null;
      if (now && now !== before) seen.push(now);
      before = now;
    }
  return seen;
}

const repeated = (seen: readonly GestureName[]) => seen.filter((name, i) => name === seen[i - 1]);

describe('mai due volte di fila lo stesso gesto', () => {
  const people = Object.entries(MANNERS);
  const posts = [...CAMPUS_POSTS, ...GARAGE_POSTS];

  it('in cinque minuti da fermo, per ognuno', () => {
    people.forEach(([id, { habit }], i) => {
      const seen = watch(newMind(id), repertoireFor(habit, i), [['still', 300]]);
      expect(repeated(seen), id).toEqual([]);
      // Il vizio resta suo, e non è l'unica cosa che fa.
      expect(new Set(seen).size, id).toBeGreaterThanOrEqual(4);
      expect(seen, id).toContain(habit);
    });
  });

  it('al lavoro il gesto del posto si alterna ad altro, anche tornando dopo una camminata', () => {
    for (const { npc, gesture } of posts) {
      const mind = newMind(npc);
      const seen = watch(
        mind,
        repertoireFor('glasses', 0),
        [
          ['work', 45],
          [null, 5],
          ['work', 20],
          [null, 5],
          ['work', 45],
        ],
        gesture,
      );
      expect(repeated(seen), `${npc} ${gesture}`).toEqual([]);
      expect(seen.filter((name) => name === gesture).length, npc).toBeGreaterThan(2);
    }
  });

  it('passando da una cosa all’altra, da seduti e da mascotte', () => {
    for (const set of [repertoireFor('hips', 2), SEATED, MASCOT]) {
      const moods = Array.from({ length: 60 }, (_, i) => {
        const mood = (['still', 'speak', 'listen', null] as const)[(i * 7) % 4]!;
        return [mood, 1 + ((i * 13) % 9)] as const;
      });
      expect(repeated(watch(newMind('prova'), set, moods))).toEqual([]);
    }
  });

  it('chi parla e chi ascolta si muove entro pochi secondi', () => {
    const set = repertoireFor('wipe', 1);
    for (const mood of ['speak', 'listen'] as const)
      expect(watch(newMind(mood), set, [[mood, 4]]).length).toBeGreaterThan(0);
  });

  it('la gioia non si ripete, e due persone non fanno le stesse cose nello stesso momento', () => {
    const mind = newMind('ada');
    const joys = Array.from({ length: 20 }, () => pick(mind, JOY)!);
    expect(repeated(joys)).toEqual([]);
    const moods = [['still', 60]] as const;
    const set = repertoireFor('glasses', 0);
    expect(watch(newMind('ada'), set, moods)).not.toEqual(watch(newMind('teo'), set, moods));
  });
});

describe('chiacchiere e corse', () => {
  it('una battuta lunga dura di più, ma non all’infinito', () => {
    expect(speakingSeconds('Ciao.')).toBeLessThan(speakingSeconds('Ciao! '.repeat(10)));
    expect(speakingSeconds('a'.repeat(1000))).toBeLessThanOrEqual(9);
  });

  it('si bada a chi arriva di corsa, non a chi passeggia o se ne va', () => {
    // La persona è due metri avanti e mezzo metro di lato.
    expect(rushing(0.5, 2, 0, 4.8)).toBeCloseTo(0.5);
    expect(rushing(-0.5, 2, 0, 4.8)).toBeCloseTo(-0.5);
    expect(rushing(0.5, 2, 0, 2.2)).toBeNull();
    expect(rushing(0.5, 2, 0, -4.8)).toBeNull();
    expect(rushing(0, RUSH.within + 1, 0, 4.8)).toBeNull();
  });
});

describe('le mani nei gesti nuovi', () => {
  const talking: readonly GestureName[] = ['open', 'stress', 'point', 'shrug', 'weigh', 'clap'];
  const standing: readonly GestureName[] = [
    'glance',
    'neck',
    'straighten',
    'watch',
    'feet',
    'nod',
    'tilt',
    'agree',
    'interest',
    'cheer',
    'thumbs',
    'surprise',
  ];
  const people = [...new Set([...content.npcs.values()].map((npc) => npc.modelId))].filter(
    (id) => MANNERS[id],
  );

  it.each(people)('%s: non entrano nella testa né nel busto', async (id) => {
    const { scene, animations } = await loadModel(id);
    scene.updateMatrixWorld(true);
    const carriage = createCarriage(scene, MANNERS[id]!)!;
    const gesturer = createGesturer(scene)!;
    const at = (name: string) => scene.getObjectByName(name)!.getWorldPosition(new Vector3());
    for (const name of [...standing, ...talking]) {
      const mixer = new AnimationMixer(scene);
      const clip = talking.includes(name) ? 'talk' : 'idle';
      mixer.clipAction(animations.find((item) => item.name === clip)!).play();
      let closest = Infinity;
      for (let t = 0; t < GESTURE_SECONDS[name]; t += 0.05) {
        gesturer.restore();
        carriage.restore();
        mixer.update(0.05);
        carriage.apply(0, 0);
        gesturer.apply(0.05, name);
        scene.updateMatrixWorld(true);
        const eyes = at('eye_l').add(at('eye_r')).multiplyScalar(0.5);
        const pelvis = at('pelvis');
        const neck = at('neck_01');
        for (const side of ['l', 'r']) {
          const hand = at(`middle_01_${side}`);
          expect(hand.distanceTo(eyes), `${name}: mano ${side} in faccia`).toBeGreaterThan(0.2);
          if (hand.y < pelvis.y || hand.y > neck.y) continue;
          const up = (hand.y - pelvis.y) / (neck.y - pelvis.y);
          const off = Math.hypot(
            hand.x - pelvis.x - (neck.x - pelvis.x) * up,
            hand.z - pelvis.z - (neck.z - pelvis.z) * up,
          );
          expect(off, `${name}: mano ${side} nel busto`).toBeGreaterThan(0.1);
        }
        closest = Math.min(closest, at('middle_01_l').distanceTo(at('middle_01_r')));
      }
      // Battendo le mani si incontrano davvero.
      if (name === 'clap') expect(closest).toBeLessThan(0.12);
      gesturer.restore();
      for (let frame = 0; frame < 20; frame++) gesturer.apply(0.05, null);
      gesturer.restore();
      carriage.restore();
      mixer.stopAllAction();
    }
  });
});

describe('il cambio di turno', () => {
  it('chi passa la parola ha abbassato le mani prima che l’altro cominci', () => {
    expect(LINE_PAUSE).toBeGreaterThanOrEqual(0.5);
    expect(GESTURE_EASE).toBeLessThanOrEqual(LINE_PAUSE);
  });
});
