import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Una forma con il suo colore scritto nei vertici: bulloni e pile hanno più colori e un disegno solo. */
export function tinted(parts: [THREE.BufferGeometry, string][]): THREE.BufferGeometry {
  const ready = parts.map(([source, color]) => {
    const part = source.index ? source.toNonIndexed() : source;
    const tint = new THREE.Color(color);
    const many = part.getAttribute('position').count;
    const colors = new Float32Array(many * 3);
    for (let i = 0; i < many; i++) tint.toArray(colors, i * 3);
    part.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    part.deleteAttribute('uv');
    if (part !== source) source.dispose();
    return part;
  });
  const merged = mergeGeometries(ready)!;
  for (const part of ready) part.dispose();
  return merged;
}
