import {
  AnimationMixer,
  type AnimationAction,
  Bone,
  BufferAttribute,
  CanvasTexture,
  CapsuleGeometry,
  Color,
  Euler,
  Group,
  LoopOnce,
  LoopRepeat,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createBend } from '../animation/bend';
import { createBlink } from '../animation/blink';
import { createFeet } from '../animation/feet';
import { gaitFloors, gaitLead, gaitScale, gaitSpeed, gaitTrack } from '../animation/gait';
import { createGesturer } from '../animation/gesture';
import { createKeeper } from '../animation/keeper';
import { allowForPoses } from '../animation/pose-bounds';
import { createUpper } from '../animation/upper';
import {
  AVATAR_MATERIALS,
  type AvatarAppearance,
  type AvatarMaterial,
  type GameContext,
  type ModelScope,
  type PlayerActRequest,
  type Vec3,
} from '../contracts';
import { createGestures } from './gestures';
import { createHold } from './hold';
import { createIdleLife } from './logic/idle';

/** Un piede del giocatore ha toccato terra in `at`: lo legge subito, non lo tiene. */
export type OnStep = (at: Vector3) => void;

export interface Avatar {
  root: Group;
  /** La persona, senza l'ombra: si nasconde quando la camera è troppo vicina. */
  body: Object3D;
  /** `blend`: 0 fermo, 1 in cammino; `speed` in m/s. */
  animate(
    delta: number,
    blend: number,
    speed: number,
    still: boolean,
    sitting?: boolean,
    stance?: Readonly<Stance>,
  ): void;
  /** Secondi per alzarsi da seduti, se il modello ha il movimento; 0: si alza subito. */
  readonly riseSeconds: number;
  /** Un gesto chiesto con `player:act`; `rest` finisce quello che dura. */
  act(request: PlayerActRequest): void;
  rest(): void;
  /** Mette in mano un oggetto, o la svuota. */
  hold(item: Object3D | null): void;
  /** Dove guardano gli occhi quando nessun gesto ha un suo punto; null: avanti. */
  look(at: Vector3 | null): void;
  dispose(): void;
}

/** Come sta il corpo, da 0 a 1: accovacciato, per aria, appena atterrato. */
export interface Stance {
  crouch: number;
  air: number;
  dip: number;
  /** Appena staccato con un salto. */
  takeoff: number;
  /** Metri fra i piedi e l'appoggio sotto, per lasciare l'ombra a terra. */
  height: number;
}

/** Piega delle gambe in radianti: accovacciati, per aria, atterrando. */
const BEND = { crouch: 0.85, air: 0.65, dip: 0.5 };
/** Busto in avanti da accovacciati. */
const LEAN = 0.55;

const legs = (crouch: number, dip: number) => Math.max(crouch * BEND.crouch, dip * BEND.dip);

/** Ombra morbida sotto i piedi, anche quando le ombre vere sono spente. */
function blob(): Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d')!;
  const gradient = context.createRadialGradient(32, 32, 4, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(0,0,0,0.45)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  const mesh = new Mesh(
    new PlaneGeometry(0.95, 0.95).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ map: new CanvasTexture(canvas), transparent: true, depthWrite: false }),
  );
  mesh.position.y = 0.015;
  return mesh;
}

/** Persona stilizzata costruita in codice, fronte verso +Z, alta circa 1,7 m: una sola maglia con sei ossa. */
function build(
  look: AvatarAppearance,
): Pick<Avatar, 'body' | 'animate' | 'act' | 'rest' | 'look' | 'hold' | 'riseSeconds'> {
  const { colors } = look;
  const { skin, hair, shirt, trousers, shoes } = colors;
  const dark = '#1d2436';
  const pack = '#ffb43d';
  const pocket = '#e08a22';

  const bone = (parent: Bone | null, x = 0, y = 0) => {
    const node = new Bone();
    node.position.set(x, y, 0);
    parent?.add(node);
    return node;
  };
  const root = bone(null);
  const upper = bone(root);
  const legs = [bone(root, -0.105, 0.83), bone(root, 0.105, 0.83)];
  const arms = [bone(upper, -0.225, 1.3), bone(upper, 0.225, 1.3)];
  const bones = [root, upper, ...legs, ...arms];

  const parts: BufferGeometry[] = [];
  const colour = new Color();
  const sphere = new SphereGeometry(1, 20, 14);
  const capsule = (radius: number, length: number) => new CapsuleGeometry(radius, length, 6, 14);
  /** Posizione relativa all'osso; scala e rotazione proprie del pezzo. */
  const add = (
    owner: Bone,
    geometry: BufferGeometry,
    paint: string,
    position: Vec3,
    scale: Vec3 | number = 1,
    rotation: Vec3 = [0, 0, 0],
  ) => {
    const size = typeof scale === 'number' ? ([scale, scale, scale] as const) : scale;
    const part = geometry.clone();
    part.applyMatrix4(
      new Matrix4().compose(
        new Vector3(...position),
        new Quaternion().setFromEuler(new Euler(...rotation)),
        new Vector3(...size),
      ),
    );
    // In posa di riposo un osso sta al massimo un livello sotto `upper`, che è nell'origine.
    part.translate(owner.position.x, owner.position.y, 0);
    const count = part.getAttribute('position').count;
    colour.set(paint);
    const tint = new Float32Array(count * 3);
    const index = new Uint16Array(count * 4);
    const weight = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      colour.toArray(tint, i * 3);
      index[i * 4] = bones.indexOf(owner);
      weight[i * 4] = 1;
    }
    part.setAttribute('color', new BufferAttribute(tint, 3));
    part.setAttribute('skinIndex', new BufferAttribute(index, 4));
    part.setAttribute('skinWeight', new BufferAttribute(weight, 4));
    parts.push(part);
  };

  const leg = capsule(0.085, 0.56);
  for (const hip of legs) {
    add(hip, leg, trousers, [0, -0.35, 0]);
    add(hip, sphere, shoes, [0, -0.755, 0.045], [0.095, 0.075, 0.155]);
    add(hip, sphere, dark, [0, -0.805, 0.045], [0.098, 0.025, 0.16]);
  }
  add(root, sphere, trousers, [0, 0.855, 0], [0.19, 0.105, 0.135]);

  // Felpa con orlo, cappuccio e tasca.
  const hem = new TorusGeometry(0.19, 0.035, 8, 24).rotateX(Math.PI / 2);
  add(upper, capsule(0.21, 0.26), shirt, [0, 1.11, 0], [1, 1, 0.74]);
  add(upper, hem, shirt, [0, 0.91, 0], [1, 1, 0.76]);
  add(upper, sphere, shirt, [0, 1.36, -0.105], [0.155, 0.085, 0.095]);
  add(upper, sphere, shirt, [0, 1.02, 0.115], [0.125, 0.075, 0.055]);
  // Zaino con tasca e spallacci.
  add(upper, capsule(0.135, 0.12), pack, [0, 1.11, -0.22], [1.05, 1, 0.68]);
  add(upper, sphere, pocket, [0, 1.055, -0.3], [0.1, 0.08, 0.045]);
  const strap = new TorusGeometry(0.17, 0.024, 6, 20, Math.PI);
  for (const side of [-1, 1]) {
    add(upper, strap, pack, [side * 0.115, 1.17, -0.012], 1, [0, Math.PI / 2, 0]);
    add(upper, capsule(0.007, 0.1), shoes, [side * 0.042, 1.26, 0.158], 1, [-0.1, 0, 0]);
  }

  const sleeve = capsule(0.065, 0.36);
  for (const shoulder of arms) {
    add(shoulder, sleeve, shirt, [0, -0.21, 0]);
    add(shoulder, sphere, skin, [0, -0.48, 0], [0.056, 0.064, 0.056]);
  }

  const HEAD = 1.535;
  const head = (
    geometry: BufferGeometry,
    paint: string,
    [x, y, z]: Vec3,
    scale?: Vec3 | number,
    rotation?: Vec3,
  ) => add(upper, geometry, paint, [x, y + HEAD, z], scale, rotation);
  head(capsule(0.06, 0.08), skin, [0, -0.14, 0]);
  head(sphere, skin, [0, 0.01, 0], [0.165, 0.175, 0.16]);
  for (const side of [-1, 1]) {
    head(sphere, dark, [side * 0.056, 0.012, 0.152], [0.019, 0.025, 0.012]);
    head(sphere, skin, [side * 0.163, -0.005, 0], [0.025, 0.038, 0.025]);
  }
  head(sphere, skin, [0, -0.035, 0.16], 0.022);
  head(new TorusGeometry(0.035, 0.007, 6, 12, Math.PI * 0.7), dark, [0, -0.06, 0.142], 1, [
    0,
    0,
    Math.PI * 1.15,
  ]);
  if (look.hair !== 'none') {
    // Calotta inclinata indietro: fronte libera, nuca coperta.
    const cap = new SphereGeometry(1, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.56);
    head(cap, hair, [0, 0.022, -0.006], [0.18, 0.188, 0.177], [-0.42, 0, 0]);
    head(sphere, hair, [0.04, 0.128, 0.088], [0.115, 0.05, 0.07], [0.55, 0, -0.25]);
    if (look.body === 'female' || look.hair.includes('long'))
      head(sphere, hair, [0, -0.055, -0.065], [0.172, 0.17, 0.12]);
  }

  const body = new SkinnedMesh(
    mergeGeometries(parts),
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }),
  );
  body.add(root);
  body.updateMatrixWorld(true);
  body.bind(new Skeleton(bones));
  arms[0]!.rotation.z = -0.14;
  arms[1]!.rotation.z = 0.14;

  let phase = 0;
  let time = 0;
  return {
    body,
    // La figura di riserva non ha gesti: chi aspetta la mano la riceve subito.
    act: (request) => request.contact?.(),
    rest: () => {},
    riseSeconds: 0,
    hold: () => {},
    look: () => {},
    animate(delta, blend, speed, still, _sitting, stance) {
      body.scale.y = 1 - (stance?.crouch ?? 0) * 0.3;
      time += delta;
      phase += delta * (4 + speed * 1.6) * (blend > 0.01 ? 1 : 0);
      const swing = Math.sin(phase) * blend * Math.min(0.9, 0.3 + speed * 0.11);
      legs[0]!.rotation.x = swing;
      legs[1]!.rotation.x = -swing;
      arms[0]!.rotation.x = -swing * 0.8;
      arms[1]!.rotation.x = swing * 0.8;
      root.position.y = Math.abs(Math.cos(phase)) * 0.035 * blend;
      upper.rotation.x = Math.max(0, speed - 3) * 0.05;
      upper.position.y = still ? 0 : Math.sin(time * 2.1) * 0.008 * (1 - blend);
    },
  };
}

/** Sopra questa velocità il passo diventa corsa, in m/s. */
const JOG = { from: 3.2, to: 4.5 };
/** Secondi per passare da in piedi a seduto e viceversa. */
const SIT_FADE = 0.25;
/** Secondi di dissolvenza in entrata e in uscita dei movimenti che si fanno una volta sola. */
const ONCE = { in: 0.06, out: 0.14 };

/** Porta `follower` allo stesso punto del giro di `leader`, spostato di `offset`. */
function align(follower: AnimationAction, leader: AnimationAction, offset: number): void {
  const turn = leader.time / leader.getClip().duration + offset;
  follower.time = (turn - Math.floor(turn)) * follower.getClip().duration;
}

/** Modello GLB, se c'è: materiali clonati per ricolorarli, cammino e corsa al passo giusto. */
async function load(look: AvatarAppearance, models: ModelScope, footfall?: OnStep): Promise<Avatar | null> {
  const { root, animations, placeholder } = await models.load(`avatar-${look.body}`);
  if (placeholder) return null;
  root.traverse((node) => {
    if (node.name.startsWith('hair-')) node.visible = node.name === `hair-${look.hair}`;
    if (!(node instanceof Mesh)) return;
    const recolour = (material: Material) => {
      const name = material.name as AvatarMaterial;
      if (!AVATAR_MATERIALS.includes(name)) return material;
      const copy = material.clone() as MeshStandardMaterial;
      copy.color.set(look.colors[name]);
      return copy;
    };
    node.material = Array.isArray(node.material) ? node.material.map(recolour) : recolour(node.material);
  });
  allowForPoses(root);
  const mixer = new AnimationMixer(root);
  // Prima di ogni movimento: le ossa delle palpebre sono ancora al loro posto.
  const blink = createBlink(root);
  const play = (name: string) => {
    const clip = animations.find((candidate) => candidate.name === name);
    return clip && mixer.clipAction(clip).setLoop(LoopRepeat, Infinity).play();
  };
  const idle = play('idle');
  const walk = play('walk');
  const run = play('run')?.setEffectiveWeight(0);
  const natural = (name: string) => {
    const clip = animations.find((candidate) => candidate.name === name);
    return clip ? gaitSpeed(root, clip) : 0;
  };
  const pace = { walk: natural('walk') };
  const leadOf = (name: string) => {
    const clip = animations.find((candidate) => candidate.name === name);
    return clip ? gaitLead(root, clip) : 0;
  };
  const leads = { walk: leadOf('walk'), run: leadOf('run'), sneak: leadOf('crouch-walk') };
  const sit = play('sit')?.setEffectiveWeight(0);
  // Movimenti del modello, se li ha; altrimenti si piega il corpo sopra il cammino.
  const crouch = play('crouch-idle')?.setEffectiveWeight(0);
  const sneak = play('crouch-walk')?.setEffectiveWeight(0);
  const air = play('jump-air')?.setEffectiveWeight(0);
  // Passaggi: stacco, atterraggio, giù e su. Ognuno si fa una volta sola.
  const single = (name: string) => {
    const action = play(name)?.setLoop(LoopOnce, 1).setEffectiveWeight(0);
    if (action) action.clampWhenFinished = true;
    return action;
  };
  const passages = {
    takeoff: single('jump-start'),
    land: single('jump-land'),
    down: single('crouch-down'),
    rise: single('crouch-up'),
    sitDown: single('sit-down'),
    standUp: single('stand-up'),
  };
  let seated = false;
  let passage: { name: keyof typeof passages; time: number } | null = null;
  const before = { crouch: 0, takeoff: 0, dip: 0 };
  const start = (name: keyof typeof passages) => {
    if (!passages[name]) return;
    passages[name].reset().play();
    passage = { name, time: 0 };
  };
  /** Quanto pesa il passaggio in corso, fra 0 e 1. */
  const passing = (delta: number, blend: number, stance?: Readonly<Stance>): number => {
    if (stance) {
      if (stance.takeoff > before.takeoff) start('takeoff');
      else if (stance.dip > before.dip) start('land');
      else if (before.crouch < 0.05 && stance.crouch > before.crouch) start('down');
      else if (before.crouch > 0.95 && stance.crouch < before.crouch) start('rise');
      Object.assign(before, { crouch: stance.crouch, takeoff: stance.takeoff, dip: stance.dip });
    }
    for (const action of Object.values(passages)) action?.setEffectiveWeight(0);
    if (!passage) return 0;
    const action = passages[passage.name]!;
    passage.time += delta;
    const left = action.getClip().duration - passage.time;
    if (left <= 0) {
      passage = null;
      return 0;
    }
    const edge = Math.min(1, passage.time / ONCE.in, left / ONCE.out);
    // Chi cammina non si ferma per piegarsi: il passaggio si sente poco.
    const weight = edge * (passage.name === 'takeoff' ? 1 : 1 - 0.8 * blend);
    action.setEffectiveWeight(weight);
    return weight;
  };
  const bend = createBend(root);
  const squat = () => bend.apply(BEND.crouch, 1, LEAN, 0.2);
  const walking = animations.find((candidate) => candidate.name === 'walk');
  const slow = sneak
    ? natural('crouch-walk')
    : walking
      ? gaitSpeed(root, walking, { apply: squat, restore: bend.restore })
      : 0;
  const trackOf = (name: string) => {
    const clip = animations.find((candidate) => candidate.name === name);
    return clip ? gaitTrack(root, clip) : null;
  };
  const tracks = { walk: trackOf('walk'), run: trackOf('run'), sneak: trackOf('crouch-walk') };
  const feet = createFeet(root, gaitFloors(root, animations, ['idle', 'walk']));
  const gestures = createGestures(root, mixer, animations);
  // Si crea adesso, col corpo ancora nella posa di partenza.
  const fidget = createGesturer(root);
  const idling = createIdleLife();
  let holding = false;
  const upper = createUpper(root);
  /** Le ossa che piedi, mani e testa piegano sopra il movimento. */
  const posed = createKeeper(root, [
    'spine_01',
    'neck_01',
    'head',
    ...['thigh', 'calf', 'foot', 'upperarm', 'lowerarm', 'hand'].flatMap((name) => [
      `${name}_l`,
      `${name}_r`,
    ]),
  ]);
  /** Busto: accelerando in avanti, frenando indietro, in curva verso l'interno. */
  const carried = { speed: 0, heading: 0, pitch: 0, roll: 0 };
  let watched: Vector3 | null = null;
  const group = new Group();
  const hold = createHold(group, root);
  let seat = 0;
  // Da seduti lo zaino entrerebbe nello schienale.
  const backpack = root.getObjectByName('backpack');
  return {
    root: group,
    body: root,
    act: (request) => gestures.act(request),
    rest: () => gestures.rest(),
    riseSeconds: passages.standUp?.getClip().duration ?? 0,
    hold: (item) => {
      holding = item !== null;
      hold.set(item);
    },
    look: (at) => (watched = at),
    animate(delta, blend, speed, still, sitting, stance) {
      // Si rimette a posto al contrario di come si è aggiunto.
      fidget?.restore();
      posed.restore();
      bend.restore();
      if (!!sitting !== seated) {
        seated = !!sitting;
        start(seated ? 'sitDown' : 'standUp');
      }
      const toward = sitting && sit ? delta : -delta;
      seat = Math.min(1, Math.max(0, seat + toward / SIT_FADE));
      const low = stance?.crouch ?? 0;
      const up = air ? (stance?.air ?? 0) : 0;
      // Sedersi e alzarsi coprono tutto il resto; gli altri passaggi si fanno solo in piedi.
      const passed = passing(delta, blend, stance);
      const settling = passage?.name === 'sitDown' || passage?.name === 'standUp' ? passed : 0;
      const once = settling ? passed : passed * (1 - seat);
      // Da seduti lo zaino sparisce: sedendosi, solo quando la schiena arriva giù.
      if (backpack) backpack.visible = seat < 0.5 || (passage?.name === 'sitDown' && passage.time < 0.6);
      // Camminare e saltare finiscono il gesto.
      if (blend > 0.5 || up > 0.3) gestures.rest();
      const gesture = gestures.before(delta, 1 - seat);
      const upright = settling ? (1 - seat) * (1 - settling) : (1 - seat) * (1 - up) * (1 - once);
      const tall = upright * (crouch && sneak ? 1 - low : 1);
      sit?.setEffectiveWeight(seat * (1 - settling));
      air?.setEffectiveWeight(up * (1 - once) * (1 - settling));
      crouch?.setEffectiveWeight(upright * low * (1 - blend));
      sneak?.setEffectiveWeight(upright * low * blend).setEffectiveTimeScale(gaitScale(speed, slow));
      idle?.setEffectiveWeight(tall * (1 - blend) * (1 - gesture));
      const jog = run ? Math.min(1, Math.max(0, (speed - JOG.from) / (JOG.to - JOG.from))) : 0;
      walk?.setEffectiveWeight(tall * blend * (1 - jog));
      run?.setEffectiveWeight(tall * blend * jog);
      if (walk) {
        // Il giro delle gambe va con la strada fatta, non col tempo: passo, corsa e passo basso avanzano insieme,
        // allineati sullo stesso piede, così mentre si accelera o ci si abbassa le gambe non si incrociano.
        const metres = speed * delta;
        const at = walk.time / walk.getClip().duration;
        const usual = metres / (pace.walk * walk.getClip().duration || 1);
        const advance = (track: typeof tracks.walk, offset: number) => {
          if (!track) return usual;
          const from = (at + offset + 1) % 1;
          return (track(from, metres) - from + 1) % 1;
        };
        let turn = advance(tracks.walk, 0);
        if (run && jog > 0) turn += (advance(tracks.run, leads.run - leads.walk) - turn) * jog;
        if (sneak && low > 0) turn += (advance(tracks.sneak, leads.sneak - leads.walk) - turn) * low;
        walk.setEffectiveTimeScale(0);
        walk.time = ((at + turn) % 1) * walk.getClip().duration;
        if (run) align(run.setEffectiveTimeScale(0), walk, leads.run - leads.walk);
        if (sneak) align(sneak.setEffectiveTimeScale(0), walk, leads.sneak - leads.walk);
      }
      mixer.update(delta);
      blink?.apply(delta);
      if (stance) {
        const folded = crouch && sneak ? 0 : low;
        const tuck = air ? 0 : stance.air;
        // Il colpo dell'atterraggio lo fa il movimento del modello, se c'è.
        const dip = passages.land ? 0 : stance.dip;
        const bent = legs(folded, dip);
        const all = bent + tuck * BEND.air;
        bend.apply(all, all > 0 ? bent / all : 0, folded * LEAN + dip * 0.15, folded * 0.2 + tuck * 0.7);
      }
      posed.save();
      const grounded = seat === 0 && (stance?.air ?? 0) < 0.3;
      feet?.update(delta, blend > 0.05 && speed > 0.15, grounded, footfall);
      hold.after(delta, 1 - seat);
      gestures.after();
      if (delta > 0) {
        const turn = Math.atan2(
          Math.sin(group.rotation.y - carried.heading),
          Math.cos(group.rotation.y - carried.heading),
        );
        const push = (speed - carried.speed) / delta;
        const soft = 1 - Math.exp(-8 * delta);
        const lean = grounded ? Math.min(0.12, Math.max(-0.08, push * 0.016)) : 0;
        const bank = grounded ? Math.min(0.09, Math.max(-0.09, (-turn / delta) * speed * 0.006)) : 0;
        carried.pitch += (lean - carried.pitch) * soft;
        carried.roll += (bank - carried.roll) * soft;
      }
      carried.speed = speed;
      carried.heading = group.rotation.y;
      upper?.update(delta, gestures.eyes ?? watched, carried.pitch + gestures.lean, carried.roll);
      // Fermo, in piedi e con le mani libere. Col movimento ridotto resta composto.
      const calm =
        !still &&
        blend < 0.05 &&
        speed < 0.1 &&
        seat === 0 &&
        !passage &&
        gesture === 0 &&
        !holding &&
        low < 0.05 &&
        up < 0.05;
      fidget?.apply(delta, idling.next(delta, calm));
    },
    dispose() {
      gestures.rest();
      hold.set(null);
      mixer.stopAllAction();
      mixer.uncacheRoot(root);
    },
  };
}

export async function createAvatar(
  game: GameContext,
  models: ModelScope,
  footfall?: OnStep,
): Promise<Avatar> {
  const look = game.save.state.avatar;
  const fromModel = game.content.models.has(`avatar-${look.body}`)
    ? await load(look, models, footfall)
    : null;
  const avatar = fromModel ?? { root: new Group(), dispose: () => {}, ...build(look) };
  // Sempre: se la qualità non vuole ombre è il sole a non farle, e la qualità può cambiare mentre si gioca.
  avatar.body.traverse((node) => (node.castShadow = true));
  avatar.root.name = 'player';
  const shade = blob();
  avatar.root.add(avatar.body, shade);
  const { animate } = avatar;
  return {
    ...avatar,
    animate(delta, blend, speed, still, sitting, stance) {
      shade.position.y = 0.015 - (stance?.height ?? 0);
      animate(delta, blend, speed, still, sitting, stance);
    },
  };
}
