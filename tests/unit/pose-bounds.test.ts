import { readFileSync } from 'node:fs';
import { AnimationMixer, SkinnedMesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { allowForPoses } from '../../src/animation/pose-bounds';

describe('l’ingombro dei corpi animati', () => {
  it.each(['avatar-female', 'avatar-male', 'npc-ada', 'npc-tullio', 'byte'])(
    'tiene dentro %s in ogni posa, così niente sparisce da vicino',
    async (name) => {
      const file = readFileSync(`src/assets/models/${name}.glb`);
      const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
      const { scene, animations } = await new GLTFLoader().parseAsync(bytes, '');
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
