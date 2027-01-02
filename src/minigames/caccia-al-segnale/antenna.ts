// L'antenna a pettine in mano al personaggio, con il misuratore a tacche sul manico.
// Il gioco «a piedi» non riceve la scena del posto: la si prende dal fotogramma di una foto, con il
// richiamo pubblico di three.js. Il resto sta sotto il giocatore, e lo segue da sé.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Walker } from '../../contracts';

/** Dove si punta il braccio destro, nelle direzioni del personaggio (fronte +Z, destra -X). */
const ARM = {
  upper: new THREE.Vector3(-0.5, -0.8, 0.12).normalize(),
  lower: new THREE.Vector3(-0.22, 0.02, 1).normalize(),
};
/** Senza le ossa della mano (personaggio di riserva): dove sta il pugno. */
const FIST = new THREE.Vector3(-0.4, 1.18, 0.32);
const LIT = '#b8ff3a';
const UNLIT = '#566080';
/** Il vano delle tacche, sulla faccia rivolta a chi gioca. */
const FACE = { width: 0.095, bottom: 0.085, height: 0.215, z: -0.024 };

function worldOf(walker: Walker): THREE.Scene | null {
  const proto = THREE.Scene.prototype;
  let found: THREE.Scene | null = null;
  // Il secondo valore è la scena che si sta disegnando.
  proto.onBeforeRender = (_renderer, scene) => {
    const drawn = scene as THREE.Scene;
    if (drawn.getObjectByName('player')) found = drawn;
  };
  try {
    walker.photo([0, 2, 0], [0, 2, 1], 2, 2);
  } finally {
    // Si torna al richiamo vuoto di ogni oggetto.
    Reflect.deleteProperty(proto, 'onBeforeRender');
  }
  return found;
}

/** Un tubo dritto fra due punti. */
function rod(from: THREE.Vector3, to: THREE.Vector3, radius: number): THREE.BufferGeometry {
  const along = to.clone().sub(from);
  const geometry = new THREE.CylinderGeometry(radius, radius, along.length(), 8);
  geometry.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize()),
  );
  const middle = from.clone().add(to).multiplyScalar(0.5);
  return geometry.translate(middle.x, middle.y, middle.z);
}

/** Origine nel pugno, punta verso +Z. */
function build(total: number) {
  const group = new THREE.Group();
  group.name = 'segnale-antenna';
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const owned: { dispose(): void }[] = [];
  const add = (parts: THREE.BufferGeometry[], material: THREE.Material) => {
    const geometry = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    group.add(mesh);
    owned.push(geometry, material);
  };
  const paint = (color: string, roughness: number, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });

  // Il pettine: l'asta sale un poco e guarda appena in fuori, così da dietro si contano i denti.
  const boom = new THREE.Euler(-0.3, -0.16, 0, 'YXZ');
  const root = v(0, 0.35, -0.04);
  const at = (x: number, z: number, y = 0) => v(x, y, z).applyEuler(boom).add(root);
  const metal = [rod(at(0, -0.06), at(0, 0.6), 0.014)];
  const tips: THREE.BufferGeometry[] = [];
  const lengths = [0.44, 0.38, 0.31, 0.26, 0.21];
  lengths.forEach((length, i) => {
    const z = -0.03 + i * 0.15;
    const half = length / 2;
    metal.push(rod(at(-half, z), at(half, z), 0.0095));
    // Il secondo è quello che riceve: è ripiegato su sé stesso.
    if (i === 1) {
      metal.push(rod(at(-half, z, 0.035), at(half, z, 0.035), 0.0095));
      for (const side of [-half, half]) metal.push(rod(at(side, z), at(side, z, 0.035), 0.0095));
    }
    for (const side of [-half, half]) {
      const tip = new THREE.SphereGeometry(0.017, 8, 6);
      const end = at(side, z);
      tips.push(tip.translate(end.x, end.y, end.z));
    }
  });
  add(metal, paint('#d7dde6', 0.35, 0.65));
  add(tips, paint('#ff8a1e', 0.5));

  // Impugnatura, collo e cavo.
  const cable = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3([at(0, 0.12), v(0.085, 0.27, 0.06), v(0.06, 0.08, 0.035), v(0, -0.07, 0)]),
    20,
    0.006,
    5,
  );
  add(
    [
      rod(v(0, -0.09, 0), v(0, 0.08, 0), 0.024),
      rod(v(0, 0.3, 0), at(0, 0.02), 0.016),
      new THREE.BoxGeometry(0.125, 0.25, 0.042).translate(0, FACE.bottom + FACE.height / 2, 0),
      cable,
    ],
    paint('#1c2130', 0.6),
  );
  // Il bordo chiaro stacca il misuratore dal fondo, di giorno e di sera.
  const edge = (w: number, h: number, x: number, y: number) =>
    new THREE.BoxGeometry(w, h, 0.05).translate(x, y, 0);
  const top = FACE.bottom + FACE.height + 0.018;
  add(
    [
      edge(0.141, 0.01, 0, FACE.bottom - 0.018),
      edge(0.141, 0.01, 0, top),
      edge(0.01, top - FACE.bottom + 0.018, -0.066, (top + FACE.bottom - 0.018) / 2),
      edge(0.01, top - FACE.bottom + 0.018, 0.066, (top + FACE.bottom - 0.018) / 2),
    ],
    paint('#ff9a2e', 0.5),
  );

  // Le tacche, dal basso.
  const slot = FACE.height / total;
  const bar = new THREE.PlaneGeometry(FACE.width, slot * 0.72).rotateY(Math.PI);
  const glow = new THREE.MeshBasicMaterial({ toneMapped: false });
  const bars = new THREE.InstancedMesh(bar, glow, total);
  const place = new THREE.Matrix4();
  const colours = { lit: new THREE.Color(LIT), unlit: new THREE.Color(UNLIT) };
  for (let i = 0; i < total; i++) {
    bars.setMatrixAt(i, place.makeTranslation(0, FACE.bottom + slot * (i + 0.5), FACE.z));
    bars.setColorAt(i, colours.unlit);
  }
  group.add(bars);
  owned.push(bar, glow, bars);

  return {
    group,
    light(notches: number): void {
      for (let i = 0; i < total; i++) bars.setColorAt(i, i < notches ? colours.lit : colours.unlit);
      bars.instanceColor!.needsUpdate = true;
    },
    dispose(): void {
      group.removeFromParent();
      for (const item of owned) item.dispose();
    },
  };
}

export function createAntenna(walker: Walker, canvas: HTMLCanvasElement, total: number) {
  const scene = worldOf(walker);
  const player = scene?.getObjectByName('player');
  const antenna = build(total);
  player?.add(antenna.group);

  const node = (name: string) => player?.getObjectByName(name);
  const upper = node('upperarm_r');
  const lower = node('lowerarm_r');
  const hand = node('hand_r');
  const finger = node('middle_01_r');
  const bones = upper && lower && hand && finger ? { upper, lower, hand, finger } : null;

  /** Il braccio com'era prima di alzarlo, per renderlo quando si posa l'antenna. */
  const rest = new Map<THREE.Object3D, { own: THREE.Quaternion; set: THREE.Quaternion }>();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const want = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const world = new THREE.Quaternion();
  const parent = new THREE.Quaternion();

  function aim(bone: THREE.Object3D, child: THREE.Object3D, direction: THREE.Vector3): void {
    let saved = rest.get(bone);
    if (!saved) rest.set(bone, (saved = { own: bone.quaternion.clone(), set: new THREE.Quaternion() }));
    else if (!bone.quaternion.equals(saved.set)) saved.own.copy(bone.quaternion);
    bone.updateWorldMatrix(true, true);
    bone.getWorldPosition(a);
    child.getWorldPosition(b).sub(a).normalize();
    want.copy(direction).applyQuaternion(player!.getWorldQuaternion(world));
    turn.setFromUnitVectors(b, want);
    bone.getWorldQuaternion(world).premultiply(turn);
    bone.parent!.getWorldQuaternion(parent).invert();
    bone.quaternion.copy(parent.multiply(world));
    saved.set.copy(bone.quaternion);
  }

  /** Dove punta l'antenna: da fermi segue lo sguardo trascinato, camminando il passo. */
  let yaw = player?.rotation.y ?? walker.here().heading;
  let dragged = false;
  let last = performance.now();
  const before = new THREE.Vector3().copy(player?.position ?? a);
  const onDrag = (event: PointerEvent) => {
    if (event.buttons) dragged = true;
  };
  canvas.addEventListener('pointermove', onDrag);

  /** Appena prima di disegnare: il passo del personaggio è già stato fatto. */
  function pose(): void {
    if (!player) return;
    const now = performance.now();
    const delta = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (delta > 0) {
      if (player.position.distanceTo(before) > 0.2 * delta) dragged = false;
      before.copy(player.position);
    }
    const target = dragged ? walker.here().heading : player.rotation.y;
    const gap = Math.atan2(Math.sin(target - yaw), Math.cos(target - yaw));
    yaw += gap * (1 - Math.exp(-12 * delta));
    player.rotation.y = yaw;
    player.updateMatrixWorld(true);
    // Da molto vicino il personaggio si nasconde: l'antenna con lui.
    antenna.group.visible = player.children[0]?.visible !== false;
    if (bones) {
      aim(bones.upper, bones.lower, ARM.upper);
      aim(bones.lower, bones.hand, ARM.lower);
      bones.upper.updateWorldMatrix(false, true);
      bones.hand.getWorldPosition(a);
      bones.finger.getWorldPosition(b);
      player.worldToLocal(antenna.group.position.copy(a.lerp(b, 0.8)));
    } else antenna.group.position.copy(FIST).setY(FIST.y - (walker.here().crouched ? 0.35 : 0));
    antenna.group.updateMatrixWorld(true);
  }

  const own = scene ? Object.hasOwn(scene, 'onBeforeRender') : false;
  const previous = scene?.onBeforeRender;
  if (scene)
    scene.onBeforeRender = (...args) => {
      previous!.apply(scene, args);
      pose();
    };

  return {
    /** Falso: il posto non si è trovato e l'antenna non si vede. */
    held: Boolean(player),
    /** La piazza che si sta disegnando: ci si posano gli oggetti che trasmettono. */
    scene,
    /** Dove punta adesso. */
    get heading(): number {
      return player ? yaw : walker.here().heading;
    },
    light: antenna.light,
    dispose(): void {
      canvas.removeEventListener('pointermove', onDrag);
      if (scene) {
        if (own) scene.onBeforeRender = previous!;
        else Reflect.deleteProperty(scene, 'onBeforeRender');
      }
      for (const [bone, saved] of rest) bone.quaternion.copy(saved.own);
      antenna.dispose();
    },
  };
}
