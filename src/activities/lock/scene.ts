// La scena del banco «Serratura»: un lucchetto a rotelle, con il freno a leva e il display del tempo.
// La scena mostra ciò che la simulazione sa: quante rotelle, quali simboli, freno e prova.

import * as THREE from 'three';
import type { SimAction, TextKey } from '../../contracts';
import { grade, type LockState } from '../../simulation/lock';
import { createLabel, type Label } from '../label';
import { brakeAction, tryAction } from './commands';

export interface LockScene {
  group: THREE.Group;
  set(state: LockState): void;
  /** Il freno o la prova: ciò che si tocca sulla scena. */
  pick(ray: THREE.Raycaster): SimAction | null;
  focus(): { center: THREE.Vector3; radius: number; direction: THREE.Vector3 };
  update(delta: number): void;
  dispose(): void;
}

const MAX = 15;
const PITCH = 0.2;
const BODY = { w: MAX * PITCH + 0.3, h: 0.62, d: 0.36 };
const PLATE = { w: BODY.w + 1.2, h: 0.05, d: 1.3 };
const BODY_CENTER_Y = PLATE.h + BODY.h / 2;
const SHAKE_SECONDS = 0.4;

/** Le rotelle visibili: quelle centrali, come il lucchetto vero. */
const visibleWheels = (wheels: number): number => Math.floor((MAX - wheels) / 2);

export function createLockScene(
  detail: 'low' | 'high',
  state: LockState,
  t: (key: TextKey) => string,
): LockScene {
  const segments = detail === 'low' ? 10 : 24;
  const group = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, metalness: 0.9, roughness: 0.3 });
  const graphite = new THREE.MeshStandardMaterial({ color: 0x2b2e33, metalness: 0.6, roughness: 0.45 });
  const plateMaterial = new THREE.MeshStandardMaterial({ color: 0x1d1f22, metalness: 0.3, roughness: 0.7 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xc69c45, metalness: 0.8, roughness: 0.35 });
  const orange = new THREE.MeshStandardMaterial({ color: 0xff7a1a, metalness: 0.2, roughness: 0.5 });
  const pickable: THREE.Object3D[] = [];

  const plate = new THREE.Mesh(new THREE.BoxGeometry(PLATE.w, PLATE.h, PLATE.d), plateMaterial);
  plate.position.set(0, PLATE.h / 2, 0);
  const body = new THREE.Mesh(new THREE.BoxGeometry(BODY.w, BODY.h, BODY.d), graphite);
  body.position.set(0, BODY_CENTER_Y, 0);
  group.add(plate, body);

  // L'arco d'acciaio: si alza sulla cassa e scuote quando si prova.
  const shackle = new THREE.Group();
  shackle.position.set(0, PLATE.h + BODY.h, 0);
  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 12, segments * 2, Math.PI), steel);
  const probe = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), steel);
  probe.position.set(0, 0.42, 0);
  probe.userData.action = tryAction;
  pickable.push(probe);
  shackle.add(arc, probe);
  group.add(shackle);

  // Le rotelle: tamburi d'ottone, ciascuno con il suo simbolo sul davanti.
  const drumGeometry = new THREE.CylinderGeometry(0.085, 0.085, 0.05, segments);
  drumGeometry.rotateX(Math.PI / 2);
  const drums: THREE.Mesh[] = [];
  const labels: Label[] = [];
  for (let i = 0; i < MAX; i += 1) {
    const x = (i - (MAX - 1) / 2) * PITCH;
    const drum = new THREE.Mesh(drumGeometry, brass);
    drum.position.set(x, BODY_CENTER_Y, BODY.d / 2 + 0.025);
    const label = createLabel(0.13, 0.13, '#241a10', '#f3e7c9');
    label.mesh.position.set(x, BODY_CENTER_Y, BODY.d / 2 + 0.06);
    drums.push(drum);
    labels.push(label);
    group.add(drum, label.mesh);
  }

  // Il freno: una leva arancione a lato, con la pallina da toccare.
  const pivot = new THREE.Group();
  pivot.position.set(BODY.w / 2 + 0.02, BODY_CENTER_Y, 0);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 12), steel);
  arm.rotateZ(Math.PI / 2);
  arm.position.set(0.28, 0, 0);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), orange);
  knob.position.set(0.56, 0, 0);
  knob.userData.action = brakeAction;
  pickable.push(knob);
  pivot.add(arm, knob);
  group.add(pivot);

  // Il display sul piatto: nero, con le scritte lime come negli altri banchi.
  const display = createLabel(0.95, 0.32, '#b8ff3c', '#0d0d0d');
  display.mesh.rotation.x = -Math.PI / 2;
  display.mesh.position.set(0, PLATE.h + 0.002, 0.42);
  group.add(display.mesh);

  let symbols: LockState['symbols'] | null = null;
  let shown = -1;
  let shake = 0;
  let tried = state.tried;
  const rest = shackle.position.y;

  function set(next: LockState): void {
    const first = visibleWheels(next.wheels);
    drums.forEach((drum, i) => {
      drum.visible = i >= first && i < first + next.wheels;
      labels[i]!.mesh.visible = drum.visible;
    });
    if (next.symbols !== symbols || next.wheels !== shown) {
      symbols = next.symbols;
      shown = next.wheels;
      for (let j = 0; j < next.wheels; j += 1) {
        labels[first + j]!.write(
          next.symbols === 'digits' ? String(j % 10) : String.fromCharCode(65 + (j % 26)),
        );
      }
    }
    pivot.rotation.z = next.brake ? -1.15 : 0.12;
    display.write(t(`bench.lock.grade.${grade(next)}`));
    if (next.tried && !tried) shake = SHAKE_SECONDS;
    tried = next.tried;
  }

  set(state);

  return {
    group,
    set,
    pick(ray) {
      const hit = ray.intersectObjects(pickable, false)[0];
      return (hit?.object.userData.action as SimAction | undefined) ?? null;
    },
    focus() {
      return {
        center: new THREE.Vector3(0, 0.5, 0),
        radius: 3,
        direction: new THREE.Vector3(0.35, 0.5, 1).normalize(),
      };
    },
    update(delta) {
      if (shake <= 0) return;
      shake = Math.max(0, shake - delta);
      shackle.position.y = rest + Math.sin(shake * 40) * 0.02 * (shake / SHAKE_SECONDS);
    },
    dispose() {
      group.traverse((node) => {
        if (!(node instanceof THREE.Mesh)) return;
        node.geometry.dispose();
        const material = node.material as THREE.Material & { map?: THREE.Texture | null };
        material.map?.dispose();
        material.dispose();
      });
    },
  };
}
