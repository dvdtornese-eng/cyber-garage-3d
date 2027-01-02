// Gli oggetti del banco «Contatore», costruiti nel codice: contatore, presa multipla, spine con il cavo,
// quattro apparecchi e le due colonne. I Modelli li sostituiranno.

import * as THREE from 'three';
import { contactShadow, createKit, softDisc, type Detail } from '../../explorer/kit';
import { FULL_SCALE, needleAngle } from './logic';

const CREAM = 0xd9d2c1;
const ANTHRACITE = 0x322e28;
const DARK = 0x1b1916;
const STEEL = 0xa7acb1;
const WOOD = 0x77523c;
const ORANGE = 0xfa9f0b;
const RED = 0xc62f28;

/** Colore di spina e cavo: a ogni apparecchio il suo. */
export const PLUG_COLORS: Record<string, number> = {
  led: 0xe8e0cc,
  portatile: 0x8d9095,
  bollitore: RED,
  forno: 0x26231f,
};

/** Una parte che si accende: si regola senza creare niente. */
export interface Lit {
  group: THREE.Group;
  set(on: boolean): void;
  /** Da dove esce il cavo, nelle misure della scena. */
  outlet: THREE.Vector3;
  /** Gli effetti che si muovono (il vapore), senza creare niente. */
  animate?(delta: number): void;
}

function glowing(color: number, glow: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.25,
    emissive: glow,
    emissiveIntensity: 0,
  });
}

function halo(color: number, size: number): THREE.Sprite {
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: softDisc(color, 0.7),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  sprite.scale.setScalar(size);
  sprite.raycast = () => {};
  sprite.visible = false;
  return sprite;
}

const switchOn =
  (material: THREE.MeshStandardMaterial, glow: THREE.Sprite, strength: number) => (on: boolean) => {
    material.emissiveIntensity = on ? strength : 0;
    glow.visible = on;
  };

/** Lampadina LED su un portalampada da banco. */
export function buildLamp(detail: Detail): Lit {
  const group = new THREE.Group();
  const kit = createKit(1, detail);
  kit.cylinder(0.3, 0.1, WOOD, [0, 0.05, 0], 'matte', 32);
  kit.cylinder(0.17, 0.22, ANTHRACITE, [0, 0.21, 0], 'gloss', 28);
  for (const y of [0.34, 0.385, 0.43]) kit.cylinder(0.125, 0.032, STEEL, [0, y, 0], 'metal', 24);
  kit.cylinder(0.14, 0.14, 0xece6d6, [0, 0.52, 0], 'matte', 28);
  for (const a of [0.4, 2.5, 4.4])
    kit.cylinder(0.022, 0.02, STEEL, [Math.cos(a) * 0.24, 0.108, Math.sin(a) * 0.24], 'metal', 8);
  group.add(kit.build('portalampada'), contactShadow(0.85, 0.85));
  const glass = glowing(0xf2eee2, 0xffcf7a);
  const bulb = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        [0.12, 0],
        [0.15, 0.08],
        [0.23, 0.22],
        [0.25, 0.33],
        [0.2, 0.46],
        [0.1, 0.53],
        [0, 0.55],
      ].map(([r, y]) => new THREE.Vector2(r, y)),
      detail === 'high' ? 32 : 18,
    ),
    glass,
  );
  bulb.position.y = 0.58;
  bulb.castShadow = true;
  const glow = halo(0xffc566, 1.5);
  glow.position.y = 0.9;
  group.add(bulb, glow);
  return { group, set: switchOn(glass, glow, 1.6), outlet: new THREE.Vector3(0.24, 0.08, 0.15) };
}

/** Portatile aperto, con la tastiera a tasti veri. */
export function buildLaptop(detail: Detail): Lit {
  const group = new THREE.Group();
  const kit = createKit(1, detail);
  kit.box([0.9, 0.07, 0.62], STEEL, [0, 0.045, 0], 'brushed', 0.03);
  kit.box([0.78, 0.012, 0.3], DARK, [0, 0.082, -0.08], 'matte', 0);
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < 11; col++)
      kit.box(
        [0.058, 0.018, 0.055],
        ANTHRACITE,
        [-0.345 + col * 0.069, 0.093, -0.19 + row * 0.072],
        'matte',
        0,
      );
  kit.box([0.26, 0.008, 0.15], 0x8d9297, [0, 0.083, 0.19], 'gloss', 0);
  const base = kit.build('portatile');
  // La cerniera, coricata lungo il bordo.
  const hinge = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.028, 0.72, 12).rotateZ(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: DARK, roughness: 0.4, metalness: 0.4 }),
  );
  hinge.position.set(0, 0.08, -0.3);
  const lid = new THREE.Group();
  const shell = createKit(1, detail);
  shell.box([0.9, 0.6, 0.035], STEEL, [0, 0.3, -0.02], 'brushed', 0.015);
  shell.box([0.84, 0.53, 0.01], DARK, [0, 0.31, 0.002], 'gloss', 0);
  lid.add(shell.build('coperchio'));
  const glass = glowing(0x15171a, 0xd9c9a0);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.46), glass);
  screen.position.set(0, 0.315, 0.009);
  lid.add(screen);
  // Righe di testo, visibili solo a schermo acceso.
  const lines = new THREE.Group();
  const ink = new THREE.MeshBasicMaterial({ color: 0x3a3226 });
  [0.5, 0.34, 0.56, 0.28, 0.46].forEach((width, i) => {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(width, 0.024), ink);
    line.position.set(-0.33 + width / 2, 0.47 - i * 0.07, 0.011);
    lines.add(line);
  });
  lines.visible = false;
  lid.add(lines);
  lid.position.set(0, 0.08, -0.3);
  lid.rotation.x = -0.26;
  group.add(base, hinge, lid, contactShadow(1.1, 0.8));
  return {
    group,
    set(on) {
      glass.emissiveIntensity = on ? 0.75 : 0;
      lines.visible = on;
    },
    outlet: new THREE.Vector3(0.46, 0.05, -0.05),
  };
}

/** Bollitore d'acciaio sulla sua base, con la spia. */
export function buildKettle(detail: Detail): Lit {
  const group = new THREE.Group();
  const kit = createKit(1, detail);
  kit.cylinder(0.37, 0.1, ANTHRACITE, [0, 0.05, 0], 'matte', 36);
  kit.lathe(
    [
      [0, 0],
      [0.31, 0],
      [0.34, 0.05],
      [0.33, 0.22],
      [0.26, 0.58],
      [0.23, 0.66],
      [0, 0.66],
    ],
    0xb9bcbf,
    [0, 0.11, 0],
    'brushed',
    40,
  );
  kit.cylinder(0.33, 0.06, DARK, [0, 0.14, 0], 'gloss', 36);
  kit.cylinder(0.2, 0.05, DARK, [0, 0.79, 0], 'gloss', 28);
  kit.cylinder(0.05, 0.07, DARK, [0, 0.85, 0], 'rubber', 16);
  // Manico a destra, beccuccio a sinistra.
  kit.tube(
    [
      [0.2, 0.75, 0],
      [0.47, 0.76, 0],
      [0.5, 0.36, 0],
      [0.29, 0.25, 0],
    ],
    0.045,
    DARK,
    'rubber',
  );
  kit.add(
    new THREE.CylinderGeometry(0.045, 0.1, 0.26, 16, 1, true).rotateZ(0.75),
    0xb9bcbf,
    [-0.31, 0.66, 0],
    'brushed',
  );
  kit.box([0.03, 0.34, 0.02], 0x2a2a28, [0, 0.4, 0.305], 'gloss', 0.01);
  group.add(kit.build('bollitore'), contactShadow(0.95, 0.9));
  const glass = glowing(0x4a2e12, 0xff9a1f);
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.045, 0.02), glass);
  lamp.position.set(0, 0.06, 0.372);
  const glow = halo(0xff9a1f, 0.55);
  glow.position.set(0, 0.07, 0.42);
  // Il vapore: quattro sbuffi che salgono dal coperchio, nascosti a bollitore spento.
  const steam = Array.from({ length: 6 }, (_, i) => {
    const puff = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: softDisc(0xffffff, 1),
        transparent: true,
        depthWrite: false,
        opacity: 0,
      }),
    );
    puff.raycast = () => {};
    puff.visible = false;
    puff.position.set(((i % 3) - 1) * 0.07, 0.9, i < 3 ? -0.04 : 0.04);
    puff.userData.phase = i / 6;
    group.add(puff);
    return puff;
  });
  group.add(lamp, glow);
  const lit = switchOn(glass, glow, 2.2);
  let clock = 0;
  return {
    group,
    set(on) {
      lit(on);
      for (const puff of steam) puff.visible = on;
    },
    outlet: new THREE.Vector3(0.05, 0.05, 0.37),
    animate(delta) {
      if (!steam[0]!.visible) return;
      clock += delta * 0.4;
      for (const puff of steam) {
        const t = (clock + puff.userData.phase) % 1;
        puff.position.y = 0.9 + t * 0.9;
        puff.scale.setScalar(0.55 + t * 1.1);
        (puff.material as THREE.SpriteMaterial).opacity = 0.9 * Math.sin(Math.PI * t);
      }
    },
  };
}

/** Forno da banco con sportello a vetro, maniglia e manopole. */
export function buildOven(detail: Detail): Lit {
  const group = new THREE.Group();
  const kit = createKit(1, detail);
  kit.box([1.12, 0.66, 0.62], ANTHRACITE, [0, 0.39, -0.03], 'gloss', 0.05);
  for (const x of [-0.48, 0.48])
    for (const z of [-0.24, 0.18]) kit.cylinder(0.045, 0.07, DARK, [x, 0.035, z], 'rubber', 12);
  kit.box([0.78, 0.5, 0.04], DARK, [-0.12, 0.39, 0.29], 'matte', 0.01);
  for (const y of [0.15, 0.63]) kit.box([0.78, 0.03, 0.05], STEEL, [-0.12, y, 0.31], 'brushed', 0.008);
  for (const x of [-0.5, 0.26]) kit.box([0.03, 0.5, 0.05], STEEL, [x, 0.39, 0.31], 'brushed', 0.008);
  for (const x of [-0.4, 0.16]) kit.box([0.04, 0.035, 0.07], STEEL, [x, 0.58, 0.35], 'brushed', 0.008);
  kit.tube(
    [
      [-0.45, 0.58, 0.385],
      [0.21, 0.58, 0.385],
    ],
    0.022,
    STEEL,
    'metal',
  );
  [0.56, 0.4, 0.24].forEach((y, i) => {
    kit.add(
      new THREE.CylinderGeometry(0.052, 0.06, 0.06, 20).rotateX(Math.PI / 2),
      STEEL,
      [0.41, y, 0.31],
      'brushed',
    );
    kit.box([0.012, 0.05, 0.012], DARK, [0.41 + (i - 1) * 0.012, y + 0.018, 0.346], 'matte', 0);
  });
  // Griglia del forno.
  for (let x = -0.44; x < 0.24; x += 0.09) kit.box([0.012, 0.012, 0.02], STEEL, [x, 0.34, 0.315], 'metal', 0);
  kit.box([0.72, 0.012, 0.012], STEEL, [-0.12, 0.34, 0.322], 'metal', 0);
  group.add(kit.build('forno'), contactShadow(1.35, 0.85));
  const hot = glowing(0x2a140a, 0xff6a14);
  for (const y of [0.22, 0.54]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.028, 0.008), hot);
    bar.position.set(-0.12, y, 0.315);
    group.add(bar);
  }
  const glow = halo(0xff6a14, 1.0);
  glow.position.set(-0.12, 0.38, 0.38);
  group.add(glow);
  return { group, set: switchOn(hot, glow, 2.4), outlet: new THREE.Vector3(-0.58, 0.07, 0.05) };
}

export const APPLIANCES: Record<string, (detail: Detail) => Lit> = {
  led: buildLamp,
  portatile: buildLaptop,
  bollitore: buildKettle,
  forno: buildOven,
};

/** La spina: corpo con la zigrinatura, ghiera e i tre spinotti verso il basso. L'origine è sotto il corpo. */
export function buildPlug(color: number, detail: Detail): THREE.Group {
  const kit = createKit(1, detail);
  kit.cylinder(0.2, 0.2, color, [0, 0.1, 0], 'gloss', 32);
  kit.cylinder(0.215, 0.04, color, [0, 0.025, 0], 'rubber', 32);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    kit.box([0.025, 0.13, 0.025], color, [Math.cos(a) * 0.198, 0.11, Math.sin(a) * 0.198], 'rubber', 0);
  }
  kit.cylinder(0.075, 0.08, color, [0, 0.235, 0], 'rubber', 16);
  for (const x of [-0.085, 0, 0.085]) kit.cylinder(0.024, 0.13, 0xc9a85a, [x, -0.065, 0], 'metal', 10);
  return kit.build('spina');
}

const SEGMENTS = 40;
const SIDES = 8;
const UP = new THREE.Vector3(0, 1, 0);

/** Un cavo che si può ridisegnare mentre la spina si muove, senza creare niente. */
export function createCable(radius: number, color: number) {
  const curve = new THREE.CubicBezierCurve3(
    new THREE.Vector3(),
    new THREE.Vector3(0, 0, 1),
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(1, 0, 1),
  );
  const geometry = new THREE.TubeGeometry(curve, SEGMENTS, radius, SIDES);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.55 }));
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.raycast = () => {};
  const point = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const other = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const position = geometry.getAttribute('position');
  const normals = geometry.getAttribute('normal');
  return {
    mesh,
    curve,
    /** Da chiamare dopo aver spostato i quattro punti della curva. */
    redraw(): void {
      for (let i = 0; i <= SEGMENTS; i++) {
        const u = i / SEGMENTS;
        curve.getPoint(u, point);
        curve.getTangent(u, tangent);
        side.crossVectors(UP, tangent);
        if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
        side.normalize();
        other.crossVectors(tangent, side).normalize();
        for (let j = 0; j <= SIDES; j++) {
          const a = (j / SIDES) * Math.PI * 2;
          normal.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(other, Math.sin(a));
          const n = i * (SIDES + 1) + j;
          normals.setXYZ(n, normal.x, normal.y, normal.z);
          position.setXYZ(
            n,
            point.x + normal.x * radius,
            point.y + normal.y * radius,
            point.z + normal.z * radius,
          );
        }
      }
      position.needsUpdate = true;
      normals.needsUpdate = true;
    },
  };
}

/** La presa multipla, con una presa tonda per ogni spina e la spia. */
export function buildStrip(at: readonly number[], width: number, detail: Detail) {
  const group = new THREE.Group();
  const kit = createKit(1, detail);
  kit.box([width, 0.2, 0.52], CREAM, [0, 0.11, 0], 'gloss', 0.07);
  kit.box([width - 0.14, 0.02, 0.38], 0xcfc7b4, [0, 0.215, 0], 'matte', 0);
  for (const x of at) {
    kit.add(
      new THREE.TorusGeometry(0.215, 0.022, 10, 36).rotateX(Math.PI / 2),
      0xe4ddcc,
      [x, 0.228, 0],
      'gloss',
    );
    kit.cylinder(0.195, 0.006, 0x9d9687, [x, 0.228, 0], 'matte', 32);
    for (const dx of [-0.085, 0, 0.085]) kit.cylinder(0.028, 0.008, DARK, [x + dx, 0.233, 0], 'matte', 12);
  }
  for (const x of [-width / 2 + 0.1, width / 2 - 0.1]) {
    kit.cylinder(0.03, 0.02, STEEL, [x, 0.23, 0], 'metal', 12);
    kit.box([0.036, 0.004, 0.008], DARK, [x, 0.242, 0], 'matte', 0);
  }
  kit.cylinder(0.075, 0.1, ANTHRACITE, [-width / 2 - 0.04, 0.1, 0], 'rubber', 16);
  group.add(kit.build('multipresa'), contactShadow(width + 0.35, 0.8));
  return group;
}

/** Il quadrante: scala in chilowatt, zona rossa e tacca a `limit`. */
function dialTexture(limit: number, unit: string): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const pen = canvas.getContext('2d')!;
  const c = size / 2;
  pen.fillStyle = '#efe7d2';
  pen.fillRect(0, 0, size, size);
  // Sul canvas gli angoli partono da destra: l'ago a 0 guarda in alto.
  const angle = (watts: number) => -Math.PI / 2 - needleAngle(watts);
  const arc = (from: number, to: number, color: string, radius: number, thick: number) => {
    pen.beginPath();
    pen.strokeStyle = color;
    pen.lineWidth = thick;
    pen.arc(c, c, radius, angle(from), angle(to));
    pen.stroke();
  };
  arc(0, limit, '#241a10', 214, 5);
  arc(limit, FULL_SCALE, '#d8322a', 198, 36);
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  for (let watts = 0; watts <= FULL_SCALE; watts += 250) {
    const a = angle(watts);
    const major = watts % 1000 === 0;
    pen.beginPath();
    pen.strokeStyle = '#241a10';
    pen.lineWidth = major ? 9 : 4;
    pen.moveTo(c + Math.cos(a) * 214, c + Math.sin(a) * 214);
    pen.lineTo(c + Math.cos(a) * (major ? 180 : 197), c + Math.sin(a) * (major ? 180 : 197));
    pen.stroke();
    if (major) {
      pen.fillStyle = watts > limit ? '#b3241d' : '#241a10';
      pen.font = '700 56px system-ui, sans-serif';
      pen.fillText(String(watts / 1000), c + Math.cos(a) * 140, c + Math.sin(a) * 140);
    }
  }
  // La tacca rossa del limite, la cosa che si deve vedere da lontano.
  const a = angle(limit);
  pen.beginPath();
  pen.strokeStyle = '#d8322a';
  pen.lineWidth = 18;
  pen.moveTo(c + Math.cos(a) * 158, c + Math.sin(a) * 158);
  pen.lineTo(c + Math.cos(a) * 236, c + Math.sin(a) * 236);
  pen.stroke();
  pen.fillStyle = '#241a10';
  pen.font = '700 40px system-ui, sans-serif';
  pen.fillText(unit, c, c + 122);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Il contatore: cassetta, quadrante con l'ago, levetta e spia. L'origine è a terra, al centro. */
export function buildMeter(limit: number, unit: string, detail: Detail) {
  const group = new THREE.Group();
  const kit = createKit(1, detail);
  // La tavola di legno su cui è avvitato.
  kit.box([2.5, 2.22, 0.12], WOOD, [0, 1.11, -0.24], 'matte', 0.03);
  for (const x of [-1.15, 1.15])
    for (const y of [0.12, 2.1]) kit.cylinder(0.045, 0.03, STEEL, [x, y, -0.17], 'metal', 12);
  kit.box([2.2, 1.86, 0.34], 0xc9c0ac, [0, 1.12, -0.03], 'matte', 0.12);
  kit.box([2.06, 1.72, 0.04], CREAM, [0, 1.12, 0.14], 'gloss', 0.015);
  const dial = new THREE.Vector3(-0.32, 1.3, 0.165);
  kit.add(new THREE.TorusGeometry(0.665, 0.05, 12, 56), ANTHRACITE, [dial.x, dial.y, 0.19], 'gloss');
  kit.box([0.5, 1.2, 0.04], ANTHRACITE, [0.72, 1.12, 0.17], 'matte', 0.015);
  kit.box([0.12, 0.62, 0.03], DARK, [0.72, 1.12, 0.195], 'matte', 0.01);
  // La finestrella dei watt e le feritoie.
  kit.box([1.08, 0.34, 0.05], ANTHRACITE, [dial.x, 0.43, 0.17], 'matte', 0.015);
  for (let i = 0; i < 5; i++) kit.box([0.04, 0.14, 0.02], DARK, [0.55 + i * 0.085, 0.38, 0.165], 'matte', 0);
  for (const x of [-0.93, 0.93])
    for (const y of [0.37, 1.87]) {
      kit.cylinder(0.04, 0.012, STEEL, [x, y, 0.16], 'metal', 12);
      kit.add(new THREE.BoxGeometry(0.05, 0.01, 0.01), DARK, [x, y + 0.008, 0.162], 'matte');
    }
  const face = new THREE.Mesh(
    new THREE.CircleGeometry(0.64, 56),
    new THREE.MeshStandardMaterial({ map: dialTexture(limit, unit), roughness: 0.75 }),
  );
  face.position.copy(dial);
  const needle = new THREE.Group();
  const hand = new THREE.Mesh(
    new THREE.ConeGeometry(0.035, 0.68, 12).translate(0, 0.24, 0).scale(1, 1, 0.35),
    new THREE.MeshStandardMaterial({ color: 0x1b1916, roughness: 0.35 }),
  );
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.085, 0.06, 24).rotateX(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: STEEL, roughness: 0.3, metalness: 0.8 }),
  );
  needle.add(hand, hub);
  needle.position.set(dial.x, dial.y, 0.2);
  needle.rotation.z = needleAngle(0);
  const lever = new THREE.Group();
  const arm = createKit(1, detail);
  arm.box([0.07, 0.08, 0.28], STEEL, [0, 0, 0.14], 'brushed', 0.015);
  arm.box([0.3, 0.15, 0.14], ORANGE, [0, 0, 0.32], 'gloss', 0.05);
  lever.add(arm.build('levetta'));
  lever.position.set(0.72, 1.12, 0.17);
  lever.userData.pick = { lever: true };
  const pilot = glowing(0x2c3a12, 0x8fdc14);
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.055, 20, 14), pilot);
  dot.position.set(0.72, 1.86, 0.18);
  const shade = contactShadow(2.8, 0.9);
  shade.position.z = -0.1;
  group.add(kit.build('contatore'), face, needle, lever, dot, shade);
  return { group, needle, lever, pilot, dial };
}

/** Una colonna di consumo: base, vetro, liquido che sale e tacche ogni 25 wattora. */
export function buildColumn(color: number, height: number, detail: Detail) {
  const group = new THREE.Group();
  const kit = createKit(1, detail);
  kit.cylinder(0.27, 0.14, ANTHRACITE, [0, 0.07, 0], 'gloss', 32);
  kit.cylinder(0.2, 0.04, STEEL, [0, 0.16, 0], 'metal', 32);
  kit.cylinder(0.2, 0.06, STEEL, [0, height + 0.24, 0], 'metal', 32);
  kit.box([0.03, height + 0.05, 0.03], STEEL, [-0.22, 0.17 + height / 2, 0], 'brushed', 0.008);
  for (let i = 1; i <= 4; i++)
    kit.box([0.09, 0.014, 0.02], 0xefe7d2, [-0.18, 0.18 + (height * i) / 4, 0.03], 'matte', 0);
  group.add(kit.build('colonna'), contactShadow(0.75, 0.75));
  const liquid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.135, 0.135, 1, 28).translate(0, 0.5, 0),
    new THREE.MeshStandardMaterial({ color, roughness: 0.3, emissive: color, emissiveIntensity: 0.22 }),
  );
  liquid.position.y = 0.18;
  const glass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.17, 0.17, height + 0.04, 28, 1, true).translate(0, (height + 0.04) / 2, 0),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.06,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    }),
  );
  glass.position.y = 0.18;
  const level = new THREE.Mesh(
    new THREE.TorusGeometry(0.19, 0.022, 8, 40).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xb8ff3a, toneMapped: false }),
  );
  level.visible = false;
  group.add(liquid, glass, level);
  return { group, liquid, level };
}
