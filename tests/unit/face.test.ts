import { AnimationMixer, SkinnedMesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { loadModel } from './glb';

const PEOPLE = [
  'avatar-female',
  'avatar-male',
  'npc-ada',
  'npc-amal',
  'npc-elio',
  'npc-lina',
  'npc-miro',
  'npc-nives',
  'npc-rocco',
  'npc-teo',
  'npc-tullio',
  'npc-vera',
];

/** La persona com'è nel gioco: per i personaggi il contenitore si chiama «npc-<id>». */
async function person(name: string) {
  const model = await loadModel(name);
  if (name.startsWith('npc-')) model.scene.name = name;
  const meshes: SkinnedMesh[] = [];
  model.scene.traverse((node) => {
    if (node instanceof SkinnedMesh && node.morphTargetDictionary) meshes.push(node);
  });
  return { ...model, meshes };
}

/** Di quanto una forma sposta, al massimo, il punto che si muove di più. */
function reach(meshes: SkinnedMesh[], shape: string): number {
  let most = 0;
  for (const mesh of meshes) {
    const move = mesh.geometry.morphAttributes.position![mesh.morphTargetDictionary![shape]!]!;
    for (let i = 0; i < move.count; i++)
      most = Math.max(most, new Vector3().fromBufferAttribute(move, i).length());
  }
  return most;
}

describe('il viso delle persone', () => {
  it.each(PEOPLE)('%s ha le forme della bocca e le espressioni', async (name) => {
    const { meshes } = await person(name);
    // Le forme devono muovere davvero: un file con gli spostamenti a zero si carica senza errori.
    expect(reach(meshes, 'mouth-open')).toBeGreaterThan(0.005);
    expect(reach(meshes, 'mouth-open')).toBeLessThan(0.01);
    expect(reach(meshes, 'smile')).toBeGreaterThan(0.002);
    for (const shape of ['bocca-tonda', 'bocca-stretta'])
      expect(reach(meshes, shape), shape).toBeGreaterThan(0.002);
    expect(reach(meshes, 'bocca-m'), 'bocca-m').toBeGreaterThan(0.001);
    for (const shape of ['bocca-giu', 'sopracciglia-su', 'sopracciglia-giu'])
      expect(reach(meshes, shape), shape).toBeGreaterThan(0.002);
  });

  it.each(PEOPLE)('%s muove la bocca mentre parla e la chiude quando tace', async (name) => {
    const { scene, animations, meshes } = await person(name);
    const mixer = new AnimationMixer(scene);
    const openness = (clipName: string) => {
      const clip = animations.find((item) => item.name === clipName)!;
      mixer.stopAllAction();
      const action = mixer.clipAction(clip).play();
      const seen: number[] = [];
      for (let frame = 0; frame < 24; frame++) {
        mixer.setTime((clip.duration * frame) / 24);
        for (const mesh of meshes)
          seen.push(mesh.morphTargetInfluences![mesh.morphTargetDictionary!['mouth-open']!]!);
      }
      action.stop();
      return Math.max(...seen);
    };
    expect(openness('talk')).toBeGreaterThan(0.5);
    expect(openness('idle')).toBe(0);
    if (animations.some((item) => item.name === 'sit'))
      expect(openness('sit-talk'), 'da seduti').toBeGreaterThan(0.5);
  });
});
