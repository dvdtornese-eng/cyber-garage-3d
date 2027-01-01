// La scena della stampa: l'anteprima grande del pezzo (le scelte e i difetti) e la stampante sul banco.

import * as THREE from 'three';
import type { ModelInstance } from '../../contracts';
import { createKit, softDisc, type Detail } from '../../explorer/kit';
import { LAYERS, type PrintState, type Spot } from '../../simulation/print-3d';
import { createWall } from '../workshop';
import { TALL, buildPiece, createMaterials, disposePiece, type PieceLook } from './piece';

/** Ingrandimento della stampante e dell'anteprima del pezzo. */
const PRINTER = 6;
const PREVIEW = 36;
/** Secondi per veder crescere tutto il pezzo. */
const GROWTH = 7;

export type Mode = 'preview' | 'printer';

export interface PrintView {
  state: PrintState;
  mode: Mode;
  look: PieceLook;
}

export interface PrintScene {
  group: THREE.Group;
  set(view: PrintView): void;
  animate(delta: number): void;
  /** Finisce subito la stampa che si sta vedendo crescere. Vero se ce n'era una. */
  finish(): boolean;
  pick(ray: THREE.Raycaster): Spot | null;
  dispose(): void;
  focus(mode: Mode): { center: THREE.Vector3; radius: number; direction: THREE.Vector3 };
}

export function createPrintScene(detail: Detail, printer: ModelInstance, reducedMotion: boolean): PrintScene {
  const group = new THREE.Group();
  const body = printer.root;
  body.scale.setScalar(PRINTER);
  body.traverse((child) => {
    if (child instanceof THREE.Mesh) child.castShadow = child.receiveShadow = true;
  });
  group.add(body);
  const node = (name: string) => body.getObjectByName(name)!;
  const bed = node('bed');
  const lift = ['axis-x', 'extruder', 'nozzle'].map((name) => ({
    part: node(name),
    home: node(name).position.clone(),
  }));
  const bedHome = bed.position.clone();
  const sample = node('print');
  sample.visible = false;
  const plateAt = sample.position.clone();

  const stand = createKit(1, detail);
  stand.cylinder(1.55, 0.14, 0x26221d, [0, 0.07, 0], 'brushed', 64);
  stand.cylinder(1.42, 0.05, 0x46535a, [0, 0.165, 0], 'matte', 64);
  const pedestal = stand.build('giradischi');
  const wall = createWall(detail);
  wall.position.set(0, -0.3, -3.4);
  group.add(pedestal, wall);
  const top = 0.19;

  const materials = createMaterials();
  const nozzle = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: softDisc(0xff5a2a),
      depthTest: false,
      transparent: true,
      toneMapped: false,
    }),
  );
  nozzle.scale.setScalar(0.22);
  nozzle.renderOrder = 5;
  group.add(nozzle);

  let view: PrintView | null = null;
  let piece: THREE.Group | null = null;
  let drawn = '';
  /** Strati già cresciuti sulla stampante. */
  let grown = 0;
  let clock = 0;

  /** Rifà il pezzo solo quando cambia il suo aspetto. */
  function rebuild(): void {
    if (!view) return;
    const printing = view.mode === 'printer';
    const look = printing ? { ...view.look, shown: view.state.started ? Math.floor(grown) : 0 } : view.look;
    const key = JSON.stringify([view.mode, look, view.state.removed]);
    if (key === drawn) return;
    drawn = key;
    if (piece) disposePiece(piece);
    piece = buildPiece(look, materials);
    if (!printing) {
      piece.scale.setScalar(PREVIEW);
      piece.position.y = top;
      group.add(piece);
    } else if (view.state.removed) {
      // Il pezzo tolto sta sul banco, davanti alla stampante.
      piece.scale.setScalar(PRINTER);
      piece.position.set(-1.7, 0, 1.6);
      group.add(piece);
    } else {
      piece.position.copy(plateAt).sub(bedHome);
      bed.add(piece);
    }
  }

  /** Testa e piatto dove li vuole il punto a cui è arrivata la stampa. */
  function placeHead(): void {
    if (!view) return;
    const busy = view.state.started && grown < LAYERS;
    const height = view.state.started && busy ? (grown - LAYERS) * (TALL / LAYERS) : 0;
    const sweep = busy ? Math.sin(clock * 9) * 0.022 : 0;
    for (const { part, home } of lift) {
      part.position.copy(home);
      part.position.y += height;
    }
    for (const { part } of lift.slice(1)) part.position.x += sweep - (busy ? 0.018 : 0);
    bed.position.copy(bedHome);
    if (busy) bed.position.z += Math.sin(clock * 5.3) * 0.008;
    body.updateWorldMatrix(true, true);
    lift[2]!.part.getWorldPosition(nozzle.position).y += 0.02;
    nozzle.visible = view.mode === 'printer' && view.state.started && !view.state.cooled;
  }

  return {
    group,
    set(next) {
      const started = view?.state.started ?? next.state.started;
      view = next;
      const printing = next.mode === 'printer';
      body.visible = printing;
      pedestal.visible = !printing;
      if (!next.state.started) grown = 0;
      // Riaprendo una stampa già fatta, o senza movimento, il pezzo è già intero.
      else if (reducedMotion || started) grown = grown || LAYERS;
      rebuild();
      placeHead();
    },
    finish() {
      if (!view?.state.started || view.mode !== 'printer' || grown >= LAYERS) return false;
      grown = LAYERS;
      rebuild();
      placeHead();
      return true;
    },
    animate(delta) {
      if (!view?.state.started || view.mode !== 'printer' || grown >= LAYERS) return;
      clock += delta;
      const before = Math.floor(grown);
      grown = Math.min(LAYERS, grown + (delta * LAYERS) / GROWTH);
      // Il pezzo si rifà solo quando si aggiunge uno strato.
      if (Math.floor(grown) !== before) rebuild();
      placeHead();
    },
    pick(ray) {
      if (view?.mode !== 'preview' || !piece) return null;
      const hit = ray.intersectObject(piece, true)[0];
      return (hit?.object.userData.spot as Spot | undefined) || null;
    },
    dispose() {
      if (piece) disposePiece(piece);
      for (const material of Object.values(materials)) material.dispose();
    },
    focus(mode) {
      return mode === 'preview'
        ? {
            center: new THREE.Vector3(0, top + (TALL * PREVIEW) / 2, 0),
            radius: 1.55,
            direction: new THREE.Vector3(0.22, 0.28, 1),
          }
        : { center: new THREE.Vector3(0, 1.4, 0), radius: 2.1, direction: new THREE.Vector3(0.4, 0.34, 1) };
    },
  };
}
