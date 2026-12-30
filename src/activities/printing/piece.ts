// Il gancio per le cuffie, costruito a strati: base, colonna, braccio che sporge e il suo sostegno.
// Misure in metri, come la stampante: l'origine è al centro della base, sul piatto.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const TALL = 0.05;
const WIDE = 0.066;
const LEFT = -0.03;
const POST = 0.016;
const REACH = 0.032;
/** Il sostegno sta sotto la punta del braccio. */
const PROP = 0.024;

export interface PieceLook {
  /** In quanti strati è tagliato. */
  layers: number;
  /** Quanti se ne vedono, dal basso. */
  shown: number;
  /** Fessura fra uno strato e l'altro, da 0 a 1. */
  gap: number;
  supports: boolean;
  /** Senza sostegno il braccio si affloscia. */
  sag: boolean;
  /** Tagliato a metà, con il riempimento in vista. */
  inside: 'none' | 'light' | 'full' | null;
  warp: boolean;
  strings: boolean;
}

/** Fin dove arriva a destra lo strato all'altezza `y` (da 0 a 1). */
function right(y: number): number {
  if (y < 0.15) return WIDE / 2;
  if (y < 0.55) return LEFT + POST;
  if (y >= 0.85) return REACH;
  const t = (y - 0.55) / 0.3;
  return LEFT + POST + (REACH - LEFT - POST) * (1 - Math.sqrt(1 - t * t));
}

const depth = (y: number) => (y < 0.15 ? 0.04 : 0.014);

export interface PieceMaterials {
  plastic: THREE.Material;
  prop: THREE.Material;
  dark: THREE.Material;
}

export function createMaterials(): PieceMaterials {
  return {
    plastic: new THREE.MeshPhysicalMaterial({ color: 0xe8740c, roughness: 0.34, clearcoat: 0.4 }),
    prop: new THREE.MeshStandardMaterial({ color: 0xf2d7a8, roughness: 0.55 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x3a1d05, roughness: 0.9 }),
  };
}

/** Il pezzo com'è descritto: chi lo sostituisce libera le geometrie del precedente. */
export function buildPiece(look: PieceLook, materials: PieceMaterials): THREE.Group {
  const group = new THREE.Group();
  const high = TALL / (look.layers || 1);
  const thick = high * (1 - look.gap);
  const box = (
    material: THREE.Material,
    from: number,
    to: number,
    y: number,
    height: number,
    z: number,
    wide: number,
    region = '',
    bend?: (x: number) => number,
  ) => {
    if (to - from <= 0) return;
    const centre = (from + to) / 2;
    const geometry = bend
      ? new THREE.BoxGeometry(to - from, height, wide, 16)
      : new RoundedBoxGeometry(to - from, height, wide, 2, Math.min(height, wide, to - from) * 0.28);
    if (bend) {
      const points = geometry.getAttribute('position');
      for (let v = 0; v < points.count; v++) points.setY(v, points.getY(v) + bend(centre + points.getX(v)));
      geometry.computeVertexNormals();
    }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(centre, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.spot = region;
    group.add(mesh);
  };

  if (look.layers === 0) {
    // Il disegno prima del taglio: un solido liscio, senza strati.
    const outline = new THREE.Shape();
    outline.moveTo(LEFT, TALL * 0.15);
    outline.lineTo(LEFT + POST, TALL * 0.15);
    for (let y = 0.55; y <= 0.851; y += 0.01) outline.lineTo(right(Math.min(y, 0.849)), TALL * y);
    outline.lineTo(REACH, TALL);
    outline.lineTo(LEFT, TALL);
    const wide = depth(1);
    const solid = new THREE.Mesh(
      new THREE.ExtrudeGeometry(outline, { depth: wide, bevelEnabled: false }),
      materials.plastic,
    );
    solid.position.z = -wide / 2;
    solid.castShadow = solid.receiveShadow = true;
    group.add(solid);
    box(materials.plastic, -WIDE / 2, WIDE / 2, TALL * 0.075, TALL * 0.15, 0, depth(0));
  }

  for (let i = 0; i < Math.min(look.shown, look.layers); i++) {
    const mid = (i + 0.5) / look.layers;
    const base = mid < 0.15;
    const from = base ? -WIDE / 2 : LEFT;
    const to = right(mid);
    const y = i * high + thick / 2;
    const region = base ? 'corners' : mid >= 0.8 ? 'top' : '';
    // Gli angoli sollevati piegano la base, il braccio senza sostegno cede.
    const bend =
      base && look.warp
        ? (x: number) => 0.008 * Math.pow(Math.abs(x) / (WIDE / 2), 4)
        : !base && look.sag && to > LEFT + POST
          ? (x: number) => -0.012 * Math.pow(Math.max(0, x - LEFT - POST) / (REACH - LEFT - POST), 1.6)
          : undefined;
    const wide = depth(mid);
    if (look.inside === null) box(materials.plastic, from, to, y, thick, 0, wide, region, bend);
    else {
      // Mezzo pezzo: dietro resta pieno, sul taglio si vedono pareti, riempimento e strati pieni.
      box(materials.plastic, from, to, y, thick, -wide * 0.35, wide * 0.3, region);
      const front = -wide * 0.1;
      const deep = wide * 0.2;
      const cut = (a: number, b: number) => box(materials.plastic, a, b, y, thick, front, deep, region);
      if (look.inside === 'full' || i < 1 || i >= look.layers - 1) cut(from, to);
      else {
        box(materials.dark, from, to, y, thick, -wide * 0.2 + 0.0003, 0.0006, region);
        cut(from, from + 0.0018);
        cut(to - 0.0018, to);
        // Il reticolo: nervature che si spostano di strato in strato e disegnano rombi.
        if (look.inside === 'light')
          for (let x = from - 0.01 + (i % 4) * 0.0025; x < to; x += 0.01)
            for (const rib of [x, from + to - x])
              if (rib > from + 0.002 && rib < to - 0.003) cut(rib, rib + 0.0014);
      }
    }
    // Il sostegno: una colonnina sottile che arriva fin sotto il braccio.
    if (look.supports && !base && mid < 0.82 && right(mid) < PROP - 0.004)
      box(materials.prop, PROP - 0.003, PROP + 0.003, y, thick * 0.8, 0, 0.006, 'gap');
  }

  if (look.strings) {
    const material = new THREE.MeshStandardMaterial({ color: 0xffa94d, roughness: 0.3 });
    group.userData.own = material;
    for (let i = 0; i < 7; i++) {
      const y = TALL * (0.22 + i * 0.07);
      const a = new THREE.Vector3(right(y / TALL), y, ((i % 3) - 1) * 0.003);
      const b = new THREE.Vector3(PROP - 0.003, y + 0.002 * (i % 2 ? 1 : -1), 0);
      const middle = a.clone().lerp(b, 0.5);
      middle.y -= 0.0035;
      const line = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, middle, b), 12, 0.00035, 5),
        material,
      );
      line.userData.spot = 'gap';
      group.add(line);
    }
  }
  return group;
}

export function disposePiece(piece: THREE.Group): void {
  piece.traverse((node) => {
    if (node instanceof THREE.Mesh) node.geometry.dispose();
  });
  (piece.userData.own as THREE.Material | undefined)?.dispose();
  piece.removeFromParent();
}
