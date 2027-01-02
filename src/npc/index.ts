/** I personaggi dell'area: modelli, passeggiate, saluti, chiacchiere e conversazioni. */

import {
  AnimationMixer,
  Box3,
  Color,
  CylinderGeometry,
  Frustum,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PropertyBinding,
  Quaternion,
  Sphere,
  Vector3,
  type AnimationAction,
  type AnimationClip,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three';
import {
  type AnchorTarget,
  type AreaDefinition,
  type AreaInstance,
  type CharacterAnimation,
  type Id,
  type NpcDefinition,
  type SystemFactory,
  roomAt,
  type Vec3,
} from '../contracts';
import { gaitScale, gaitSpeed, gaitTrack } from '../animation/gait';
import { createCarriage, type Carriage } from '../animation/carriage';
import { createGesturer, type GestureName, type Gesturer, type Post } from '../animation/gesture';
import { HABIT, MANNERS } from './bearing';
import { crossfade, takeOver } from '../animation/crossfade';
import { allowForPoses } from '../animation/pose-bounds';
import { figureRanges, type Range } from '../rendering/coarse';
import { POSTS as CAMPUS_POSTS } from '../content/npcs/campus';
import { POSTS as GARAGE_POSTS, STYLES } from '../content/npcs/garage';
import { SEATS } from '../content/rooms/garage-break';
import { CLEARANCE, createNavigator, type Navigator } from '../navigation';
import { createGaze, type Gaze } from './gaze';
import { preparePerson } from './skin';
import {
  clearOf,
  nearest,
  newSteps,
  NPC_GAP,
  PLAYER_GAP,
  stepAway,
  walkAmong,
  type Body,
  type Ground,
  type Steps,
} from './logic/crowd';
import { createKeepsakes } from './keepsakes';
import { createTalks } from './talk';
import { CAMPUS_KEY, NEWS_FLAG, campusFlags, evolve, readCampus } from './logic/campus';
import {
  WALK_SPEED,
  createWalker,
  headingTo,
  openRoutine,
  plannerFor,
  type Planner,
  type Walker,
} from './logic/routine';
import {
  BARK_GAP,
  CHAT_EVERY,
  CHAT_HEARING,
  MEET_DISTANCE,
  MEET_GAP,
  MEET_SECONDS,
  UNSEEN_INTERVAL,
  WAVE_SECONDS,
  REACT_DISTANCE,
  LOOK_SECONDS,
  LOOK_HEIGHT,
  cheerFor,
  canGreet,
  greeted,
  lineFor,
  newManners,
  updateInterval,
  type Manners,
} from './logic/social';

/** Più vicino di così, chi cammina si ferma e lascia passare; riparte solo quando c'è un po' di spazio. */
const PERSONAL_SPACE = 0.9;
const ROOM_AGAIN = 1.15;
/** Per quanto si aspetta il giocatore fermo in mezzo prima di girargli attorno. */
const PATIENCE = 1.5;
/** Chi sta fermo e si sente addosso qualcuno per tanto così, gli fa posto; poi torna dov'era. */
const CROWDED = 0.8;
const SQUEEZED_FOR = 0.7;
const MAKE_ROOM = 0.9;
const ASIDE_SPEED = 0.8;
/** Fin dove chi cerca un'altra strada tiene conto delle persone ferme. */
const DETOUR_SIGHT = 4;
const FADE = 0.25;
/** Sedersi e alzarsi prendono più tempo: il corpo scende e sale, non salta. */
const SIT_FADE = 0.55;
/** Quanto si può essere lontani dal proprio posto per fare il gesto, in metri. */
const AT_POST = 0.35;
const TURN_SPEED = 8;
/** Il corpo non si gira più in fretta di così, in radianti al secondo. */
const TURN_MOST = 3.5;
/** Girato poco si va a passo pieno; girato molto quasi ci si ferma, finché il corpo non ha seguito. */
const PIVOT = { full: 0.6, stop: 1.8, least: 0.15 };
/** Chi ha il giocatore davanti, entro questi metri, ogni tanto lo guarda passare. */
const GLANCE = { within: 3.5, front: 1.2, seconds: 1.4, every: 9 };

/** Più piano di così (m/s), per più di questi secondi, si sta fermi. */
const STALL = { speed: 0.1, after: 0.3 };

const angle = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
/** Prima dell'inquadratura chi parla finisce il passo e si gira: entro quanto, e al massimo quando. */
const FACING = 0.2;
/** Fin dove arriva una testa di persona sopra il suo osso: chi l'ha più grande si inquadra più su. */
const CROWN = 0.28;
const SHOT_LATEST = 1.2;
/** La luce calda sul viso nei dialoghi: si accende e si spegne in mezzo secondo. */
const FACE_LIGHT = new Color('#ffd7ac').multiplyScalar(1.6);
/** Di quanto cambia per chi ha la pelle scura o un muro chiaro alle spalle, e per chi è già in luce. */
const FACE_STRENGTH: Record<Id, number> = {
  ada: 3.2,
  rocco: 1.6,
  'amal-studio': 1.2,
  'miro-rete': 0.7,
  nives: 0.7,
  teo: 0.8,
};
const FACE_FADE = 0.5;
const HEARTBEAT = 60;
/** Più vicini di così, chi è fermo risponde a chi parla. */
const COMPANY = 2;
/** Oltre questa distanza dalla camera una persona si disegna con meno triangoli, in metri. */
const SKETCH = 16;
const PLAYER: AnchorTarget = { kind: 'player' };
const POSTS: readonly Post[] = [...CAMPUS_POSTS, ...GARAGE_POSTS];

/** Ciò che di un personaggio resta anche passando da un'area all'altra. */
interface Memory {
  manners: Manners;
  greetings: number;
  /** L'attività finita per cui deve ancora complimentarsi. */
  cheer: Id | null;
}

interface Character {
  definition: NpcDefinition;
  walker: Walker;
  /** Il giro di adesso: senza le tappe oltre le porte chiuse. */
  routine: NpcDefinition['routine'];
  /** Ha una meta dietro una porta chiusa: salutando dice come si apre. */
  locked: boolean;
  root: Object3D;
  mixer: AnimationMixer;
  actions: Map<string, AnimationAction>;
  playing: AnimationAction | null;
  /** Testa e occhi di chi parla; le mascotte non ne hanno. */
  gaze: Gaze | null;
  /** Le mani al lavoro. */
  gesturer: Gesturer | null;
  carriage: Carriage | null;
  /** Il passo legato alla strada fatta, e da quanto chi «cammina» non va avanti. */
  track: ReturnType<typeof gaitTrack>;
  stalled: number;
  /** Ciò che fa ogni tanto da fermo, e dove è arrivato il suo orologio. */
  habit: GestureName | null;
  idle: number;
  posts: readonly Post[];
  clips: readonly AnimationClip[];
  /** Quanto dura la dissolvenza in corso. */
  fade: number;
  /** Altezza del fumetto sopra i piedi. La vicinanza si misura solo sul piano XZ. */
  height: number;
  memory: Memory;
  waveLeft: number;
  /** Secondi in cui guarda chi ha appena finito qualcosa. */
  lookLeft: number;
  /** Quando potrà guardare di nuovo chi passa. */
  glanceAt: number;
  /** Tempo non ancora applicato, per chi è lontano o fuori vista. */
  pending: number;
  /** Segno arancione sopra la testa: ha un favore da chiedere. */
  /** Fermo per lasciar passare il giocatore, e da quanto. */
  waiting: boolean;
  halted: number;
  /** Il proprio ingombro, visto dagli altri. */
  body: Body;
  steps: Steps;
  /** Quando si fa posto: da quanto si è stretti, quanto resta da spostarsi, da dove e dove tornare. */
  pressed: number;
  yielding: number;
  pusher: Body | null;
  home: { x: number; z: number } | null;
  /** La posizione del fumetto, riusata a ogni richiesta. */
  anchor: [number, number, number];
  /** Sosta con un collega incrociato per strada. */
  meetLeft: number;
  meetWith: Id | null;
  metAt: number;
  /** Parti da disegnare intere o, da lontano, più rade. */
  parts: readonly { geometry: BufferGeometry; near: Range; far: Range }[];
  sketched: boolean;
  /** Quanto la testa supera quella di una persona (i robot), in metri. */
  tall: number;
  /** La luce sul viso e quanto è accesa, da 0 a 1. */
  fill: Color;
  lit: number;
}

export default ((game) => {
  const characters = new Map<Id, Character>();
  const keepsakes = createKeepsakes(game);
  /** La conversazione in corso fra due persone. */
  const talks = createTalks(game);
  /** Copie ricolorate, da liberare uscendo. */
  const paints: Material[] = [];
  const memories = new Map<Id, Memory>();
  let generation = 0;
  let clock = 0;
  let lastBark = -BARK_GAP;
  let nextChat = CHAT_EVERY;
  let heartbeat = 0;
  let talkingTo: Id | null = null;
  /** Chi sta dicendo una battuta, e da quanto lo si aspetta per inquadrarlo. */
  let speaker: Id | null = null;
  let waited = 0;
  const face = new Vector3();
  const shot: { head: [number, number, number]; heading: number } = { head: [0, 0, 0], heading: 0 };
  /** Attività appena finita, ancora da commentare. */
  let justDone: Id | null = null;
  let lineAnimation: CharacterAnimation = 'talk';
  let player: Vec3 | null = null;
  let area: AreaDefinition | null = null;
  let place: AreaInstance | null = null;
  let navigator: Navigator | null = null;
  let plan: Planner | undefined;
  /** Vista dall'alto: si guarda tutta la pianta, quindi niente risparmi per la distanza. */
  let overview = false;
  const frustum = new Frustum();
  const projection = new Matrix4();
  const body = new Sphere(new Vector3(), 1.2);
  /** Dove guarda chi osserva il giocatore. */
  const watched = new Vector3();
  const canShape = new CylinderGeometry(0.033, 0.033, 0.12, 12);
  const canPaint = new MeshStandardMaterial({ color: '#c8463a', metalness: 0.6, roughness: 0.35 });

  const has = (key: string) => game.content.texts.has(key);

  function memoryOf(id: Id): Memory {
    let memory = memories.get(id);
    if (!memory) memories.set(id, (memory = { manners: newManners(), greetings: 0, cheer: null }));
    return memory;
  }

  const touchCampus = () =>
    game.save.update((draft) => {
      const before = readCampus(draft.world.npcs[CAMPUS_KEY]);
      const state = evolve(before, Date.now());
      if (before && state.visits > before.visits) draft.world.flags[NEWS_FLAG] = true;
      draft.world.npcs[CAMPUS_KEY] = state;
      Object.assign(draft.world.flags, campusFlags(state));
    });

  const distanceTo = (c: Character): number =>
    player ? Math.hypot(c.walker.x - player[0], c.walker.z - player[2]) : Infinity;

  const isOpen = (x: number, z: number) => game.meets(roomAt(area?.rooms, x, z)?.requires);

  /** I varchi delle stanze ancora chiuse fermano anche i personaggi, che cambiano giro quando si aprono. */
  function updateGates(): void {
    for (const gate of area?.gates ?? [])
      navigator?.setObstacle(gate.id, game.meets(gate.requires) ? null : gate.collider);
    for (const c of characters.values()) {
      const { routine, locked } = openRoutine(c.definition, isOpen);
      if (routine.length === c.routine.length) continue;
      c.routine = routine;
      c.locked = locked;
      // Riparte da un cammino: una sosta presa a caso si farebbe nel posto sbagliato.
      c.walker.index = Math.max(
        0,
        routine.findIndex((step) => step.kind === 'walk'),
      );
      c.walker.elapsed = 0;
      c.walker.path = null;
    }
  }

  game.events.on('overview:changed', ({ open }) => (overview = open));

  game.provideAnchor('npc', (id) => {
    const c = characters.get(id);
    if (!c) return null;
    // Sempre lo stesso elenco per persona: il giocatore la chiede a ogni fotogramma.
    c.anchor[0] = c.walker.x;
    c.anchor[1] = c.height;
    c.anchor[2] = c.walker.z;
    return c.anchor;
  });

  /** Gli altri corpi attorno a `me`: lo stesso elenco riempito ogni volta. */
  const others: Body[] = [];
  const playerBody: Body = { x: 0, z: 0, gap: PLAYER_GAP };
  function peopleAround(me: Character): Body[] {
    others.length = 0;
    for (const c of characters.values()) {
      if (c === me) continue;
      c.body.x = c.walker.x;
      c.body.z = c.walker.z;
      others.push(c.body);
    }
    if (player) {
      playerBody.x = player[0];
      playerBody.z = player[2];
      others.push(playerBody);
    }
    return others;
  }

  const ground: Ground = {
    isFree: (point) => navigator!.isFree(point),
    plan: (from, to, exact) => plan!(from, to, exact),
    around(walker, to, people) {
      const near = people.filter(
        (other) => Math.hypot(other.x - walker.x, other.z - walker.z) < DETOUR_SIGHT,
      );
      const ids = near.map((_, i) => `person-${i}`);
      near.forEach(({ x, z, gap }, i) =>
        navigator!.setObstacle(ids[i]!, { kind: 'circle', center: [x, z], radius: gap - CLEARANCE }),
      );
      const route = navigator!.findPath(walker, to);
      for (const id of ids) navigator!.setObstacle(id, null);
      return route.complete ? route.points : null;
    },
  };

  /** Chi sta fermo in piedi non fa da tappo: si scosta da chi gli è addosso, e dopo torna al suo posto. */
  function makeRoom(c: Character, people: readonly Body[], delta: number): void {
    const { walker } = c;
    if (c.yielding <= 0) {
      const close = nearest(walker.x, walker.z, people);
      const gap = close ? Math.hypot(walker.x - close.x, walker.z - close.z) : Infinity;
      // Chi spinge: il giocatore addosso, o qualcuno che da qui non riesce a passare.
      let waiting = close === playerBody && gap < CROWDED ? close : null;
      for (const other of characters.values())
        if (
          other !== c &&
          other.steps.blocked > 0.5 &&
          Math.hypot(walker.x - other.walker.x, walker.z - other.walker.z) < CROWDED + 0.2
        )
          waiting = other.body;
      c.pressed = waiting ? c.pressed + delta : 0;
      if (waiting && c.pressed >= SQUEEZED_FOR) {
        c.pusher = waiting;
        c.yielding = MAKE_ROOM;
        c.pressed = 0;
        c.home ??= { x: walker.x, z: walker.z };
      }
    }
    if (c.yielding > 0) {
      c.yielding -= delta;
      stepAway(walker, c.pusher!, ASIDE_SPEED * delta, people, ground);
      return;
    }
    if (!c.home) return;
    const dx = c.home.x - walker.x;
    const dz = c.home.z - walker.z;
    const distance = Math.hypot(dx, dz);
    const taken = people.some((other) => Math.hypot(c.home!.x - other.x, c.home!.z - other.z) < CROWDED);
    if (taken || distance < 1e-3) {
      if (distance < 1e-3) c.home = null;
      return;
    }
    const length = Math.min(distance, ASIDE_SPEED * delta);
    const x = walker.x + (dx / distance) * length;
    const z = walker.z + (dz / distance) * length;
    if (!clearOf(walker.x, walker.z, x, z, people)) return;
    walker.x = x;
    walker.z = z;
  }

  /** Parlando con chi è seduto in un posto a due, ci si siede accanto. */
  function joinAtTable(id: Id): void {
    const host = characters.get(id);
    if (!host || host.walker.animation !== 'sit') return;
    const seat = SEATS.find(
      ({ host: { position } }) => Math.hypot(host.walker.x - position[0], host.walker.z - position[2]) < 0.3,
    );
    if (seat) game.events.emit('player:sit', seat.guest);
  }

  /** Mette subito lo scheletro nella posa di ciò che sta facendo, senza passaggi. */
  function pose(c: Character): void {
    c.gaze?.restore();
    c.gesturer?.restore();
    c.carriage?.restore();
    if (c.playing) crossfade(c.actions, c.playing, SIT_FADE, SIT_FADE);
    c.mixer.update(FADE);
  }

  /** Prepara chi parla: la camera arriva quando si è fermato e girato (`aim`). */
  function showSpeaker(id: Id): void {
    const c = characters.get(id);
    if (!c) return;
    if (speaker !== id) {
      speaker = id;
      waited = 0;
    }
    // Chi era fuori vista ha lo scheletro fermo, magari ancora in piedi: si mette in posa subito.
    pose(c);
    c.root.updateMatrixWorld(true);
  }

  /** Dov'è il viso di chi parla e da che parte guarda: la camera lo segue a ogni fotogramma. */
  function aim(delta: number): void {
    const c = speaker ? characters.get(speaker) : undefined;
    if (!c) return;
    // Chi è seduto non si gira; chi è in piedi si volta verso il giocatore.
    const heading =
      c.walker.animation === 'sit' || !player
        ? c.walker.heading
        : headingTo(player[0] - c.walker.x, player[2] - c.walker.z);
    if (waited < SHOT_LATEST) {
      waited += delta;
      const left = Math.atan2(Math.sin(heading - c.root.rotation.y), Math.cos(heading - c.root.rotation.y));
      if (waited < FADE || (Math.abs(left) > FACING && waited < SHOT_LATEST)) return;
      waited = SHOT_LATEST;
    }
    const bone = c.root.getObjectByName('head');
    if (bone) bone.getWorldPosition(face);
    else face.set(c.walker.x, c.height - 0.6, c.walker.z);
    shot.head[0] = face.x;
    shot.head[1] = face.y + c.tall;
    shot.head[2] = face.z;
    shot.heading = heading;
    game.events.emit('dialogue:framing', shot);
  }

  /** Chi passa fra la camera e il viso di chi parla lo coprirebbe: per quel momento non si disegna. */
  function clearView(): void {
    const from = game.camera?.position;
    if (!from || !speaker || waited < SHOT_LATEST) return;
    const dx = face.x - from.x;
    const dz = face.z - from.z;
    const length = Math.hypot(dx, dz) || 1;
    for (const c of characters.values()) {
      if (c.definition.id === speaker) continue;
      const x = c.walker.x - from.x;
      const z = c.walker.z - from.z;
      const along = (x * dx + z * dz) / length;
      const off = Math.abs(x * dz - z * dx) / length;
      // Più è lontano dalla camera, più è largo ciò che si vede.
      if (along > -0.5 && along < length - 0.2 && off < 0.5 + Math.max(0, along) * 0.5)
        c.root.visible = false;
    }
  }

  function light(c: Character, delta: number): void {
    const wanted = speaker === c.definition.id ? 1 : 0;
    if (c.lit === wanted) return;
    c.lit = Math.min(1, Math.max(0, c.lit + (wanted ? delta : -delta) / FACE_FADE));
    c.fill.copy(FACE_LIGHT).multiplyScalar(c.lit * (FACE_STRENGTH[c.definition.id] ?? 1));
  }

  /** Capelli e colori di chi usa un modello condiviso. */
  function dress(root: Object3D, { id, colors }: NpcDefinition): void {
    if (!colors) return;
    root.traverse((node) => {
      if (node.name.startsWith('hair-')) node.visible = node.name === `hair-${STYLES[id]}`;
      if (!(node instanceof Mesh)) return;
      const recolour = (material: Material) => {
        const tint = colors[material.name];
        if (!tint) return material;
        const copy = material.clone() as MeshStandardMaterial;
        copy.color.set(tint);
        paints.push(copy);
        return copy;
      };
      node.material = Array.isArray(node.material) ? node.material.map(recolour) : recolour(node.material);
    });
  }

  /** La lattina di chi beve: sta nella mano destra e si vede solo mentre la usa. */
  function can(root: Object3D): Object3D | undefined {
    const hand = root.getObjectByName('hand_r');
    const finger = hand?.getObjectByName('middle_01_r');
    if (!hand || !finger) return undefined;
    const mesh = new Mesh(canShape, canPaint);
    mesh.name = 'drink-can';
    mesh.position.copy(finger.position).multiplyScalar(0.9);
    // Pende un poco in avanti nella posa di partenza: a braccio piegato sta dritta, alla bocca è coricata.
    hand.updateWorldMatrix(true, false);
    hand
      .getWorldQuaternion(mesh.quaternion)
      .invert()
      .multiply(root.getWorldQuaternion(new Quaternion()))
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.7));
    const scale = hand.getWorldScale(new Vector3());
    mesh.scale.set(1 / scale.x, 1 / scale.y, 1 / scale.z);
    mesh.visible = false;
    hand.add(mesh);
    return mesh;
  }

  /** Il posto di lavoro in cui si trova adesso, se è fermo lì. */
  function postOf(c: Character): Post | undefined {
    const { animation, x, z } = c.walker;
    if (animation === 'walk') return undefined;
    return c.posts.find(
      (post) =>
        Math.hypot(x - post.at[0], z - post.at[2]) <= AT_POST &&
        (animation !== 'sit' || post.clip !== undefined),
    );
  }

  /** Le mascotte hanno altre ossa: un loro movimento lascerebbe una persona a braccia aperte. */
  const fits = (clip: AnimationClip, root: Object3D): boolean =>
    clip.tracks.every(({ name }) => root.getObjectByName(PropertyBinding.parseTrackName(name).nodeName));

  /** Chi non ha un movimento che gli serve lo prende da chi lo ha, se lo scheletro è lo stesso. */
  function lend(): void {
    for (const c of characters.values()) {
      if (!c.gaze) continue;
      const needed = [
        ...c.definition.routine.flatMap((step) => (step.kind === 'stay' ? [step.animation] : [])),
        ...c.posts.flatMap((post) => (post.clip ? [post.clip] : [])),
      ];
      for (const name of needed) {
        if (c.actions.has(name)) continue;
        for (const donor of characters.values()) {
          const clip = donor.gaze && donor.clips.find((item) => item.name === name && fits(item, c.root));
          if (!clip) continue;
          c.actions.set(name, c.mixer.clipAction(clip));
          break;
        }
      }
    }
  }

  game.events.on('experience:opened', ({ target }) => {
    if (target.kind !== 'talk') return;
    joinAtTable(target.npcId);
    if (talkingTo !== target.npcId) lineAnimation = 'talk';
    talkingTo = target.npcId;
    // Chi si è appena parlato non ha bisogno di risalutarsi.
    greeted(memoryOf(target.npcId).manners, clock);
  });
  game.events.on('experience:closed', ({ target }) => {
    if (target.kind === 'talk') talkingTo = speaker = null;
  });
  game.events.on('dialogue:line', ({ npcId, dialogueId, nodeId }) => {
    const node = game.content.dialogues.get(dialogueId)?.nodes.find((n) => n.id === nodeId);
    talkingTo = npcId;
    lineAnimation = !node || node.speaker === 'player' ? 'idle' : (node.animation ?? 'talk');
    showSpeaker(npcId);
  });
  game.events.on('dialogue:ended', () => (talkingTo = speaker = null));
  // Chi tiene a una scoperta fatta lì vicino la commenta.
  game.events.on('discovery:found', ({ discoveryId }) => {
    for (const c of characters.values()) {
      const line = `npc.${c.definition.id}.found.${discoveryId}`;
      if (has(line) && distanceTo(c) <= REACT_DISTANCE) bark(c, line);
    }
  });
  // Dopo una partita commenta solo chi ha qualcosa da dire proprio su quel gioco.
  game.events.on('minigame:finished', ({ minigameId, won }) => {
    // I complimenti vanno a chi ce l'ha fatta.
    if (!won) return;
    justDone = minigameId;
    for (const id of game.content.npcs.keys())
      if (has(`npc.${id}.cheer.${minigameId}`)) {
        const memory = memoryOf(id);
        memory.cheer = minigameId;
        memory.manners = newManners();
      }
  });
  game.events.on('activity:completed', ({ activityId }) => {
    updateGates();
    justDone = activityId;
    for (const id of game.content.npcs.keys()) {
      const memory = memoryOf(id);
      memory.cheer = activityId;
      memory.manners = newManners();
    }
  });

  /** 'sit-talk' e gli altri movimenti in più li hanno solo alcuni modelli: chi non li ha fa quello semplice. */
  function play(c: Character, name: string): void {
    const action = c.actions.get(name) ?? c.actions.get(name.startsWith('sit') ? 'sit' : 'idle');
    if (!action || action === c.playing) return;
    takeOver(action, c.playing === null);
    c.playing = action;
  }

  const canBark = () => clock - lastBark >= BARK_GAP;

  function bark(c: Character, textKey: string | null): void {
    if (!textKey) return;
    lastBark = clock;
    game.events.emit('npc:bark', { npcId: c.definition.id, textKey });
  }

  function greet(c: Character): void {
    const { memory } = c;
    const cheer = memory.cheer ? cheerFor(has, c.definition.id, memory.cheer) : null;
    const locked = `npc.${c.definition.id}.locked`;
    if (cheer) bark(c, cheer);
    else if (c.locked && has(locked)) bark(c, locked);
    else bark(c, lineFor(has, `npc.${c.definition.id}.hello`, memory.greetings++));
    memory.cheer = null;
    greeted(memory.manners, clock);
    c.waveLeft = WAVE_SECONDS;
    if (c.gaze) c.lookLeft = LOOK_SECONDS;
  }

  /** Di sfuggita, senza fermarsi: chi passa davanti si guarda. */
  function glance(c: Character, distance: number): void {
    if (!player || !c.gaze || c.lookLeft > 0 || clock < c.glanceAt || distance > GLANCE.within) return;
    const there = headingTo(player[0] - c.walker.x, player[2] - c.walker.z);
    if (Math.abs(angle(c.root.rotation.y, there)) > GLANCE.front) return;
    c.lookLeft = GLANCE.seconds;
    c.glanceAt = clock + GLANCE.every;
  }

  /**
   * Appena si torna nel Garage, chi è lì vicino si volta a guardare e il più vicino dice la sua,
   * senza aspettare di essere raggiunto.
   */
  function react(): void {
    let nearest: Character | null = null;
    for (const c of characters.values()) {
      if (distanceTo(c) > REACT_DISTANCE) continue;
      // Chi muove la testa continua quello che fa e guarda; gli altri salutano.
      if (c.gaze) c.lookLeft = LOOK_SECONDS;
      else c.waveLeft = WAVE_SECONDS;
      if (c.memory.cheer && (!nearest || distanceTo(c) < distanceTo(nearest))) nearest = c;
    }
    if (nearest) greet(nearest);
    justDone = null;
  }

  /** Chi sta parlando lì accanto, se c'è. */
  function company(c: Character): Character | null {
    for (const other of characters.values()) {
      if (other === c || other.walker.animation !== 'talk' || talkingTo === other.definition.id) continue;
      if (Math.hypot(c.walker.x - other.walker.x, c.walker.z - other.walker.z) <= COMPANY) return other;
    }
    return null;
  }

  /** Vicino intera, lontano più rada: la vista dall'alto e la piazza inquadrano tutti insieme. */
  function sketch(c: Character): void {
    if (!game.camera) return;
    const { x, y, z } = game.camera.position;
    const far = Math.hypot(x - c.walker.x, y - 1, z - c.walker.z) > SKETCH;
    if (far === c.sketched) return;
    c.sketched = far;
    for (const part of c.parts) part.geometry.setDrawRange(...(far ? part.far : part.near));
  }

  function inView(c: Character): boolean {
    if (!game.camera) return true;
    body.center.set(c.walker.x, 1, c.walker.z);
    return frustum.intersectsSphere(body);
  }

  /** Chi si incrocia camminando si ferma un momento a parlare. */
  function meet(c: Character): void {
    if (c.walker.animation !== 'walk' || c.meetLeft > 0 || clock - c.metAt < MEET_GAP) return;
    for (const other of characters.values()) {
      const doing = other.walker.animation;
      if (other === c || (doing !== 'walk' && doing !== 'idle')) continue;
      if (other.meetLeft > 0 || clock - other.metAt < MEET_GAP || talkingTo === other.definition.id) continue;
      if (Math.hypot(c.walker.x - other.walker.x, c.walker.z - other.walker.z) > MEET_DISTANCE) continue;
      c.meetWith = other.definition.id;
      other.meetWith = c.definition.id;
      c.meetLeft = other.meetLeft = MEET_SECONDS;
      c.metAt = other.metAt = clock;
      return;
    }
  }

  /** Quanti stanno più vicini di così al giocatore; a parità conta chi viene prima. */
  function closer(c: Character, distance: number): number {
    let count = 0;
    let before = true;
    for (const other of characters.values()) {
      if (other === c) before = false;
      else {
        const theirs = distanceTo(other);
        if (theirs < distance || (before && theirs === distance)) count++;
      }
    }
    return count;
  }

  function step(c: Character, delta: number): void {
    const distance = distanceTo(c);
    const talking = talkingTo === c.definition.id;
    // Con un fumetto appena apparso si aspetta un momento, poi si saluta.
    if (game.mode === 'world' && !talking && canGreet(c.memory.manners, distance, clock) && canBark())
      greet(c);

    // Le stanze sono tante: si disegnano solo i più vicini, quanti ne regge la qualità.
    c.root.visible =
      closer(c, distance) < game.quality.maxNpcs && (place?.sees?.(c.walker.x, c.walker.z) ?? true);
    const seen = c.root.visible && inView(c);
    if (seen) sketch(c);
    c.pending += delta;
    const interval = !seen ? UNSEEN_INTERVAL : overview ? 0 : updateInterval(distance);
    if (!talking && c.pending < interval) return;
    const elapsed = c.pending;
    c.pending = 0;

    const sitting = c.walker.animation === 'sit';
    // Ci si ferma per lasciar passare il giocatore; se resta lì in mezzo, gli si gira attorno.
    const close = c.walker.animation === 'walk' && distance < (c.waiting ? ROOM_AGAIN : PERSONAL_SPACE);
    if (distance >= ROOM_AGAIN) c.halted = 0;
    const inTheWay: boolean = close && c.halted < PATIENCE;
    c.waiting = inTheWay;
    if (inTheWay) c.halted += elapsed;
    if (!talking) meet(c);
    const chatting = characters.get(talks.partnerOf(c.definition.id) ?? '');
    const partner = c.meetLeft > 0 ? characters.get(c.meetWith!) : undefined;
    let animation: string;
    let heading = c.walker.heading;
    /** Il posto di lavoro, quando nessuno lo distrae. */
    let post: Post | undefined;

    if (talking || c.waveLeft > 0 || (inTheWay && !chatting)) {
      // La routine aspetta. Chi è seduto resta seduto e non si gira.
      if (sitting) animation = talking && lineAnimation !== 'idle' ? 'sit-talk' : 'sit';
      else animation = talking ? lineAnimation : c.waveLeft > 0 ? 'wave' : 'idle';
      if (!sitting && player) heading = headingTo(player[0] - c.walker.x, player[2] - c.walker.z);
      c.waveLeft = Math.max(0, c.waveLeft - elapsed);
    } else if (chatting) {
      // A turno: chi dice la battuta muove la bocca, l'altro ascolta girato verso di lui.
      const says = talks.speaks(c.definition.id);
      if (sitting) animation = says ? 'sit-talk' : 'sit';
      else {
        animation = says ? 'talk' : 'idle';
        heading = headingTo(chatting.walker.x - c.walker.x, chatting.walker.z - c.walker.z);
      }
    } else if (partner) {
      animation = 'talk';
      heading = headingTo(partner.walker.x - c.walker.x, partner.walker.z - c.walker.z);
      c.meetLeft -= elapsed;
    } else {
      // Prima ci si gira, poi si parte: senza, il corpo scivola di lato.
      const off = c.walker.animation === 'walk' ? Math.abs(angle(c.root.rotation.y, c.walker.heading)) : 0;
      const pace = Math.min(1, Math.max(PIVOT.least, (PIVOT.stop - off) / (PIVOT.stop - PIVOT.full)));
      walkAmong(c.walker, c.steps, c.routine, elapsed * pace, peopleAround(c), ground);
      if (c.walker.animation === 'walk') c.home = null;
      animation = c.walker.animation;
      heading = c.walker.heading;
      const friend = animation === 'walk' || animation === 'sit' ? null : company(c);
      if (friend) {
        animation = 'talk';
        heading = headingTo(friend.walker.x - c.walker.x, friend.walker.z - c.walker.z);
      } else post = postOf(c);
      if (post?.clip) animation = post.clip;
    }

    // Chi è in piedi e si sente stretto fa posto, anche mentre saluta o chiacchiera.
    if (!talking && !sitting && (animation !== 'walk' || inTheWay)) {
      const fromX = c.walker.x;
      const fromZ = c.walker.z;
      makeRoom(c, peopleAround(c), elapsed);
      if (Math.hypot(c.walker.x - fromX, c.walker.z - fromZ) > 1e-4) animation = 'walk';
    }

    const turn = angle(c.root.rotation.y, heading) * Math.min(1, elapsed * TURN_SPEED);
    c.root.rotation.y += Math.max(-TURN_MOST * elapsed, Math.min(TURN_MOST * elapsed, turn));
    const walked = Math.hypot(c.walker.x - c.root.position.x, c.walker.z - c.root.position.z);
    // Chi è bloccato non marcia sul posto.
    c.stalled = animation === 'walk' && walked < STALL.speed * elapsed ? c.stalled + elapsed : 0;
    if (c.stalled > STALL.after) animation = 'idle';
    c.root.position.set(c.walker.x, 0, c.walker.z);
    const from = c.playing?.getClip().name ?? '';
    play(c, animation);
    const to = c.playing?.getClip().name ?? '';
    if (!seen) {
      // Fuori vista lo scheletro resta fermo, ma nella posa giusta: una foto può riprenderlo da un altro lato.
      if (to !== from) pose(c);
      return;
    }
    // Si rimette a posto al contrario di come si è aggiunto.
    c.gaze?.restore();
    c.gesturer?.restore();
    c.carriage?.restore();
    if (to !== from) c.fade = to.startsWith('sit') || from.startsWith('sit') ? SIT_FADE : FADE;
    if (c.playing) crossfade(c.actions, c.playing, elapsed, c.fade);
    const stride = c.actions.get('walk');
    if (c.track && stride?.isScheduled()) {
      const length = stride.getClip().duration;
      stride.time = c.track(stride.time / length, walked) * length;
    }
    c.mixer.update(elapsed);
    // Seduti si sta come la sedia comanda.
    if (stride && !sitting)
      c.carriage?.apply(stride.getEffectiveWeight(), stride.time / stride.getClip().duration);
    // Il vizio: solo da fermi e liberi, ogni tanto.
    c.idle = animation === 'idle' && !post && !talking ? c.idle + elapsed : 0;
    const habit = c.idle % HABIT.every > HABIT.every - HABIT.seconds ? c.habit : null;
    c.gesturer?.apply(elapsed, game.reducedMotion ? null : (post?.gesture ?? habit));
    // Chi ascolta guarda da dove sta la camera del dialogo; dopo un'attività, chi è vicino guarda il giocatore.
    let target = talking ? (game.camera?.position ?? null) : null;
    if (!talking && !chatting) glance(c, distance);
    if (!talking && c.lookLeft > 0) {
      c.lookLeft = Math.max(0, c.lookLeft - elapsed);
      if (player) target = watched.set(player[0], LOOK_HEIGHT, player[2]);
    } else if (!talking && chatting) {
      const head = chatting.root.getObjectByName('head');
      target = head
        ? head.getWorldPosition(watched)
        : watched.set(chatting.walker.x, LOOK_HEIGHT, chatting.walker.z);
    }
    c.gaze?.apply(elapsed, target);
  }

  /** Chi può mettersi a chiacchierare adesso: visibile, libero, fermo o fermato dall'incontro. */
  const free = (c: Character): boolean =>
    c.root.visible &&
    c.waveLeft === 0 &&
    talkingTo !== c.definition.id &&
    (c.walker.animation !== 'walk' || c.meetLeft > 0);

  /** Due che si sono fermati incrociandosi: solo fra loro. */
  const meeting = (a: Character, b: Character): boolean =>
    a.meetLeft > 0 && a.meetWith === b.definition.id && b.meetWith === a.definition.id;

  /** Due che stanno insieme si parlano a turno, se chi passa li può sentire. */
  function chatter(delta: number): void {
    const pair = talks.pair;
    if (pair) {
      const a = characters.get(pair[0]);
      const b = characters.get(pair[1]);
      // Con una finestra aperta, o se il giocatore se ne va, si lascia perdere.
      const heard = a && b && Math.min(distanceTo(a), distanceTo(b)) <= CHAT_HEARING + 2;
      if (game.mode !== 'world' || !heard) talks.stop(clock);
      else if (talks.update(delta, clock, talkingTo) === 'line') lastBark = clock;
      if (!talks.pair) nextChat = clock + CHAT_EVERY;
      return;
    }
    if (clock < nextChat || game.mode !== 'world' || !canBark()) return;
    for (const a of characters.values()) {
      if (!free(a) || distanceTo(a) > CHAT_HEARING) continue;
      for (const b of characters.values()) {
        if (a === b || !free(b)) continue;
        if ((a.walker.animation === 'walk' || b.walker.animation === 'walk') && !meeting(a, b)) continue;
        if (Math.hypot(a.walker.x - b.walker.x, a.walker.z - b.walker.z) > COMPANY) continue;
        if (!talks.start(a.definition.id, b.definition.id, clock)) continue;
        // La sosta dell'incontro lascia il posto alla conversazione.
        a.meetLeft = b.meetLeft = 0;
        a.metAt = b.metAt = clock;
        lastBark = clock;
        return;
      }
    }
  }

  return {
    async areaEntered(instance, definition, _arrival, models) {
      const current = ++generation;
      characters.clear();
      talkingTo = speaker = null;
      overview = false;
      area = definition;
      place = instance;
      navigator = createNavigator(definition);
      plan = plannerFor(navigator);
      updateGates();
      touchCampus();
      keepsakes.entered(definition.id, instance.scene, instance.sees?.bind(instance));

      // All'aperto si vedono tutti insieme, quindi ne entrano quanti ne regge la qualità. Tra le stanze
      // entrano tutti, e il tetto vale per chi si disegna.
      const present = definition.npcIds
        .map((id) => game.content.npcs.get(id))
        .filter((npc) => npc !== undefined)
        .slice(0, definition.rooms ? definition.npcIds.length : game.quality.maxNpcs);

      await Promise.all(
        present.map(async (npc) => {
          const model = await models.load(npc.modelId);
          // Nel frattempo si è già usciti dall'area.
          if (current !== generation) return;
          const day = openRoutine(npc, isOpen);
          const walker = createWalker(day, plan);
          const root = model.root;
          const height = new Box3().setFromObject(root).max.y;
          dress(root, npc);
          const fill = preparePerson(root, paints);
          root.updateMatrixWorld(true);
          const crown = root.getObjectByName('head')?.getWorldPosition(new Vector3()).y;
          const tall = crown === undefined ? 0 : Math.max(0, height - crown - CROWN);
          allowForPoses(root);
          root.name = `npc-${npc.id}`;
          const parts: Character['parts'][number][] = [];
          root.traverse((node) => {
            const ranges = node instanceof Mesh && figureRanges(node.geometry);
            if (!ranges) return;
            node.geometry.setDrawRange(...ranges.near);
            parts.push({ geometry: node.geometry, ...ranges });
          });
          root.position.set(walker.x, 0, walker.z);
          root.rotation.y = walker.heading;
          instance.scene.add(root);
          const mixer = new AnimationMixer(root);
          const character: Character = {
            definition: npc,
            walker,
            routine: day.routine,
            locked: day.locked,
            root,
            mixer,
            actions: new Map(model.animations.map((clip) => [clip.name, mixer.clipAction(clip)])),
            playing: null,
            gaze: createGaze(root),
            gesturer: null,
            carriage: null,
            track: null,
            stalled: 0,
            habit: MANNERS[npc.modelId]?.habit ?? null,
            // Non tutti insieme: ognuno comincia il conto da un punto suo.
            idle: (characters.size * 4.7) % HABIT.every,
            posts: POSTS.filter((item) => item.npc === npc.id),
            clips: model.animations,
            fade: FADE,
            height: (Number.isFinite(height) && height > 0 ? height : 1.7) + 0.25,
            memory: memoryOf(npc.id),
            waveLeft: 0,
            lookLeft: 0,
            glanceAt: 0,
            pending: 0,
            waiting: false,
            halted: 0,
            body: { x: walker.x, z: walker.z, gap: NPC_GAP },
            steps: newSteps(),
            pressed: 0,
            yielding: 0,
            pusher: null,
            home: null,
            anchor: [0, 0, 0],
            meetLeft: 0,
            meetWith: null,
            metAt: -MEET_GAP,
            parts,
            sketched: false,
            tall,
            fill,
            lit: 0,
          };
          const manner = MANNERS[npc.modelId];
          if (manner) walker.speed = manner.speed;
          const stride = model.animations.find((clip) => clip.name === 'walk');
          if (stride) {
            character.track = gaitTrack(root, stride);
            // Con la traccia il passo lo porta avanti la strada; senza, va a tempo.
            const pace = character.track ? 0 : gaitScale(walker.speed ?? WALK_SPEED, gaitSpeed(root, stride));
            character.actions.get('walk')!.setEffectiveTimeScale(pace);
          }
          character.carriage = manner ? createCarriage(root, manner) : null;
          character.gesturer = createGesturer(
            root,
            character.posts.some((item) => item.gesture === 'sip') ? can(root) : undefined,
          );
          play(character, walker.animation);
          characters.set(npc.id, character);
        }),
      );
      if (current !== generation) return;
      lend();
      for (const c of characters.values()) pose(c);
    },

    areaLeaving() {
      keepsakes.leaving();
      talks.stop(clock);
      generation++;
      talkingTo = speaker = null;
      for (const c of characters.values()) {
        c.mixer.stopAllAction();
        c.root.removeFromParent();
      }
      characters.clear();
      for (const paint of paints) paint.dispose();
      paints.length = 0;
      area = place = null;
      navigator = null;
    },

    update(delta) {
      // Dietro il menu il campus sta fermo.
      if (game.mode === 'menu') return;
      keepsakes.update(delta, game.locate(PLAYER));
      if (characters.size === 0) return;
      clock += delta;
      heartbeat += delta;
      if (heartbeat >= HEARTBEAT) {
        heartbeat = 0;
        touchCampus();
        updateGates();
      }
      player = game.locate(PLAYER);
      if (game.camera) {
        game.camera.updateMatrixWorld();
        projection.multiplyMatrices(game.camera.projectionMatrix, game.camera.matrixWorldInverse);
        frustum.setFromProjectionMatrix(projection);
      }
      if (justDone && game.mode === 'world') react();
      for (const c of characters.values()) {
        step(c, delta);
        light(c, delta);
      }
      aim(delta);
      clearView();
      chatter(delta);
    },
  };
}) satisfies SystemFactory;
