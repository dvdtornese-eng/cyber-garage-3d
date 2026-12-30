import { AnimationMixer, SkinnedMesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { allowForPoses } from '../../src/animation/pose-bounds';
import { loadModel } from './glb';

describe('l’ingombro dei corpi animati', () => {
  it.each(['avatar-female', 'avatar-male', 'npc-ada', 'npc-tullio', 'byte'])(
    'tiene dentro %s in ogni posa, così niente sparisce da vicino',
    async (name) => {
      const { scene, animations } = await loadModel(name);
      allowForPoses(scene);
      const mixer = new AnimationMixer(scene);
      const vertex = new Vector3();
      for (const clip of animations) {
        mixer.stopAllAction();
        mixer.clipAction(clip).play();
        mixer.setTime(clip.duration / 2);
        scene.updateMatrixWorld(true);
        scene.traverse((node) => {
          if (!(node instanceof SkinnedMesh)) return;
          node.skeleton.update();
          const sphere = node.boundingSphere!;
          for (let i = 0; i < node.geometry.attributes.position!.count; i++) {
            node.getVertexPosition(i, vertex);
            expect(sphere.center.distanceTo(vertex), `${clip.name} ${node.name}`).toBeLessThanOrEqual(
              sphere.radius,
            );
          }
        });
      }
    },
  );
});
