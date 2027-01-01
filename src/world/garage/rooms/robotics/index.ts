// Robotica: la stanza arriva intera da Blender, con la sua luce (scripts/stanze/robotica.py).
// Qui il braccio grande si muove e gli schermi prendono la loro figura.

import { Group, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three';
import lightUrl from '../../../../assets/rooms/robotics-light.webp?url';
import light from '../../../../assets/rooms/robotics-light.json';
import { CELL, TEST_BENCH } from '../../../../content/rooms/garage-robotics';
import { bakedRoom } from '../../baked-room';
import type { RoomFactory } from '../../kit';
import { createPose, FORE, HALF, LOAD, poseAt, REACH, SHOULDER, UPPER } from './arm';
import { pathTexture, programTexture } from './screens';

const createRobotics: RoomFactory = async (tools) => {
  const { x, z } = CELL;
  const screen = new Mesh(new PlaneGeometry(4.36, 1.75), new MeshBasicMaterial({ map: pathTexture() }));
  screen.position.set(x, 3.05, -3.985);
  // Sta dove lo mette robotica.py.
  const monitor = new Mesh(new PlaneGeometry(0.59, 0.35), new MeshBasicMaterial({ map: programTexture() }));
  monitor.rotation.y = -0.3;
  monitor.position
    .set(TEST_BENCH.x + 0.72, 1.32, TEST_BENCH.z - 0.24)
    .add(new Vector3(0, 0, 0.0145).applyEuler(monitor.rotation));

  const { objects, rim, trim, glass, moving } = await bakedRoom(
    tools,
    {
      model: 'room-robotics',
      light: lightUrl,
      scale: light.scala,
      view: {
        screened: true,
        brightness: 1.15,
        panes: [-1, 1].map((side) => ({
          width: 2.05,
          height: 1.95,
          at: [side * 3.875, 3.125, -4.42] as const,
          turn: 0,
          mirrored: side > 0,
        })),
      },
      eye: [0, 1.7, 1.6],
      gloss: 0.24,
      contrast: 1.25,
      tint: '#eef6ff',
    },
    [screen, monitor],
  );

  // Ogni pezzo gira attorno al suo perno: la posa di partenza è spalla in alto e avambraccio in avanti.
  const joint = (parent: Group, at: readonly [number, number, number], part?: string): Group => {
    const pivot = new Group();
    pivot.position.set(...at);
    parent.add(pivot);
    if (part) {
      parent.updateWorldMatrix(true, false);
      pivot.updateWorldMatrix(false, false);
      pivot.attach(moving.get(part)!);
    }
    return pivot;
  };
  const cell = new Group();
  const turret = joint(cell, [x, SHOULDER, z], 'torso');
  const upper = joint(turret, [0, 0, 0], 'omero');
  const fore = joint(upper, [0, UPPER, 0], 'avambraccio');
  const hand = joint(fore, [FORE, 0, 0], 'mano');
  const crate = joint(cell, [x + REACH, LOAD, z], 'collo');

  const pose = createPose();
  const place = (time: number): void => {
    poseAt(time, pose);
    turret.rotation.y = pose.yaw;
    upper.rotation.z = pose.shoulder - Math.PI / 2;
    fore.rotation.z = pose.elbow - upper.rotation.z;
    hand.rotation.z = -pose.elbow;
    const yaw = pose.held ? pose.yaw : -Math.PI * pose.side;
    crate.position.set(x + REACH * Math.cos(yaw), pose.held ? pose.height : LOAD, z - REACH * Math.sin(yaw));
    crate.rotation.y = yaw;
  };
  place(HALF * 0.35);

  const bench = new Group();
  bench.name = 'robotics-bench';
  bench.position.set(TEST_BENCH.x, 0, TEST_BENCH.z);
  return {
    objects: [...objects, screen, monitor, cell, bench],
    rim,
    glass,
    facade: 'back',
    trim,
    // Illuminano solo i personaggi: dove stanno le lampade vere della stanza.
    lights: [
      { color: '#f0f4ff', intensity: 9, distance: 9, at: [0, 3.2, 0.9] },
      { color: '#f1f5ff', intensity: 6, distance: 7, at: [-3.4, 2.9, -2.6] },
      { color: '#ffe6c8', intensity: 5, distance: 7, at: [3.4, 2.8, 2.2] },
    ],
    animate: place,
  };
};

export default createRobotics;
