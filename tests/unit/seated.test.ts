import { AnimationMixer, Line3, SkinnedMesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { loadModel } from './glb';

const SEATED = [
  'npc-ada',
  'npc-amal',
  'npc-elio',
  'npc-lina',
  'npc-miro',
  'npc-teo',
  'npc-tullio',
  'npc-vera',
  'avatar-female',
  'avatar-male',
];
const HAND = /^(hand|thumb|index|middle|ring|pinky)/;

/** Quanto si avvicina al centro di una coscia il punto della mano che ci arriva più vicino. */
async function closest(name: string, clipName: string) {
  const { scene, animations } = await loadModel(name);
  const clip = animations.find((item) => item.name === clipName);
  if (!clip) return undefined;
  const meshes: SkinnedMesh[] = [];
  scene.traverse((node) => {
    if (node instanceof SkinnedMesh) meshes.push(node);
  });
  const mixer = new AnimationMixer(scene);
  mixer.clipAction(clip).play();
  const near = new Vector3();
  let least = Infinity;
  for (let frame = 0; frame < 6; frame++) {
    mixer.setTime((clip.duration * frame) / 6);
    scene.updateMatrixWorld(true);
    for (const mesh of meshes) {
      const bones = mesh.skeleton.bones;
      const at = (bone: string) =>
        bones.find((item) => item.name.replace(/[._]/g, '') === bone)!.getWorldPosition(new Vector3());
      const thighs = ['l', 'r'].map((side) => new Line3(at(`thigh${side}`), at(`calf${side}`)));
      const joint = mesh.geometry.getAttribute('skinIndex');
      const weight = mesh.geometry.getAttribute('skinWeight');
      for (let i = 0; i < joint.count; i++) {
        let hand = 0;
        for (let k = 0; k < 4; k++)
          if (HAND.test(bones[joint.getComponent(i, k)]!.name)) hand += weight.getComponent(i, k);
        if (hand < 0.9) continue;
        const point = mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld);
        for (const thigh of thighs)
          least = Math.min(least, thigh.closestPointToPoint(point, true, near).distanceTo(point));
      }
    }
  }
  return least;
}

describe('da seduti', () => {
  it.each(SEATED)('le mani di %s restano sopra le cosce, non dentro', async (person) => {
    for (const clip of ['sit', 'sit-talk']) {
      const least = await closest(person, clip);
      if (least !== undefined) expect(least, clip).toBeGreaterThan(0.055);
    }
  });
});
