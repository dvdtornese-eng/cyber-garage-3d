// La scena del banco «Copia»: un originale sul piano, la fotocopiatrice, la copia nel vassoio e le due impronte.
// Ciò che la scena mostra viene dalla simulazione: testi, blocco, impronte e confronto.

import * as THREE from 'three';
import type { SimAction, TextKey } from '../../contracts';
import type { CopyState } from '../../simulation/copy';
import { createLabel, type Label } from '../label';
import { blockAction, copyAction, printAction } from './commands';

export interface CopyScene {
  group: THREE.Group;
  set(state: CopyState): void;
  /** Il blocco, la copiatrice o un'impronta: ciò che si tocca sulla scena. */
  pick(ray: THREE.Raycaster): SimAction | null;
  focus(): { center: THREE.Vector3; radius: number; direction: THREE.Vector3 };
  dispose(): void;
}

const SHEET = { w: 0.7, h: 0.01, d: 0.9 };
const ORIGINAL_AT = new THREE.Vector3(-1.3, 0, 0);
const COPY_AT = new THREE.Vector3(0.5, 0, 0.4);
const PRINT_ORIGINAL_AT = new THREE.Vector3(-1.3, 0, 0.95);
const PRINT_COPY_AT = new THREE.Vector3(0.5, 0, 0.95);

export function createCopyScene(
  detail: 'low' | 'high',
  state: CopyState,
  t: (key: TextKey) => string,
): CopyScene {
  const segments = detail === 'low' ? 10 : 20;
  const group = new THREE.Group();
  const plateMaterial = new THREE.MeshStandardMaterial({ color: 0x1d1f22, metalness: 0.3, roughness: 0.7 });
  const paperMaterial = new THREE.MeshStandardMaterial({ color: 0xf3e7c9, roughness: 0.85 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, metalness: 0.9, roughness: 0.3 });
  const body = new THREE.MeshStandardMaterial({ color: 0x2b2e33, metalness: 0.5, roughness: 0.5 });
  const orange = new THREE.MeshStandardMaterial({ color: 0xff7a1a, metalness: 0.2, roughness: 0.5 });
  const pickable: THREE.Object3D[] = [];

  const table = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.05, 2.2), plateMaterial);
  table.position.set(0, 0.025, 0);
  group.add(table);

  // L'originale: un foglio col blocco, che si tocca per bloccarlo o sbloccarlo.
  const original = new THREE.Mesh(new THREE.BoxGeometry(SHEET.w, SHEET.h, SHEET.d), paperMaterial);
  original.position.copy(ORIGINAL_AT).setY(0.05 + SHEET.h / 2);
  original.userData.action = printAction('original');
  pickable.push(original);
  const originalText = createLabel(SHEET.w * 0.95, SHEET.d * 0.95, '#241a10', '#f3e7c9');
  originalText.mesh.rotation.x = -Math.PI / 2;
  originalText.mesh.position.copy(original.position).setY(0.05 + SHEET.h + 0.002);
  group.add(original, originalText.mesh);

  const clip = new THREE.Group();
  const clipBody = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.1), orange);
  const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.015, 8, segments, Math.PI), metal);
  shackle.position.set(0, 0.08, 0);
  clip.add(clipBody, shackle);
  clip.position.copy(ORIGINAL_AT).add(new THREE.Vector3(0.2, 0.05 + 0.04, -0.3));
  clip.userData.action = blockAction;
  pickable.push(clipBody);
  group.add(clip);

  // La fotocopiatrice: il tasto «copia» sul davanti, il display che dice lo stato.
  const copier = new THREE.Group();
  copier.position.set(0.5, 0.05, -0.55);
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.62, 0.85), body);
  cabinet.position.set(0, 0.31, 0);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.05, 0.83), body);
  lid.position.set(0, 0.645, 0);
  const copyKey = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.04), orange);
  copyKey.position.set(0.3, 0.3, 0.44);
  copyKey.userData.action = copyAction;
  pickable.push(copyKey);
  const display = createLabel(0.62, 0.2, '#b8ff3c', '#0d0d0d');
  display.mesh.position.set(-0.22, 0.42, 0.43);
  copier.add(cabinet, lid, copyKey, display.mesh);
  group.add(copier);

  // La copia: nel vassoio davanti alla macchina, solo quando c'è.
  const copySheet = new THREE.Mesh(new THREE.BoxGeometry(SHEET.w, SHEET.h, SHEET.d), paperMaterial);
  copySheet.position.copy(COPY_AT).setY(0.05 + SHEET.h / 2);
  copySheet.userData.action = printAction('copy');
  pickable.push(copySheet);
  const copyText = createLabel(SHEET.w * 0.95, SHEET.d * 0.95, '#241a10', '#f3e7c9');
  copyText.mesh.rotation.x = -Math.PI / 2;
  copyText.mesh.position.copy(copySheet.position).setY(0.05 + SHEET.h + 0.002);
  group.add(copySheet, copyText.mesh);

  // Le due impronte: una sotto l'originale, una sotto la copia.
  const printPlate = (at: THREE.Vector3): Label => {
    const label = createLabel(0.5, 0.14, '#b8ff3c', '#0d0d0d');
    label.mesh.rotation.x = -Math.PI / 2;
    label.mesh.position.copy(at).setY(0.052);
    group.add(label.mesh);
    return label;
  };
  const printOriginal = printPlate(PRINT_ORIGINAL_AT);
  const printCopy = printPlate(PRINT_COPY_AT);

  const shown = { original: '', copy: '', prints: ['', ''], display: '' };
  const writeDisplay = (text: string) => {
    if (text === shown.display) return;
    shown.display = text;
    display.write(text);
  };

  function set(next: CopyState): void {
    if (next.original !== shown.original) {
      shown.original = next.original;
      originalText.write(next.original);
    }
    if (next.copy !== shown.copy) {
      shown.copy = next.copy;
      copyText.write(next.copy);
    }
    copySheet.visible = copyText.mesh.visible = next.copy !== '';
    clip.visible = next.blocked;
    const originalPrint = next.prints.original || '—';
    const copyPrint = next.prints.copy || '—';
    if (originalPrint !== shown.prints[0]) {
      shown.prints[0] = originalPrint;
      printOriginal.write(originalPrint);
    }
    if (copyPrint !== shown.prints[1]) {
      shown.prints[1] = copyPrint;
      printCopy.write(copyPrint);
    }
    writeDisplay(
      next.compared
        ? t(`bench.copy.compared.${next.compared}`)
        : t(next.blocked ? 'bench.copy.status.blocked' : 'bench.copy.status.free'),
    );
  }

  set(state);

  return {
    group,
    set,
    pick(ray) {
      // Si sceglie solo ciò che si vede: anche il blocco sta dentro un gruppo che può essere nascosto.
      const visible = pickable.filter((item) => {
        for (let node: THREE.Object3D | null = item; node; node = node.parent)
          if (!node.visible) return false;
        return true;
      });
      const hit = ray.intersectObjects(visible, false)[0];
      return (hit?.object.userData.action as SimAction | undefined) ?? null;
    },
    focus() {
      return {
        center: new THREE.Vector3(0, 0.2, 0.05),
        radius: 3.2,
        direction: new THREE.Vector3(0.2, 0.7, 1).normalize(),
      };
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
