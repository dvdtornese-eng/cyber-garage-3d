// Lucchetto di luce sul piedistallo: gira piano, con due anelli di dati attorno.

import {
  AdditiveBlending,
  BoxGeometry,
  CylinderGeometry,
  DoubleSide,
  EdgesGeometry,
  ExtrudeGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  Path,
  Shape,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  type BufferGeometry,
  type Texture,
} from 'three';
import { Batch } from '../../kit';

const WIDTH = 0.52;
const HEIGHT = 0.42;
const DEPTH = 0.17;

/** Corpo con gli angoli tondi e il buco della chiave. */
function body(): BufferGeometry {
  const [w, h, r] = [WIDTH / 2, HEIGHT / 2, 0.07];
  const shape = new Shape();
  shape.moveTo(-w + r, -h);
  shape.lineTo(w - r, -h).quadraticCurveTo(w, -h, w, -h + r);
  shape.lineTo(w, h - r).quadraticCurveTo(w, h, w - r, h);
  shape.lineTo(-w + r, h).quadraticCurveTo(-w, h, -w, h - r);
  shape.lineTo(-w, -h + r).quadraticCurveTo(-w, -h, -w + r, -h);
  const hole = new Path();
  hole.moveTo(-0.022, 0.02);
  hole.absarc(0, 0.055, 0.045, -2.08, -1.06, true);
  hole.lineTo(0.034, -0.1).lineTo(-0.034, -0.1);
  shape.holes.push(hole);
  return new ExtrudeGeometry(shape, { depth: DEPTH, bevelEnabled: false, curveSegments: 8 }).translate(
    0,
    0,
    -DEPTH / 2,
  );
}

export function createPadlock(halo: Texture) {
  const light = { transparent: true, blending: AdditiveBlending, depthWrite: false } as const;
  const lock = new Group();
  const shell = body();
  lock.add(
    new Mesh(shell, new MeshBasicMaterial({ ...light, color: '#0f5f9e', opacity: 0.55, side: DoubleSide })),
    new LineSegments(new EdgesGeometry(shell, 30), new LineBasicMaterial({ ...light, color: '#8fe6ff' })),
  );
  const shackle = new Batch();
  shackle.add(new TorusGeometry(0.15, 0.03, 12, 28, Math.PI), '#2fb4ee', [0, HEIGHT / 2 + 0.1, 0]);
  for (const side of [-1, 1])
    shackle.add(new CylinderGeometry(0.03, 0.03, 0.1, 12, 1, true), '#2fb4ee', [
      side * 0.15,
      HEIGHT / 2 + 0.05,
      0,
    ]);
  lock.add(shackle.mesh(new MeshBasicMaterial({ ...light, vertexColors: true, opacity: 0.85 })));

  // Pacchetti di dati in viaggio: tratti di luce su due cerchi inclinati.
  const rings = [0.5, 0.62].map((radius, r) => {
    const batch = new Batch();
    const count = 34 + r * 10;
    for (let i = 0; i < count; i++) {
      if ((i * 7 + r * 3) % 5 === 0) continue;
      const angle = (i / count) * Math.PI * 2;
      batch.add(
        new BoxGeometry(0.045, 0.012, 0.006),
        ['#38d0ff', '#1f8bff', '#8fdc14', '#38d0ff', '#fa9f0b'][(i * 3) % 5]!,
        [Math.cos(angle) * radius, 0, -Math.sin(angle) * radius],
        [0, angle + Math.PI / 2, 0],
      );
    }
    const ring = batch.mesh(new MeshBasicMaterial({ vertexColors: true }));
    const tilt = new Group().add(ring);
    tilt.rotation.set(r ? 0.32 : -0.24, 0, r ? -0.18 : 0.22);
    return { ring, tilt };
  });

  const glow = new Sprite(new SpriteMaterial({ ...light, map: halo, color: '#1b5c8c' }));
  glow.scale.setScalar(1.9);
  const object = new Group().add(lock, ...rings.map(({ tilt }) => tilt), glow);
  return {
    object,
    /** Di lontano basta il lucchetto. */
    simplify(far: boolean) {
      glow.visible = rings[0]!.tilt.visible = rings[1]!.tilt.visible = !far;
    },
    animate(time: number) {
      lock.rotation.y = time * 0.45;
      lock.position.y = Math.sin(time * 1.1) * 0.02;
      rings[0]!.ring.rotation.y = time * 0.5;
      rings[1]!.ring.rotation.y = time * -0.35;
    },
  };
}
