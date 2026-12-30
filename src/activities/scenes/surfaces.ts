// Aiuti per i pezzi del banco: stampe disegnate su tela, ombre di contatto, zone da toccare.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { contactShadow } from '../../explorer/kit';

export interface Print {
  paint: CanvasRenderingContext2D;
  /** Pixel per unità di disegno. */
  scale: number;
  /** Da coordinate della scena (rispetto al centro della stampa) a pixel. */
  px(x: number): number;
  pz(z: number): number;
}

/** Tela grande `width` × `depth` unità. Senza documento (prove) restituisce null. */
export function printTexture(
  width: number,
  depth: number,
  scale: number,
  draw: (print: Print) => void,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(depth * scale);
  const paint = canvas.getContext('2d');
  if (!paint) return null;
  paint.textAlign = 'center';
  paint.textBaseline = 'middle';
  draw({ paint, scale, px: (x) => (x + width / 2) * scale, pz: (z) => (z + depth / 2) * scale });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Serigrafia stesa su una faccia orizzontale: prende luci e ombre come la plastica sotto. */
export function decal(
  width: number,
  depth: number,
  scale: number,
  draw: (print: Print) => void,
): THREE.Mesh | null {
  const map = printTexture(width, depth, scale, draw);
  if (!map) return null;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({
      map,
      roughness: 0.6,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );
  mesh.receiveShadow = true;
  return mesh;
}

/** Contorno di un rettangolo dagli angoli tondi, per le forme estruse. */
export function roundedPath<T extends THREE.Path>(
  path: T,
  width: number,
  height: number,
  radius: number,
  x = 0,
  y = 0,
): T {
  const [w, h] = [width / 2, height / 2];
  const r = Math.min(radius, w, h);
  path.moveTo(x - w + r, y - h);
  path.lineTo(x + w - r, y - h);
  path.quadraticCurveTo(x + w, y - h, x + w, y - h + r);
  path.lineTo(x + w, y + h - r);
  path.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  path.lineTo(x - w + r, y + h);
  path.quadraticCurveTo(x - w, y + h, x - w, y + h - r);
  path.lineTo(x - w, y - h + r);
  path.quadraticCurveTo(x - w, y - h, x - w + r, y - h);
  return path;
}

/** Volume invisibile che allarga la zona da toccare di un pezzo piccolo. */
export function hitBox(width: number, height: number, depth: number, y = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth).translate(0, y, 0),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  mesh.name = 'presa';
  return mesh;
}

/** Alza un pezzo che sta scendendo sul banco, lasciando le sue ombre sul piano. */
export function lower(object: THREE.Object3D, lift: number): void {
  object.position.y = lift;
  object.traverse((child) => {
    if (child.userData.ground !== undefined) child.position.y = Number(child.userData.ground) - lift;
  });
}

/** Ombra di contatto appoggiata all'altezza `y`; segue il pezzo quando viene calato dall'alto. */
export function groundShadow(
  width: number,
  depth: number,
  x: number,
  y: number,
  z: number,
  strength = 0.45,
  angle = 0,
): THREE.Mesh {
  const mesh = contactShadow(width, depth, y, strength);
  mesh.position.set(x, y, z);
  mesh.rotation.y = angle;
  mesh.userData.ground = y;
  return mesh;
}

/**
 * Unisce le mesh di un gruppo che hanno la stessa finitura (i colori finiscono nei vertici):
 * gli stessi pezzi, con molte meno chiamate di disegno.
 */
export function fuse(source: THREE.Object3D, name: string): THREE.Group {
  source.updateMatrixWorld(true);
  const layers = new Map<string, { material: THREE.MeshStandardMaterial; parts: THREE.BufferGeometry[] }>();
  const spare = new Set<THREE.BufferGeometry | THREE.Material | THREE.Texture>();
  source.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const mesh = node as THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>;
    const { material } = mesh;
    const { roughness, metalness, clearcoat, transparent, opacity, side, type } = material;
    const key = [type, roughness, metalness, clearcoat, transparent, opacity, side].join('|');
    const part = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    part.applyMatrix4(mesh.matrixWorld);
    const count = part.getAttribute('position').count;
    const own = material.vertexColors ? part.getAttribute('color') : null;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const { r, g, b } = material.color;
      colors.set(own ? [own.getX(i) * r, own.getY(i) * g, own.getZ(i) * b] : [r, g, b], i * 3);
    }
    part.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    let layer = layers.get(key);
    if (!layer) layers.set(key, (layer = { material: material as THREE.MeshStandardMaterial, parts: [] }));
    layer.parts.push(part);
    spare.add(mesh.geometry);
    if (layer.material !== material) {
      spare.add(material);
      for (const value of Object.values(material)) if (value instanceof THREE.Texture) spare.add(value);
    }
  });
  const group = new THREE.Group();
  group.name = name;
  for (const { material, parts } of layers.values()) {
    material.vertexColors = true;
    material.color.setHex(0xffffff);
    const mesh = new THREE.Mesh(mergeGeometries(parts)!, material);
    parts.forEach((part) => part.dispose());
    mesh.receiveShadow = true;
    mesh.raycast = () => {};
    group.add(mesh);
  }
  // Gli originali non sono mai arrivati alla scheda grafica: si possono buttare subito.
  for (const item of spare) {
    const kept = [...layers.values()].some(
      ({ material }) => material === item || Object.values(material).includes(item),
    );
    if (!kept) item.dispose();
  }
  return group;
}
