// La scena di «Visore»: le forme sulla mensola, le telecamere con il loro cursore e i due schermetti.

import * as THREE from 'three';
import type { Detail } from '../../explorer/kit';
import { createKit } from '../../explorer/kit';
import { eyeShift, type StereoEye, type StereoState } from '../../simulation/stereo';
import { createLabel } from '../label';
import { createWall } from '../workshop';
import { cameraX, nearestSep, otherEye, SEPS, sliderX, type Command } from './commands';
import {
  buildCamera,
  buildKnob,
  buildRail,
  buildShape,
  buildShelf,
  buildVisor,
  EYEPIECE,
  ON_SHELF,
  SHELF,
} from './objects';
import { createScreen, ON_SCREEN, SCREEN, type Screen, type ShapeId } from './screens';

const EYES: readonly StereoEye[] = ['left', 'right'];
const KNOB = { y: 0.07, z: 0.34 };

/** Il visore in scala: gli schermetti sono il doppio di prima. Il piano si sposta avanti, verso chi guarda. */
const VISOR_SCALE = 1.6;
const RIG_Z = -1.1;
const SHELF_SHIFT = 0.9;

export interface StereoView {
  state: StereoState;
  /** La forma indicata dalla dimostrazione, o quella scelta. */
  chosen: string;
}

export interface StereoScene {
  group: THREE.Group;
  set(view: StereoView): void;
  pick(ray: THREE.Raycaster): Command | null;
  /** Vero se il raggio prende il cursore. */
  grabs(ray: THREE.Raycaster): boolean;
  /** Porta il cursore sotto il puntatore e dice la tacca più vicina. */
  drag(ray: THREE.Raycaster): number;
  update(delta: number): void;
  focus(): { center: THREE.Vector3; radius: number; direction: THREE.Vector3 };
}

const isShape = (id: string): id is ShapeId => id in ON_SHELF;

/** Un volume invisibile, più comodo da colpire del pezzo. */
function hitBox(size: [number, number, number], command?: Command): THREE.Mesh {
  const box = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial());
  box.visible = false;
  box.userData.pick = command;
  return box;
}

function label(width: number, height: number, text: string, dark = false): THREE.Mesh {
  const result = createLabel(width, height, dark ? '#f3e7c9' : '#241a10', dark ? '#241a10' : '#f3e7c9');
  result.write(text);
  return result.mesh;
}

export function createStereoScene(
  detail: Detail,
  state: StereoState,
  text: (key: string) => string,
  reducedMotion: boolean,
): StereoScene {
  const group = new THREE.Group();
  const wall = createWall(detail);
  wall.position.set(0, -0.35, -3.7);
  const mat = createKit(1, detail);
  mat.box([6.2, 0.1, 6.6], 0x35342c, [0, -0.06, -0.2], 'rubber', 0.04);
  // Il piano con gli oggetti sta più vicino, e il visore (binario, telecamere, schermetti) è in scala più grande.
  const shelf = new THREE.Group();
  shelf.position.z = SHELF_SHIFT;
  shelf.add(buildShelf(detail));
  const rig = new THREE.Group();
  rig.scale.setScalar(VISOR_SCALE);
  rig.position.z = RIG_Z;
  rig.add(buildRail(detail), buildVisor(detail));
  group.add(wall, mat.build('tappetino'), shelf, rig);

  const targets: THREE.Object3D[] = [];
  const ids = state.objects.map((object) => object.id).filter(isShape);
  const rings = new Map<string, THREE.Mesh>();
  for (const id of ids) {
    const { x, z } = ON_SHELF[id];
    const shape = buildShape(id, detail);
    shape.position.set(x, SHELF, z);
    const hit = hitBox([0.7, 0.75, 0.6], { shape: id });
    hit.position.set(x, SHELF + 0.36, z);
    const name = label(0.56, 0.17, text(`bench.stereo.shape.${id}`));
    name.position.set(x, SHELF + 0.014, z + 0.45);
    name.rotation.x = -1.2;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.37, 0.028, 10, 48).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x8fdc14, toneMapped: false }),
    );
    ring.position.set(x, SHELF + 0.03, z);
    rings.set(id, ring);
    targets.push(hit);
    shelf.add(shape, hit, name, ring);
  }

  const cameras = EYES.map((eye) => {
    const camera = buildCamera(detail, eye === 'left' ? -1 : 1);
    rig.add(camera.group);
    return { eye, ...camera };
  });

  const knob = buildKnob(detail);
  knob.position.set(0, KNOB.y - 0.01, KNOB.z);
  const handle = hitBox([0.3, 0.24, 0.3]);
  knob.add(handle);
  rig.add(knob);
  for (const sep of SEPS) {
    const mark = label(sep === 0 ? 0.2 : 0.4, 0.15, text(`bench.stereo.mark.${sep}`));
    mark.position.set(sliderX(sep), 0.066, 0.53);
    mark.rotation.x = -Math.PI / 2;
    const hit = hitBox([0.4, 0.14, 0.3], { sep });
    hit.position.set(sliderX(sep), 0.08, 0.47);
    targets.push(hit);
    rig.add(mark, hit);
  }

  const screens: Array<Screen & { eye: StereoEye; closed: THREE.Mesh }> = EYES.map((eye) => {
    const screen = createScreen(ids);
    const closed = label(0.62, 0.17, text('bench.stereo.closed'), true);
    closed.position.z = 0.004;
    const name = label(0.62, 0.12, text(`bench.stereo.eye.${eye}`), true);
    name.position.set(0, SCREEN.height / 2 - 0.09, 0.024);
    screen.group.add(closed, name);
    screen.group.position.set((eye === 'left' ? -1 : 1) * EYEPIECE.x, EYEPIECE.y, EYEPIECE.z);
    screen.group.rotation.x = EYEPIECE.tilt;
    targets.push(screen.group);
    rig.add(screen.group);
    return { ...screen, eye, closed };
  });

  // Dove stanno andando i pezzi che si muovono: si raggiunge in `update`, senza creare niente.
  const goals: Array<{ node: THREE.Object3D; x: number }> = [];
  const goal = (node: THREE.Object3D) => {
    const entry = { node, x: node.position.x };
    goals.push(entry);
    return entry;
  };
  const cameraGoals = cameras.map((camera) => goal(camera.group));
  const knobGoal = goal(knob);
  const shapeGoals = screens.map((screen) => screen.shapes.map((shape) => goal(shape.image)));
  let seenView = '';

  const distance = new Map(state.objects.map((object) => [object.id, object.distance]));

  return {
    group,
    set({ state: now, chosen }) {
      const first = seenView === '';
      // Cambiato occhio, le forme partono da dove stavano per l'altro: si vede il salto.
      const jumped = !first && now.view !== seenView && now.view !== 'both';
      seenView = now.view;
      cameras.forEach(({ eye, led }, i) => {
        cameraGoals[i]!.x = cameraX(now.sep, eye);
        led.visible = now.view === 'both' || now.view === eye;
      });
      knobGoal.x = sliderX(now.sep);
      screens.forEach((screen, i) => {
        const open = now.view === 'both' || now.view === screen.eye;
        screen.lit.visible = open;
        screen.closed.visible = !open;
        screen.shapes.forEach((shape, j) => {
          const far = distance.get(shape.id)!;
          const at = (eye: StereoEye) => ON_SCREEN[shape.id].x + eyeShift(now.sep, far, eye);
          shapeGoals[i]![j]!.x = at(screen.eye);
          if (jumped) shape.image.position.x = at(otherEye(screen.eye));
          shape.ghost.position.x = at(otherEye(screen.eye));
          shape.ghost.visible = now.view !== 'both' && now.sep > 0;
          shape.chosen.position.x = at(screen.eye);
          shape.chosen.visible = shape.id === chosen;
        });
      });
      for (const [id, ring] of rings) ring.visible = id === chosen;
      if (first || reducedMotion) for (const { node, x } of goals) node.position.x = x;
    },
    pick(ray) {
      for (const hit of ray.intersectObjects(targets, true)) {
        let node: THREE.Object3D | null = hit.object;
        let command: Command | undefined;
        let shown = true;
        // Uno schermetto spento non si tocca.
        for (; node && node !== group; node = node.parent) {
          command ??= node.userData.pick as Command | undefined;
          if (!node.visible && node !== hit.object) shown = false;
        }
        if (command && shown) return command;
      }
      return null;
    },
    grabs: (ray) => ray.intersectObject(handle, false).length > 0,
    drag: (() => {
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(KNOB.y + 0.08));
      const point = new THREE.Vector3();
      return (ray: THREE.Raycaster) => {
        if (ray.ray.intersectPlane(plane, point))
          knob.position.x = knobGoal.x = THREE.MathUtils.clamp(point.x, sliderX(0), sliderX(200));
        return nearestSep(knob.position.x);
      };
    })(),
    update(delta) {
      const step = Math.min(1, delta * 7);
      for (let i = 0; i < goals.length; i++) {
        const { node, x } = goals[i]!;
        node.position.x += (x - node.position.x) * step;
      }
    },
    focus: () => ({
      center: new THREE.Vector3(0, 0.8, 0.6),
      radius: 2.2,
      direction: new THREE.Vector3(0, 0.55, 1),
    }),
  };
}
