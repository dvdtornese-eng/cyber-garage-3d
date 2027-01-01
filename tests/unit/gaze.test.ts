import { AnimationMixer, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createGaze } from '../../src/npc/gaze';
import { loadModel } from './glb';

describe('lo sguardo di chi parla', () => {
  it('testa e occhi vanno verso chi ascolta, e poi tutto torna come prima', async () => {
    const { scene, animations } = await loadModel('npc-ada');
    scene.updateMatrixWorld(true);
    const head = scene.getObjectByName('head')!;
    const eye = scene.getObjectByName('eye_l')!;
    const front = (bone: typeof head) => {
      const axis = new Vector3(0, 0, 1).applyQuaternion(bone.getWorldQuaternion(new Quaternion()).invert());
      return () => axis.clone().applyQuaternion(bone.getWorldQuaternion(new Quaternion()));
    };
    const [face, look] = [front(head), front(eye)];
    const gaze = createGaze(scene)!;
    const mixer = new AnimationMixer(scene);
    mixer.clipAction(animations.find((clip) => clip.name === 'talk')!).play();
    // Di tre quarti, come la camera del dialogo.
    const listener = new Vector3(1.2, 1.5, 1.2);
    const toward = (bone: typeof head) =>
      listener.clone().sub(bone.getWorldPosition(new Vector3())).normalize();
    const frame = (target: Vector3 | null, delta = 0.05) => {
      gaze.restore();
      mixer.update(delta);
      gaze.apply(delta, target);
      scene.updateMatrixWorld(true);
    };

    for (let i = 0; i < 30; i++) frame(listener);
    expect(face().angleTo(toward(head))).toBeLessThan(0.12);
    expect(look().angleTo(toward(eye))).toBeLessThan(0.12);

    for (let i = 0; i < 10; i++) frame(null);
    const after = head.quaternion.clone();
    gaze.restore();
    mixer.update(0);
    expect(head.quaternion.angleTo(after)).toBeLessThan(1e-2);
  });

  it('chi è alle spalle non fa girare il collo oltre il possibile', async () => {
    const { scene } = await loadModel('npc-ada');
    scene.updateMatrixWorld(true);
    const head = scene.getObjectByName('head')!;
    const rest = head.getWorldQuaternion(new Quaternion());
    const gaze = createGaze(scene)!;
    gaze.apply(2, new Vector3(0.1, 1.5, -2));
    scene.updateMatrixWorld(true);
    expect(head.getWorldQuaternion(new Quaternion()).angleTo(rest)).toBeLessThan(1.4);
    gaze.restore();
    scene.updateMatrixWorld(true);
    expect(head.getWorldQuaternion(new Quaternion()).angleTo(rest)).toBeLessThan(1e-2);
  });

  it('chi gira dietro le spalle non fa scattare la testa: si segue piano e poi si lascia', async () => {
    const { scene } = await loadModel('npc-ada');
    scene.updateMatrixWorld(true);
    const head = scene.getObjectByName('head')!;
    const rest = head.getWorldQuaternion(new Quaternion());
    const gaze = createGaze(scene)!;
    let before = rest.clone();
    let most = 0;
    // Un giro intero attorno alla persona, in quattro secondi.
    for (let i = 0; i <= 80; i++) {
      const at = (i / 80) * Math.PI * 2;
      gaze.restore();
      gaze.apply(0.05, new Vector3(Math.sin(at) * 2, 1.5, Math.cos(at) * 2));
      scene.updateMatrixWorld(true);
      const now = head.getWorldQuaternion(new Quaternion());
      if (i > 10) most = Math.max(most, now.angleTo(before));
      before = now;
    }
    expect(most).toBeLessThan(0.3);
  });
});
