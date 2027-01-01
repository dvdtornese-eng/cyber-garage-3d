// La plancia delle reti vista da chi sta di guardia: il nastro, la porta di luce e il pacchetto che bussa.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import lightUrl from '../../assets/rooms/network-light.webp?url';
import light from '../../assets/rooms/network-light.json';
import { DESKS } from '../../content/rooms/garage-network';
import { addRoom } from '../shell/room';
import { createStage, keepWidth, painted } from '../shell/stage';
import type { ShellContext } from '../shell/types';

/** Dove il pacchetto aspetta, e da dove arriva e se ne va. */
const WAIT = -0.25;
const FAR = 2.4;
const DOOR = 0.3;
const BELT = 0.82;
const Z = -0.25;

/** Una mappa di nodi e fili, per gli schermi. */
const network = (width: number, height: number) =>
  painted(width, height, (c) => {
    c.fillStyle = '#07130f';
    c.fillRect(0, 0, width, height);
    const at = (i: number) =>
      [
        ((i * 0.381) % 1) * width * 0.9 + width * 0.05,
        ((i * 0.727) % 1) * height * 0.8 + height * 0.1,
      ] as const;
    c.strokeStyle = '#2f6b4d';
    c.lineWidth = 3;
    for (let i = 1; i < 16; i++) {
      c.beginPath();
      c.moveTo(...at(i));
      c.lineTo(...at(Math.floor(i / 2)));
      c.stroke();
    }
    c.fillStyle = '#b8ff3a';
    for (let i = 0; i < 16; i++) {
      const [x, y] = at(i);
      c.fillRect(x - 5, y - 5, 10, 10);
    }
  });

export function createKnockScene(context: Pick<ShellContext, 'environment' | 'models' | 'quality'>) {
  const stage = createStage(context, true);
  const { scene, camera, mesh, standard, keep } = stage;
  camera.position.set(0, 2.25, 3.9);
  camera.lookAt(0, 1.05, -0.9);
  camera.near = 2.4;
  camera.updateProjectionMatrix();
  keepWidth(scene, camera);
  // La stanza è spostata: il centro della plancia sta in x = 0.
  const removeRoom = addRoom(scene, context.models, {
    model: 'room-network',
    light: lightUrl,
    scale: light.scala,
    at: [-0.4, 0, 0],
  });

  const glow = (map: THREE.Texture) => keep(new THREE.MeshBasicMaterial({ map: keep(map) }));
  mesh(new THREE.PlaneGeometry(5.24, 1.98), glow(network(512, 192)), [0, 3, -3.985]);
  // I tre monitor della plancia.
  const panels = DESKS.map(({ x, z, turn }) =>
    new THREE.PlaneGeometry(0.98, 0.42)
      .translate(0, 1.14, -0.1835)
      .rotateY(turn)
      .translate(x - 0.4, 0, z),
  );
  mesh(mergeGeometries(panels), glow(network(256, 112)), [0, 0, 0]);
  for (const panel of panels) panel.dispose();

  // Nastro, porta e pacchetto girati di sbieco: della porta si vede il vano.
  const rig = new THREE.Group();
  rig.rotation.y = 0.42;
  rig.position.z = Z;
  scene.add(rig);
  const dark = standard('#1c211f', 0.5, 0.5);
  const steel = standard('#9aa0a6', 0.35, 0.8);
  mesh(new RoundedBoxGeometry(4.6, 0.08, 0.5, 2, 0.02), dark, [0, BELT - 0.04, 0], rig);
  for (const side of [-0.24, 0.24])
    mesh(new THREE.BoxGeometry(4.6, 0.04, 0.03), steel, [0, BELT + 0.01, side], rig);
  for (const x of [-2, 2]) mesh(new THREE.BoxGeometry(0.08, BELT, 0.3), dark, [x, BELT / 2, 0], rig);

  // La porta di luce: due montanti e un architrave accesi.
  const lamp = keep(new THREE.MeshBasicMaterial({ color: '#38c6e8', toneMapped: false }));
  for (const z of [-0.33, 0.33])
    mesh(new THREE.BoxGeometry(0.07, 0.72, 0.07), lamp, [DOOR, BELT + 0.36, z], rig);
  mesh(new THREE.BoxGeometry(0.07, 0.07, 0.73), lamp, [DOOR, BELT + 0.75, 0], rig);

  // Il pacchetto: una scatola con l'etichetta stampata, ridisegnata a ogni arrivo.
  const label = document.createElement('canvas');
  label.width = 256;
  label.height = 160;
  const ink = label.getContext('2d');
  const face = keep(new THREE.CanvasTexture(label));
  face.colorSpace = THREE.SRGBColorSpace;
  const box = new THREE.Group();
  box.position.set(-FAR, BELT, 0);
  rig.add(box);
  mesh(new RoundedBoxGeometry(0.46, 0.32, 0.34, 2, 0.02), standard('#d6b88f', 0.75), [0, 0.17, 0], box);
  mesh(
    new THREE.PlaneGeometry(0.36, 0.225),
    new THREE.MeshStandardMaterial({ map: face, roughness: 0.8 }),
    [0, 0.17, 0.172],
    box,
  );

  return {
    scene,
    camera,
    /** L'etichetta del pacchetto: due righe grandi. */
    print(first: string, second: string): void {
      if (!ink) return;
      ink.fillStyle = '#f2efe6';
      ink.fillRect(0, 0, 256, 160);
      ink.fillStyle = '#1f1b16';
      ink.textAlign = 'center';
      ink.font = '700 54px monospace';
      ink.fillText(first, 128, 72);
      ink.font = '700 40px monospace';
      ink.fillText(second, 128, 128);
      face.needsUpdate = true;
    },
    /** Da 0 (lontano a sinistra) a 1 (davanti alla porta). */
    arrive(amount: number): void {
      box.position.x = -FAR + (WAIT + FAR) * amount;
    },
    /** Dentro: oltre la porta. Fuori: torna indietro. Da 0 a 1. */
    leave(enters: boolean, amount: number): void {
      box.position.x = WAIT + ((enters ? FAR : -FAR) - WAIT) * amount;
    },
    door(color: 'wait' | 'right' | 'wrong'): void {
      lamp.color.set(color === 'right' ? '#b8ff3a' : color === 'wrong' ? '#ff6a3d' : '#38c6e8');
    },
    dispose(): void {
      removeRoom();
      stage.dispose();
    },
  };
}
