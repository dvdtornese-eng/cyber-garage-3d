import { describe, expect, it } from 'vitest';
import { Box3, Vector3 } from 'three';
import {
  createForgottenBag,
  createHook,
  createLampModels,
  type Prop,
} from '../../src/activities/decide/props';

/** L'ingombro di ciò che si vede. */
function seen(prop: Prop): Box3 {
  prop.group.updateMatrixWorld(true);
  const box = new Box3();
  prop.group.traverseVisible((node) => box.expandByObject(node));
  return box;
}
const places = (prop: Prop) => {
  prop.group.updateMatrixWorld(true);
  const out: number[] = [];
  prop.group.traverse((node) =>
    out.push(...node.getWorldPosition(new Vector3()).toArray(), ...node.quaternion.toArray()),
  );
  return out.map((v) => Math.round(v * 1000));
};

const cases = [
  ['porta-niente', createHook, ['cap', 'can', 'tools']],
  ['lampione', createLampModels, ['tall', 'wide', 'thin']],
  ['zaino', createForgottenBag, ['ada', 'lina', 'rocco']],
] as const;

describe('le cose sul banco di «Decidi»', () => {
  for (const [name, create, choices] of cases)
    it(`${name}: reagisce a ogni scelta, sta sul banco e non finisce nello schermo`, () => {
      for (const choice of choices) {
        const prop = create('low');
        prop.pose('start', 1, 1, '');
        const start = places(prop);
        prop.pose(choice, 0.6, 1, '');
        expect(places(prop), `${choice} si muove`).not.toEqual(start);
        prop.pose(choice, 1, 1, '');
        const box = seen(prop);
        expect(box.min.y, choice).toBeGreaterThan(-0.15);
        expect(box.max.y, choice).toBeLessThan(2.6);
        expect(box.min.x, choice).toBeGreaterThan(-2.8);
        // Lo schermo comincia a x 0,25 ed è profondo fino a z 0,4: ciò che lo oltrepassa gli sta davanti.
        if (box.max.x > 0.3) expect(box.max.z, choice).toBeGreaterThan(0.6);
      }
    });
});
