// La scheda nuda: vetroresina con lo spessore vero, vernice lucida, piste, fori metallizzati e tutti
// i componenti piccoli che non hanno un nome.

import * as THREE from 'three';
import { contactShadow } from '../kit';
import { BOARD, type Component, COMPONENTS, HOLE_PAD, HOLE_RADIUS, HOLES, PACKAGES, S, TOP } from './layout';
import { chamferBox, gullWing, slab, solderCone, strip } from './shapes';
import type { BoardMaps } from './surface';
import {
  assemble,
  chip,
  EPOXY,
  foot,
  GOLD,
  labelAt,
  type Place,
  placer,
  type Shop,
  SOLDER,
  TIN,
} from './workshop';

const MASK = 0x0b4a60;
const FR4 = 0x98985a;
const LAYER = 0x57502c;

/** Contorno visto dall'alto (la y della forma è -z): angoli tondi e uno smussato, per avere un verso. */
function outline(): THREE.Shape {
  const { halfWidth: w, halfDepth: d, corner: r, cut } = BOARD;
  const shape = new THREE.Shape();
  shape.moveTo(-w + r, -d);
  shape.lineTo(w - r, -d);
  shape.quadraticCurveTo(w, -d, w, -d + r);
  shape.lineTo(w, d - r);
  shape.quadraticCurveTo(w, d, w - r, d);
  shape.lineTo(-w + cut, d);
  shape.lineTo(-w, d - cut);
  shape.lineTo(-w, -d + r);
  shape.quadraticCurveTo(-w, -d, -w + r, -d);
  for (const [x, z] of HOLES) {
    const hole = new THREE.Path();
    hole.absarc(x, -z, HOLE_RADIUS, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }
  return shape;
}

/** Toglie la faccia superiore piana: al suo posto va quella disegnata. */
function withoutTop(geometry: THREE.BufferGeometry, height: number): THREE.BufferGeometry {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const keep: number[] = [];
  for (let i = 0; i < position.count; i += 3) {
    const flat = [i, i + 1, i + 2].every((v) => Math.abs(position.getY(v) - height) < 1e-4);
    if (!flat) keep.push(i, i + 1, i + 2);
  }
  const trimmed = new THREE.BufferGeometry();
  for (const [name, source] of [
    ['position', position],
    ['normal', normal],
  ] as const) {
    const values = keep.flatMap((i) => [source.getX(i), source.getY(i), source.getZ(i)]);
    trimmed.setAttribute(name, new THREE.Float32BufferAttribute(values, 3));
  }
  geometry.dispose();
  return trimmed;
}

function substrate(shop: Shop): void {
  const { kit } = shop;
  const shape = outline();
  // Strati di vetroresina e rame: sul fianco si vede com'è fatta.
  const stack = [
    [0.016, 0.052, FR4],
    [0.052, 0.061, LAYER],
    [0.061, 0.11, FR4],
    [0.11, 0.119, LAYER],
    [0.119, TOP - 0.016, FR4],
  ] as const;
  for (const [from, to, color] of stack) kit.add(slab(shape, to - from, 0, 10), color, [0, from, 0]);
  kit.add(slab(shape, 0.016, 0.008, 10), MASK, [0, 0, 0], 'gloss');
  kit.add(withoutTop(slab(shape, 0.016, 0.008, 10), 0.016), MASK, [0, TOP - 0.016, 0], 'gloss');

  const around = shop.high ? 32 : 16;
  for (const [x, z] of HOLES) {
    // Barilotto metallizzato dentro il foro (profilo dall'alto in basso: guarda verso il centro).
    kit.lathe(
      [
        [HOLE_RADIUS + 0.001, TOP + 0.006],
        [HOLE_RADIUS + 0.001, 0],
      ],
      GOLD,
      [x, 0, z],
      'metal',
      around,
    );
    kit.lathe(
      [
        [HOLE_PAD, TOP],
        [HOLE_PAD - 0.012, TOP + 0.008],
        [HOLE_RADIUS + 0.012, TOP + 0.008],
        [HOLE_RADIUS, TOP + 0.002],
      ],
      GOLD,
      [x, 0, z],
      'metal',
      around,
    );
  }
}

/** Corpo scuro con piedini a gabbiano sui lati davanti e dietro. */
function smallOutline(place: Place, item: Component): void {
  if (item.pack === 'sot23') {
    place(chamferBox(0.29, 0.09, 0.14, 0.018), EPOXY, [0, 0.062, 0]);
    for (const pad of PACKAGES.sot23.pads) {
      const side = pad.z > 0 ? 's' : 'n';
      place(gullWing(0.07, 0.055, 0.016, 0.045, side), TIN, [pad.x, 0, pad.z > 0 ? 0.07 : -0.07], 'metal');
      foot(place, pad.x, pad.z > 0 ? 0.14 : -0.14, 0.05, side, 0.022);
    }
    return;
  }
  // SOIC a 8 piedini.
  place(chamferBox(0.49, 0.115, 0.37, 0.025), EPOXY, [0, 0.078, 0]);
  place(new THREE.CylinderGeometry(0.028, 0.028, 0.004, 12), 0x0b0c0e, [-0.17, 0.136, 0.11]);
  for (const pad of PACKAGES.soic8.pads) {
    const side = pad.z > 0 ? 's' : 'n';
    const edge = Math.sign(pad.z) * 0.185;
    place(gullWing(0.13, 0.075, 0.018, 0.045, side), TIN, [pad.x, 0, edge], 'metal');
    foot(place, pad.x, edge + Math.sign(pad.z) * 0.128, 0.05, side, 0.024);
  }
}

function passive(shop: Shop, item: Component): void {
  const [x, z] = item.at;
  const place = placer(shop.kit, x, TOP, z, item.turn);
  const [w, h, d] = PACKAGES[item.pack].body;
  const mark = (color: string, width: number, depth: number, height: number) => {
    if (item.mark) labelAt(shop, item.mark, color, [x, TOP + height + 0.002, z], width, depth, item.turn % 2);
  };

  switch (item.pack) {
    case 'r0402':
    case 'r0603':
    case 'r0805':
      chip(place, item, 0x17191d);
      mark('#d9dde0', w * 0.56, d * 0.82, h + 0.008);
      break;
    case 'c0402':
    case 'c0603':
    case 'c0805':
    case 'c1206':
      chip(place, item, 0xa5805a);
      break;
    case 'tantalum':
      place(chamferBox(w, h, d, 0.035), 0xd09a2c, [0, h / 2 + 0.012, 0]);
      place(chamferBox(0.055, 0.008, d * 0.86, 0.002), 0x5c3308, [-w / 2 + 0.07, h + 0.012, 0]);
      for (const side of [-1, 1]) {
        place(chamferBox(0.05, h * 0.5, d * 0.62, 0.008), TIN, [(side * w) / 2, h * 0.25, 0], 'metal');
        foot(place, side * (w / 2 + 0.022), 0, d * 0.62, side < 0 ? 'w' : 'e', 0.045);
      }
      mark('#3a2206', w * 0.62, d * 0.8, h + 0.012);
      break;
    case 'sod':
      place(chamferBox(w, h, d, 0.022), EPOXY, [0, h / 2 + 0.012, 0]);
      place(chamferBox(0.045, 0.004, d * 0.92, 0.001), 0xc8ccd0, [-w / 2 + 0.06, h + 0.013, 0]);
      for (const side of ['w', 'e'] as const) {
        const sign = side === 'w' ? -1 : 1;
        place(
          strip(
            [
              [0, h * 0.5],
              [0.035, h * 0.5],
              [0.045, 0.012],
              [0.085, 0.012],
            ],
            0.018,
            0.085,
            side,
          ),
          TIN,
          [(sign * w) / 2, 0, 0],
          'metal',
        );
        foot(place, sign * (w / 2 + 0.083), 0, 0.09, side, 0.028);
      }
      break;
    case 'sot23':
      smallOutline(place, item);
      break;
    case 'soic8':
      smallOutline(place, item);
      if (item.mark) labelAt(shop, item.mark, '#aeb4bb', [x, TOP + 0.139, z], 0.27, 0.32);
      break;
    case 'inductor':
      place(chamferBox(w, h, d, 0.09), 0x3b3e44, [0, h / 2 + 0.01, 0]);
      place(new THREE.CylinderGeometry(0.19, 0.19, 0.012, 24), 0x2d3035, [0, h + 0.008, 0]);
      for (const side of [-1, 1]) {
        place(chamferBox(0.06, 0.05, 0.36, 0.008), TIN, [side * (w / 2), 0.025, 0], 'metal');
        foot(place, side * (w / 2 + 0.027), 0, 0.34, side < 0 ? 'w' : 'e', 0.05);
      }
      mark('#d0d4da', 0.28, 0.16, h + 0.016);
      break;
    case 'testpoint':
      place(solderCone(0.042, 0.022, 14), SOLDER, [0, 0, 0], 'metal');
      break;
    default:
      // Piazzole libere e riferimenti ottici: sono solo disegnati.
      break;
  }
}

export function base(shop: Shop, maps: BoardMaps | null): THREE.Group {
  substrate(shop);
  for (const item of COMPONENTS) if (item.part === 'base') passive(shop, item);
  const group = assemble(shop, 'base');

  // La faccia disegnata, con le coordinate immagine uguali alla pianta della scheda.
  const face = new THREE.ShapeGeometry(outline(), 10).rotateX(-Math.PI / 2);
  const position = face.getAttribute('position');
  const uv = face.getAttribute('uv');
  for (let i = 0; i < position.count; i++) {
    uv.setXY(
      i,
      position.getX(i) / (BOARD.halfWidth * 2) + 0.5,
      0.5 - position.getZ(i) / (BOARD.halfDepth * 2),
    );
  }
  face.translate(0, TOP, 0).scale(S, S, S);
  const flat = face.toNonIndexed();
  face.dispose();

  const options: THREE.MeshStandardMaterialParameters = maps
    ? {
        map: maps.map,
        roughnessMap: maps.surface,
        metalnessMap: maps.surface,
        roughness: 1,
        metalness: 1,
        ...(maps.normal ? { normalMap: maps.normal } : {}),
      }
    : { color: MASK, roughness: 0.34 };
  const top = new THREE.Mesh(
    flat,
    shop.high
      ? new THREE.MeshPhysicalMaterial({ ...options, clearcoat: 0.55, clearcoatRoughness: 0.22 })
      : new THREE.MeshStandardMaterial(options),
  );
  top.receiveShadow = true;

  // La scheda appoggia sul tappetino: un'ombra morbida la tiene a terra.
  const shadow = contactShadow(BOARD.halfWidth * 2.12 * S, BOARD.halfDepth * 2.14 * S, -0.0004, 0.5);
  group.add(top, shadow);
  return group;
}
