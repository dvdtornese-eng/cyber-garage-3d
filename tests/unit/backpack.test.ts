import { AnimationMixer, SkinnedMesh, Vector3, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { loadModel } from './glb';

/** Il nodo del modello a cui appartiene una maglia. */
function part(mesh: Object3D): string {
  let node: Object3D | null = mesh;
  while (node && !/^(backpack|corpo|hair)/.test(node.name)) node = node.parent;
  return node?.name ?? '';
}

async function gaps(name: string) {
  const { scene, animations } = await loadModel(name);
  const meshes: SkinnedMesh[] = [];
  scene.traverse((node) => {
    if (node instanceof SkinnedMesh) meshes.push(node);
  });
  const mixer = new AnimationMixer(scene);
  /** Per ogni punto dello zaino, la distanza dal corpo in un istante del movimento. */
  return (clipName: string) => {
    const clip = animations.find((item) => item.name === clipName)!;
    mixer.stopAllAction();
    mixer.clipAction(clip).play();
    mixer.setTime(clip.duration * 0.25);
    scene.updateMatrixWorld(true);
    const pack: Vector3[] = [];
    const body: Vector3[] = [];
    for (const mesh of meshes) {
      const owner = part(mesh);
      if (owner.startsWith('hair')) continue;
      const count = mesh.geometry.getAttribute('position').count;
      for (let i = 0; i < count; i++)
        (owner === 'backpack' ? pack : body).push(
          mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld),
        );
    }
    return pack.map((point) =>
      Math.sqrt(body.reduce((least, other) => Math.min(least, point.distanceToSquared(other)), 1)),
    );
  };
}

describe('lo zaino', () => {
  it.each(['avatar-female', 'avatar-male'])(
    'di %s resta sulla schiena anche di corsa e accovacciato',
    async (name) => {
      const pose = await gaps(name);
      const still = pose('idle');
      for (const clip of ['run', 'jump-land', 'crouch-idle', 'crouch-walk']) {
        const lift = Math.max(...pose(clip).map((gap, i) => gap - still[i]!));
        expect(lift, clip).toBeLessThan(0.03);
      }
    },
  );
});
