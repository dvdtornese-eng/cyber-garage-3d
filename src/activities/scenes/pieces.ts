// I componenti che si posano sul banco: LED, resistenza e fili con i connettori Dupont.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createKit, softDisc, type Kit } from '../../explorer/kit';
import { disposeTree } from '../../rendering/dispose';
import { terminalPoint, TOP } from './layout';
import { groundShadow } from './surfaces';
import type { Terminal } from './types';

export { createBreadboard } from './breadboard';
export { createSource, type SourcePiece } from './source';

const TIN = 0xd4d9df;
const BLACK = 0x14161b;
export const WIRE_COLORS = { red: 0xd4222f, black: 0x1a1d24 } as const;
const BANDS: Record<number, readonly [number, number, number]> = {
  10: [0x6a3a14, 0x0c0c0e, 0x0c0c0e],
  330: [0xf26a0c, 0xf26a0c, 0x6a3a14],
  10000: [0x6a3a14, 0x0c0c0e, 0xf26a0c],
};

const at = (terminal: Terminal) => new THREE.Vector3(...terminalPoint(terminal));
const vec = (p: THREE.Vector3): [number, number, number] => [p.x, p.y, p.z];
const isPin = (terminal: Terminal) => terminal.startsWith('pin-');

/** Reofori stagnati: un poco meno specchianti del metallo pieno, o nell'ombra diventano neri. */
function tinned(kit: Kit, name: string): THREE.Group {
  const group = kit.build(name);
  for (const mesh of group.children as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[]) {
    Object.assign(mesh.material, { metalness: 0.72, roughness: 0.34, envMapIntensity: 1.7 });
    mesh.castShadow = false;
  }
  return group;
}

// ---- fili ----

/** Dove il filo esce dal connettore. */
function plugTop(terminal: Terminal): THREE.Vector3 {
  const p = at(terminal);
  p.y += isPin(terminal) ? 0.22 : 0.68;
  return p;
}

/** La guaina: esce dritta dai due connettori e fa un arco morbido. */
function cableCurve(from: Terminal, to: Terminal): THREE.CubicBezierCurve3 {
  const a = plugTop(from);
  const b = plugTop(to);
  const span = b.clone().sub(a).setY(0);
  const length = span.length();
  const rise = 0.3 + Math.min(0.85, length * 0.13);
  const lean = span.clone().multiplyScalar(0.14);
  // Un filo vero non sta mai in un piano: si scosta un poco di lato.
  const sway = new THREE.Vector3(-span.z, 0, span.x).multiplyScalar(0.07);
  return new THREE.CubicBezierCurve3(
    a,
    a
      .clone()
      .add(lean)
      .add(sway)
      .setY(a.y + rise),
    b
      .clone()
      .sub(lean)
      .add(sway)
      .setY(b.y + rise),
    b,
  );
}

/** Tutta la strada della corrente lungo un filo, connettori compresi. */
export function wireCurve(from: Terminal, to: Terminal): THREE.CurvePath<THREE.Vector3> {
  const path = new THREE.CurvePath<THREE.Vector3>();
  path.add(new THREE.LineCurve3(at(from), plugTop(from)));
  path.add(cableCurve(from, to));
  path.add(new THREE.LineCurve3(plugTop(to), at(to)));
  return path;
}

/** Connettore Dupont: femmina sui piedini della sorgente, maschio (con la punta di metallo) nei fori. */
function plug(terminal: Terminal, color: number): THREE.Group {
  const top = plugTop(terminal);
  const height = 0.56;
  const kit = createKit();
  const [x, y, z] = vec(top);
  kit.box([0.23, height, 0.23], BLACK, [x, y - height / 2, z], 'gloss', 0.022);
  // La finestrella con la linguetta di metallo crimpata dentro.
  kit.box([0.11, 0.13, 0.008], 0x050506, [x, y - height + 0.19, z + 0.115], 'gloss');
  kit.box([0.06, 0.09, 0.01], 0xbfa46a, [x, y - height + 0.19, z + 0.117], 'gloss');
  kit.box([0.13, 0.03, 0.01], 0x30343c, [x, y - 0.1, z + 0.115], 'gloss');
  // La guaina che entra nel connettore.
  kit.cylinder(0.076, 0.07, color, [x, y + 0.025, z], 'gloss', 14);
  if (!isPin(terminal)) {
    kit.box([0.07, 0.34, 0.07], TIN, [x, y - height - 0.16, z], 'metal', 0.01);
    kit.box([0.11, 0.05, 0.11], TIN, [x, y - height - 0.015, z], 'metal', 0.01);
  }
  const group = kit.build('connettore');
  for (const mesh of group.children) if (mesh.userData.finish === 'metal') mesh.castShadow = false;
  return group;
}

function sheath(curve: THREE.Curve<THREE.Vector3>, color: number, segments = 64): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.TubeGeometry(curve, segments, 0.068, 12),
    new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.34,
      clearcoat: 0.55,
      clearcoatRoughness: 0.2,
    }),
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Figli: guaina (con `grow`, si disegna da un capo all'altro), primo connettore, secondo connettore. */
export function createWire(from: Terminal, to: Terminal, color: number): THREE.Group {
  const group = new THREE.Group();
  const cable = sheath(cableCurve(from, to), color);
  cable.userData.grow = true;
  group.add(cable, plug(from, color), plug(to, color));
  return group;
}

/** Matassa di un ponticello, con i due connettori appoggiati: per il vassoio. Il fondo è a y = 0. */
export function createCoil(color: number): THREE.Group {
  const group = new THREE.Group();
  const points = Array.from({ length: 90 }, (_, i) => {
    const t = i / 89;
    const angle = t * Math.PI * 2 * 2.6 + 0.6;
    const radius = 0.33 + Math.sin(t * 17) * 0.025;
    return new THREE.Vector3(Math.cos(angle) * radius, 0.07 + t * 0.1, Math.sin(angle) * radius * 0.92);
  });
  group.add(sheath(new THREE.CatmullRomCurve3(points), color, 120));
  for (const [end, next, side] of [
    [points[0]!, points[1]!, -1],
    [points[points.length - 1]!, points[points.length - 2]!, 1],
  ] as const) {
    const kit = createKit();
    kit.box([0.2, 0.2, 0.46], BLACK, [0, 0, 0.22], 'gloss', 0.022);
    kit.box([0.06, 0.06, 0.2], TIN, [0, 0, 0.53], 'metal', 0.01);
    const tip = kit.build(side < 0 ? 'capo-a' : 'capo-b');
    // Il connettore continua nella direzione del filo.
    const away = end.clone().sub(next).setY(0).normalize();
    tip.position.copy(end);
    tip.rotation.y = Math.atan2(away.x, away.z);
    group.add(tip);
  }
  return group;
}

// ---- LED ----

const LENS = { radius: 0.34, wall: 0.3, rim: 0.09, base: 0.72 } as const;

export interface LedPiece {
  group: THREE.Group;
  /** Dove mettere la luce che il LED getta attorno. */
  lightAt: THREE.Vector3;
  /** `level` da 0 (spento) a 1 (acceso). */
  glow(level: number): void;
}

function lensProfile(): THREE.Vector2[] {
  const { radius, wall, rim } = LENS;
  const points = [new THREE.Vector2(radius, rim), new THREE.Vector2(radius, rim + wall)];
  for (let i = 1; i <= 10; i++) {
    const angle = (i / 10) * (Math.PI / 2);
    points.push(new THREE.Vector2(Math.cos(angle) * radius, rim + wall + Math.sin(angle) * radius));
  }
  return points;
}

/** Resina colorata: si vede attraverso, e più densa sui bordi. Senza `transmission`, che costa troppo. */
function resin(): THREE.MeshPhysicalMaterial {
  const material = new THREE.MeshPhysicalMaterial({
    color: 0xd4161a,
    roughness: 0.1,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
    envMapIntensity: 1.4,
    // Si vede anche la faccia interna, che dà spessore, con un disegno solo.
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float edge = pow(1.0 - saturate(dot(normal, geometryViewDir)), 1.6);
      diffuseColor.a = saturate(diffuseColor.a + edge * 0.42 * step(0.01, diffuseColor.a));
      #include <opaque_fragment>`,
    );
  };
  return material;
}

/** La testa del LED, con il lato piatto e il catodo verso +x. L'origine è sotto la flangia. */
function ledHead(): { head: THREE.Group; lens: THREE.MeshPhysicalMaterial; die: THREE.MeshBasicMaterial } {
  const head = new THREE.Group();
  const { radius, rim } = LENS;

  // Dentro la resina: l'incudine (catodo, più grande) con il chip, il montante dell'anodo e il filo d'oro.
  const kit = createKit();
  kit.box([0.075, 0.3, 0.075], TIN, [0.11, rim + 0.14, 0], 'metal', 0.01);
  const anvil = new THREE.CylinderGeometry(0.16, 0.06, 0.14, 4).rotateY(Math.PI / 4);
  anvil.scale(1.15, 1, 0.8);
  kit.add(anvil, TIN, [0.045, rim + 0.34, 0], 'metal');
  kit.box([0.07, 0.4, 0.075], TIN, [-0.16, rim + 0.19, 0], 'metal', 0.01);
  kit.box([0.11, 0.05, 0.08], TIN, [-0.14, rim + 0.41, 0], 'metal', 0.01);
  kit.tube(
    [
      [-0.12, rim + 0.43, 0],
      [-0.05, rim + 0.53, 0],
      [0.02, rim + 0.43, 0],
    ],
    0.007,
    0xffd98a,
  );
  const inner = kit.build('interno');
  inner.children.forEach((child) => (child.castShadow = false));
  head.add(inner);

  const die = new THREE.MeshBasicMaterial({ color: 0x5a2014, toneMapped: false });
  const chip = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.035, 0.085), die);
  chip.position.set(0.03, rim + 0.425, 0);
  head.add(chip);

  // Flangia: un disco smussato con la tacca piatta dalla parte del catodo.
  const collarRadius = radius * 1.15;
  const notch = Math.acos((radius * 1.02) / collarRadius);
  const outline = new THREE.Shape();
  outline.absarc(0, 0, collarRadius, notch, Math.PI * 2 - notch, false);
  outline.closePath();
  const flange = new THREE.ExtrudeGeometry(outline, {
    depth: rim - 0.03,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
    curveSegments: 24,
  }).rotateX(-Math.PI / 2);
  flange.translate(0, 0.015, 0);

  // Cupola e flangia sono un unico pezzo di resina.
  const dome = new THREE.LatheGeometry(lensProfile(), 36);
  const flat = dome.toNonIndexed();
  const shell = mergeGeometries([flat, flange])!;
  for (const part of [dome, flat, flange]) part.dispose();
  const lens = resin();
  const body = new THREE.Mesh(shell, lens);
  body.renderOrder = 2;
  body.castShadow = true;
  head.add(body);
  return { head, lens, die };
}

function glowSprite(color: number, size: number): THREE.Sprite {
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: softDisc(color),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    }),
  );
  sprite.scale.setScalar(size);
  sprite.renderOrder = 3;
  sprite.raycast = () => {};
  return sprite;
}

/** `loose` è il LED ancora nel vassoio: gambe dritte, la lunga è l'anodo, niente segni sul banco. */
export function createLed(anode: Terminal, cathode: Terminal, loose = false): LedPiece {
  const group = new THREE.Group();
  const a = at(anode);
  const c = at(cathode);
  const middle = a.clone().add(c).multiplyScalar(0.5);
  const baseY = TOP + LENS.base;
  const toward = c.clone().sub(a).setY(0);
  if (toward.lengthSq() === 0) toward.set(1, 0, 0);
  toward.normalize();

  const { head, lens, die } = ledHead();
  head.position.set(middle.x, baseY, middle.z);
  head.rotation.y = Math.atan2(-toward.z, toward.x);
  group.add(head);
  const center = new THREE.Vector3(middle.x, baseY + LENS.rim + LENS.wall * 0.9, middle.z);

  const kit: Kit = createKit();
  const spread = 0.15;
  const attach = (side: number, y: number) =>
    new THREE.Vector3(middle.x, y, middle.z).addScaledVector(toward, side * spread);
  if (loose) {
    for (const [side, length] of [
      [-1, 0.9],
      [1, 0.7],
    ] as const) {
      const start = attach(side, baseY + 0.02);
      kit.tube([vec(start), vec(start.clone().setY(baseY - length))], 0.032, TIN, 'metal');
    }
  } else {
    // La gamba lunga (+) fa un gomito, così si riconosce anche a LED montato.
    for (const [foot, side] of [
      [a, -1],
      [c, 1],
    ] as const) {
      const points = [
        foot.clone().setY(TOP - 0.14),
        foot.clone().setY(TOP + 0.3),
        attach(side, baseY - 0.2),
        attach(side, baseY + 0.02),
      ];
      if (side < 0) {
        const knee = points[1]!.clone().lerp(points[2]!, 0.5).addScaledVector(toward, -0.14);
        points.splice(2, 0, knee);
      }
      kit.tube(points.map(vec), 0.036, TIN, 'metal');
    }
  }
  group.add(tinned(kit, 'gambe'));

  // Nel vassoio è solo il componente: niente bagliori né segni sul banco.
  if (loose) return { group, glow: () => {}, lightAt: center };

  const halo = glowSprite(0xff2410, 2.5);
  halo.position.copy(center);
  const spark = glowSprite(0xff9a72, 0.8);
  spark.position.copy(center).y += 0.08;
  group.add(halo, spark);

  // La macchia di luce rossa sul piano attorno.
  const pool = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 3.4).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: softDisc(0xff2a18),
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    }),
  );
  pool.position.set(middle.x, TOP + 0.012, middle.z);
  pool.raycast = () => {};
  group.add(pool);

  // Anellino sul piede dell'anodo.
  const mark = new THREE.Mesh(
    new THREE.TorusGeometry(0.15, 0.022, 8, 32).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffbe3d, toneMapped: false }),
  );
  mark.position.copy(a).y += 0.03;
  group.add(mark, groundShadow(1.3, 1.1, middle.x + 0.14, TOP + 0.007, middle.z + 0.08, 0.4));

  const off = new THREE.Color(0x5a2014);
  const on = new THREE.Color(0xfff1d6);
  const glow = (level: number) => {
    lens.emissive.setRGB(level, level * 0.02, level * 0.01);
    lens.emissiveIntensity = 0.85;
    lens.opacity = 0.6 + level * 0.16;
    die.color.lerpColors(off, on, level);
    halo.material.opacity = level * 0.5;
    spark.material.opacity = level * 0.75;
    pool.material.opacity = level * 0.55;
    halo.visible = spark.visible = pool.visible = level > 0.01;
  };
  glow(0);
  // La luce sta appena sopra la cupola: dentro, sbiancherebbe la resina.
  return { group, glow, lightAt: center.clone().setY(center.y + 0.7) };
}

// ---- resistenza ----

/** Corpo "a osso": più grosso alle due teste, con le fasce colorate dipinte sulla superficie. */
function resistorBody(length: number, ohms: number, small: boolean): THREE.Mesh {
  const half = length / 2;
  const [head, waist] = [0.195, 0.158];
  const radius = (y: number) => {
    const inward = half - Math.abs(y);
    if (inward < 0.1) return 0.05 + (head - 0.05) * Math.sin((inward / 0.1) * (Math.PI / 2)) ** 0.7;
    const slope = THREE.MathUtils.smoothstep(inward, length * 0.21, length * 0.29);
    return head + (waist - head) * slope;
  };
  // Nel vassoio è piccola e ripetuta: bastano meno triangoli.
  const steps = small ? 60 : 120;
  const profile = [new THREE.Vector2(0, -half)];
  for (let i = 0; i <= steps; i++) {
    const y = -half + (i / steps) * length;
    profile.push(new THREE.Vector2(radius(y), y));
  }
  profile.push(new THREE.Vector2(0, half));
  const segments = small ? 18 : 28;
  const geometry = new THREE.LatheGeometry(profile, segments);

  // Prima cifra, seconda, moltiplicatore, poi staccata la tolleranza (oro).
  const [first, second, times] = BANDS[ohms] ?? [0xd9b47c, 0xd9b47c, 0xd9b47c];
  const bands: readonly [number, number][] = [
    [-0.32, first],
    [-0.16, second],
    [0, times],
    [0.3, 0xc9992e],
  ];
  const colors = new Float32Array(geometry.getAttribute('position').count * 3);
  const tone = new THREE.Color();
  profile.forEach((point, j) => {
    const band = bands.find(([where]) => Math.abs(point.y / length - where) < 0.042);
    tone.setHex(band ? band[1] : 0xd8b178);
    for (let i = 0; i <= segments; i++) colors.set([tone.r, tone.g, tone.b], (i * profile.length + j) * 3);
  });
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.38,
      clearcoat: 0.6,
      clearcoatRoughness: 0.2,
    }),
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.name = 'corpo';
  return mesh;
}

/** `loose` è la resistenza nel vassoio, con i reofori ancora dritti. */
export function createResistor(from: Terminal, to: Terminal, ohms: number, loose = false): THREE.Group {
  const a = at(from);
  const b = at(to);
  const height = TOP + 0.36;
  const along = b.clone().sub(a).setY(0);
  if (along.lengthSq() === 0) along.set(1, 0, 0);
  const span = along.length();
  along.normalize();
  const length = Math.min(1.1, span * 0.66) || 0.5;
  const center = a.clone().add(b).multiplyScalar(0.5).setY(height);
  const group = new THREE.Group();

  const kit = createKit();
  for (const [foot, side] of [
    [a, -1],
    [b, 1],
  ] as const) {
    const cap = center.clone().addScaledVector(along, side * (length / 2 - 0.04));
    const points = loose
      ? [center.clone().addScaledVector(along, side * 0.68), cap]
      : [foot.clone().setY(TOP - 0.14), foot.clone().setY(height), cap];
    kit.tube(points.map(vec), 0.033, TIN, 'metal');
  }
  group.add(tinned(kit, 'reofori'));

  const body = resistorBody(length, ohms, loose);
  body.position.copy(center);
  body.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), along);
  group.add(body);
  if (!loose) {
    const angle = Math.atan2(-along.z, along.x);
    group.add(groundShadow(length + 0.55, 0.66, center.x + 0.08, TOP + 0.008, center.z + 0.09, 0.45, angle));
  }
  return group;
}

export function replace<T extends THREE.Object3D>(
  parent: THREE.Object3D,
  old: T | null,
  next: T | null,
): T | null {
  if (old) {
    parent.remove(old);
    disposeTree(old);
  }
  if (next) parent.add(next);
  return next;
}
