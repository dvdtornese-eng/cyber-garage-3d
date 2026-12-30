// Le guide sopra il banco: anelli attorno ai fori, cornici attorno alle zone, mezza riga unita.
// Colori pieni, senza luci né curva dei toni, così restano leggibili ovunque.

import * as THREE from 'three';
import { softDisc } from '../../explorer/kit';
import { roundedPath } from './surfaces';

const flat = (color: number, opacity = 1) =>
  new THREE.MeshBasicMaterial({
    color,
    opacity,
    transparent: opacity < 1,
    depthWrite: opacity >= 1,
    toneMapped: false,
  });

function noTouch<T extends THREE.Object3D>(object: T): T {
  object.traverse((node) => (node.raycast = () => {}));
  return object;
}

/** La corrente: scintille morbide che scorrono lungo il giro. Le posizioni le aggiorna il banco. */
export function flowDots(count: number): THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial> {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  const points = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      map: softDisc(0xffa812),
      // Oltre il bianco: il centro della scintilla resta pieno anche sul filo nero.
      color: new THREE.Color().setScalar(1.6),
      size: 0.52,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
  );
  points.visible = false;
  points.frustumCulled = false;
  return noTouch(points);
}

/** Anello sottile con un alone leggero attorno. */
export function ring(color: number, radius: number): THREE.Group {
  const group = new THREE.Group();
  const line = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.022 + radius * 0.018, 8, 48).rotateX(Math.PI / 2),
    flat(color),
  );
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(radius, radius * 1.38 + 0.02, 48).rotateX(-Math.PI / 2),
    flat(color, 0.26),
  );
  group.add(line, halo);
  group.visible = false;
  return noTouch(group);
}

function border(width: number, depth: number, corner: number, thick: number): THREE.ShapeGeometry {
  const shape = roundedPath(new THREE.Shape(), width + thick, depth + thick, corner + thick / 2);
  shape.holes.push(roundedPath(new THREE.Path(), width - thick, depth - thick, corner - thick / 2));
  return new THREE.ShapeGeometry(shape, 6).rotateX(-Math.PI / 2);
}

/** Cornice attorno a una zona rettangolare (la breadboard, uno scomparto, l'interruttore). */
export function frame(color: number, width: number, depth: number): THREE.Group {
  const group = new THREE.Group();
  group.add(
    new THREE.Mesh(border(width, depth, 0.14, 0.055), flat(color)),
    new THREE.Mesh(border(width, depth, 0.14, 0.2), flat(color, 0.22)),
  );
  return noTouch(group);
}

/** I cinque fori uniti di una mezza riga: una fascia chiara con il bordo. */
export function nodeStrip(color: number): THREE.Group {
  const group = new THREE.Group();
  const [width, depth] = [0.36, 1.95];
  const fill = new THREE.ShapeGeometry(roundedPath(new THREE.Shape(), width, depth, 0.1), 6).rotateX(
    -Math.PI / 2,
  );
  group.add(
    new THREE.Mesh(fill, flat(color, 0.2)),
    new THREE.Mesh(border(width, depth, 0.1, 0.028), flat(color, 0.85)),
  );
  group.visible = false;
  return noTouch(group);
}
