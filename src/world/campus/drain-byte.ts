// BYTE sulla canalina: compare a chi l'ha seguita da un capo all'altro, e saltella lì ad aspettare.

import { AnimationMixer, Box3, Group, Mesh, Vector3 } from 'three';
import type { GameContext, ModelScope } from '../../contracts';
import { layout } from '../../content/areas/campus';

export const DRAIN_BYTE = 'drain-byte';

export function buildDrainByte(world: Group, game: GameContext, models: ModelScope) {
  const [x, z] = layout.secrets.drainByte;
  const spot = new Group();
  spot.name = DRAIN_BYTE;
  spot.position.set(x, 0, z);
  spot.visible = false;
  world.add(spot);
  let asked = false;
  let mixer: AnimationMixer | null = null;
  let time = 0;

  // Il modello si chiede solo quando serve: chi non ha trovato la canalina non lo paga.
  function arrive(): void {
    asked = true;
    void models.load('byte').then(({ root, animations }) => {
      const size = new Box3().setFromObject(root).getSize(new Vector3());
      root.scale.multiplyScalar(0.7 / Math.max(0.01, size.y));
      // Guarda verso il viale, di tre quarti.
      root.rotation.y = -0.6;
      root.traverse((node) => {
        if (node instanceof Mesh) node.castShadow = true;
      });
      spot.add(root);
      spot.visible = true;
      const cheer = animations.find((clip) => clip.name === 'cheer');
      if (cheer) {
        mixer = new AnimationMixer(root);
        mixer.clipAction(cheer).play();
      }
    });
  }

  return {
    update(delta: number): void {
      if (!asked && 'la-canalina' in game.save.state.discoveries) arrive();
      if (!spot.visible || game.reducedMotion) return;
      time += delta;
      spot.position.y = Math.max(0, Math.sin(time * 5)) * 0.16;
      mixer?.update(delta);
    },
    dispose(): void {
      mixer?.stopAllAction();
      // Il modello è in memoria condivisa: lo libera chi l'ha prestato.
      world.remove(spot);
    },
  };
}
