import { BoxGeometry, Group, Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { createFace, LIPS_HOLD } from '../../src/npc/face';

const person = () => {
  const root = new Group();
  const skin = new Mesh(new BoxGeometry());
  skin.morphTargetDictionary = { 'mouth-open': 0, smile: 1, 'bocca-tonda': 2 };
  skin.morphTargetInfluences = [0, 0.3, 0];
  root.add(skin);
  return { root, weights: skin.morphTargetInfluences };
};
const shape = (open: number, round: number) => ({
  'mouth-open': open,
  'bocca-tonda': round,
  'bocca-stretta': 0,
  'bocca-m': 0,
});

describe('la bocca segue la voce', () => {
  it('prende le forme che la voce manda e non tocca il sorriso', () => {
    const { root, weights } = person();
    const face = createFace(root)!;
    face.say(shape(0, 0.8));
    // Il movimento del corpo, nel fotogramma dopo, la riaprirebbe a modo suo.
    weights[0] = 1;
    face.apply(0.05);
    expect(weights).toEqual([0, 0.3, 0.8]);
  });

  it('a voce finita resta chiusa per un attimo, poi torna al movimento del modello', () => {
    const { root, weights } = person();
    const face = createFace(root)!;
    face.say(shape(0.5, 0));
    face.say(shape(0, 0));
    weights[0] = 1;
    face.apply(LIPS_HOLD / 2);
    expect(weights[0]).toBe(0);
    face.apply(LIPS_HOLD);
    weights[0] = 0.6;
    face.apply(0.05);
    expect(weights[0]).toBe(0.6);
  });

  it('una voce che non parte non chiude la bocca', () => {
    const { root, weights } = person();
    const face = createFace(root)!;
    weights[0] = 0.6;
    face.say(shape(0, 0));
    expect(weights[0]).toBe(0.6);
  });

  it('un modello senza forme della bocca si salta', () => {
    expect(createFace(new Group())).toBeNull();
  });
});
