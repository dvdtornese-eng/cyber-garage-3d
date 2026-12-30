// Rete di punti collegati sopra il tavolo: gli appunti che si parlano.

import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  LineBasicMaterial,
  LineSegments,
  MeshBasicMaterial,
  Sprite,
  SpriteMaterial,
  Vector3,
  type Texture,
} from 'three';
import { Batch, seeded } from '../../kit';

const TINTS = ['#fa9f0b', '#38d0ff', '#8fdc14', '#38d0ff', '#eaf7ff'];

export function createNetwork(halo: Texture): Group {
  const random = seeded(41);
  const points = Array.from({ length: 26 }, (_, i) => {
    const y = 1 - (i / 25) * 2;
    const ring = Math.sqrt(1 - y * y);
    return new Vector3(Math.cos(i * 2.4) * ring, y * 0.75, Math.sin(i * 2.4) * ring).multiplyScalar(
      0.28 + random() * 0.26,
    );
  });
  const dots = new Batch();
  points.forEach((point, i) =>
    dots.add(new IcosahedronGeometry(0.014 + random() * 0.02, 1), TINTS[i % TINTS.length]!, [
      point.x,
      point.y,
      point.z,
    ]),
  );
  const ends: number[] = [];
  const colors: number[] = [];
  const tint = new Color();
  points.forEach((point, i) =>
    points
      .map((other, j) => ({ j, distance: point.distanceTo(other) }))
      .filter(({ j }) => j > i)
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 2)
      .forEach(({ j }) => {
        ends.push(...point.toArray(), ...points[j]!.toArray());
        for (const end of [i, j]) colors.push(...tint.set(TINTS[end % TINTS.length]!).toArray());
      }),
  );
  const lines = new BufferGeometry()
    .setAttribute('position', new Float32BufferAttribute(ends, 3))
    .setAttribute('color', new Float32BufferAttribute(colors, 3));
  const light = { transparent: true, blending: AdditiveBlending, depthWrite: false } as const;
  const glow = new Sprite(new SpriteMaterial({ ...light, map: halo, color: '#1b5c8c' }));
  glow.scale.setScalar(1.5);
  return new Group().add(
    dots.mesh(new MeshBasicMaterial({ vertexColors: true })),
    new LineSegments(lines, new LineBasicMaterial({ ...light, vertexColors: true, opacity: 0.8 })),
    glow,
  );
}
