// BYTE sul tavolo, con i quattro pulsanti luminosi davanti: guarda quello che si accende e alla fine esulta.

import * as THREE from 'three';
import type { ShellContext } from '../shell/types';
import { createStage, painted } from '../shell/stage';
import { SIGNALS } from './logic';
import { ICONS } from './view';

/** Dove sta ogni lato: su, destra, giù, sinistra, come le frecce. */
const PLACES = [
  new THREE.Vector3(0, 0, 0.12),
  new THREE.Vector3(0.82, 0, 0.55),
  new THREE.Vector3(0, 0, 0.98),
  new THREE.Vector3(-0.82, 0, 0.55),
] as const;
const HEIGHT = 1.35;
const AMBER = new THREE.Color('#ffae2e');

const face = (signal: number) =>
  painted(128, 128, (c) => {
    c.fillStyle = '#f4ead2';
    c.fillRect(0, 0, 128, 128);
    c.translate(16, 16);
    c.scale(2, 2);
    c.strokeStyle = '#241c10';
    c.lineWidth = 3.4;
    c.lineCap = c.lineJoin = 'round';
    c.stroke(new Path2D(ICONS[SIGNALS[signal]!]));
  });

export function createByteScene(
  context: Pick<ShellContext, 'environment' | 'models' | 'reducedMotion' | 'quality'>,
) {
  const stage = createStage(context);
  const { camera, scene, mesh, standard, keep } = stage;
  // Un poco più indietro e più alta: le antenne di BYTE stanno sotto il cartellino del livello.
  camera.position.set(0, 2.45, 5);
  camera.lookAt(0, 0.72, 0.15);

  const base = standard('#26221d', 0.35, 0.7);
  const ring = standard('#fa9f0b', 0.4, 0.2);
  const caps = SIGNALS.map((_, signal) => {
    const group = new THREE.Group();
    group.position.copy(PLACES[signal]!);
    scene.add(group);
    mesh(new THREE.CylinderGeometry(0.25, 0.27, 0.07, 32), base, [0, 0.035, 0], group);
    mesh(new THREE.TorusGeometry(0.215, 0.018, 8, 32), ring, [0, 0.072, 0], group).rotation.x = Math.PI / 2;
    const side = standard('#d9ceb4', 0.35);
    const icon = keep(face(signal));
    // La luce passa dal disegno: il tasto si accende e l'icona resta scura.
    const top = keep(new THREE.MeshStandardMaterial({ map: icon, emissiveMap: icon, roughness: 0.75 }));
    top.emissive.copy(AMBER);
    top.emissiveIntensity = 0;
    const cap = mesh(new THREE.CylinderGeometry(0.18, 0.195, 0.1, 32), side, [0, 0.12, 0], group);
    cap.material = [side, top, side];
    // L'icona si legge dritta da chi guarda.
    cap.rotation.y = Math.PI / 2;
    return { group, cap, top, side };
  });

  // Una sola luce che si sposta: il numero delle luci non cambia mai.
  const glow = new THREE.PointLight(AMBER, 0, 2.2, 1.6);
  scene.add(glow);

  let mixer: THREE.AnimationMixer | null = null;
  let head: THREE.Object3D | null = null;
  const actions = new Map<string, THREE.AnimationAction>();
  let playing: THREE.AnimationAction | null = null;
  let gone = false;
  /** Il lato acceso, per girare la testa; -1 = guarda avanti. */
  let watched = -1;
  let turn = 0;
  let nod = 0;
  const targets = PLACES.map((_, side) => side);

  function act(name: string, once = false): void {
    const action = actions.get(name);
    if (!action || action === playing) return;
    action.reset();
    action.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    action.clampWhenFinished = once;
    if (playing) action.crossFadeFrom(playing, 0.25, false);
    action.play();
    playing = action;
  }

  void context.models.load('byte').then(({ root, animations }) => {
    if (gone) return;
    const size = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
    root.scale.multiplyScalar(HEIGHT / (size.y || 1));
    root.position.set(0, 0, -0.55);
    root.traverse((node) => {
      node.castShadow = true;
    });
    scene.add(root);
    head = root.getObjectByName('head') ?? null;
    mixer = new THREE.AnimationMixer(root);
    for (const clip of animations) actions.set(clip.name, mixer.clipAction(clip));
    act('idle');
    mixer.update(0);
    mixer.addEventListener('finished', () => act('idle'));
  });

  return {
    scene,
    camera,
    light(signal: number, on: boolean): void {
      const button = caps[signal]!;
      button.top.color.set(on ? '#ffb02e' : '#ffffff');
      button.top.emissiveIntensity = on ? 0.28 : 0;
      button.side.emissive.copy(AMBER);
      button.side.emissiveIntensity = on ? 0.65 : 0;
      button.cap.position.y = on ? 0.095 : 0.12;
      watched = on ? targets[signal]! : -1;
      glow.intensity = on ? 0.6 : 0;
      if (on) glow.position.copy(PLACES[watched]!).setY(0.75);
    },
    /** Due pulsanti si scambiano di posto: si vede mentre vanno. */
    swap(a: number, b: number): void {
      [targets[a], targets[b]] = [targets[b]!, targets[a]!];
    },
    cheer(): void {
      act('cheer', true);
    },
    update(delta: number): void {
      const ease = context.reducedMotion ? 1 : 1 - Math.exp(-delta * 7);
      for (let i = 0; i < caps.length; i++) caps[i]!.group.position.lerp(PLACES[targets[i]!]!, ease);
      mixer?.update(delta);
      if (!head) return;
      const side = watched < 0 ? null : PLACES[watched]!;
      turn += ((side ? side.x * 0.55 : 0) - turn) * ease;
      nod += ((side ? 0.22 + side.z * 0.12 : 0.08) - nod) * ease;
      head.rotateY(turn);
      head.rotateX(nod);
    },
    /** Dove cade sullo schermo il pulsante di un lato, in punti della finestra rispetto alla tela. */
    spot(side: number, width: number, height: number, into: THREE.Vector3): THREE.Vector3 {
      camera.updateMatrixWorld();
      into.copy(PLACES[side]!).setY(0.18).project(camera);
      return into.set((into.x * 0.5 + 0.5) * width, (0.5 - into.y * 0.5) * height, 0);
    },
    dispose(): void {
      gone = true;
      mixer?.stopAllAction();
      stage.dispose();
    },
  };
}
