/** I personaggi dell'area: modelli, passeggiate, saluti, chiacchiere e conversazioni. */

import { AnimationMixer, Box3, type AnimationAction, type Object3D } from 'three';
import {
  type AnchorTarget,
  type CharacterAnimation,
  type Id,
  type NpcDefinition,
  type SystemFactory,
  type Vec3,
} from '../contracts';
import { CAMPUS_KEY, NEWS_FLAG, campusFlags, evolve, readCampus } from './logic/campus';
import { advance, createWalker, headingTo, type Walker } from './logic/routine';
import {
  BARK_GAP,
  CHAT_EVERY,
  CHAT_HEARING,
  WAVE_SECONDS,
  canGreet,
  greeted,
  lineFor,
  newManners,
  updateInterval,
  type Manners,
} from './logic/social';

/** Più vicino di così, chi cammina si ferma e lascia passare. */
const PERSONAL_SPACE = 0.9;
const FADE = 0.25;
const TURN_SPEED = 8;
const HEARTBEAT = 60;
/** Più vicini di così, chi è fermo risponde a chi parla. */
const COMPANY = 2;
const PLAYER: AnchorTarget = { kind: 'player' };

/** Ciò che di un personaggio resta anche passando da un'area all'altra. */
interface Memory {
  manners: Manners;
  greetings: number;
  chats: number;
  /** Deve ancora complimentarsi per un'attività finita. */
  cheer: boolean;
}

interface Character {
  definition: NpcDefinition;
  walker: Walker;
  root: Object3D;
  mixer: AnimationMixer;
  actions: Map<string, AnimationAction>;
  playing: AnimationAction | null;
  /** Altezza del fumetto sopra i piedi. La vicinanza si misura solo sul piano XZ. */
  height: number;
  memory: Memory;
  waveLeft: number;
  /** Tempo non ancora applicato, per chi è lontano. */
  pending: number;
}

export default ((game) => {
  const characters = new Map<Id, Character>();
  const memories = new Map<Id, Memory>();
  let generation = 0;
  let clock = 0;
  let lastBark = -BARK_GAP;
  let nextChat = CHAT_EVERY;
  let heartbeat = 0;
  let talkingTo: Id | null = null;
  let lineAnimation: CharacterAnimation = 'talk';
  let player: Vec3 | null = null;

  const has = (key: string) => game.content.texts.has(key);

  function memoryOf(id: Id): Memory {
    let memory = memories.get(id);
    if (!memory) memories.set(id, (memory = { manners: newManners(), greetings: 0, chats: 0, cheer: false }));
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

  game.provideAnchor('npc', (id) => {
    const c = characters.get(id);
    return c ? [c.walker.x, c.height, c.walker.z] : null;
  });

  game.events.on('experience:opened', ({ target }) => {
    if (target.kind !== 'talk') return;
    if (talkingTo !== target.npcId) lineAnimation = 'talk';
    talkingTo = target.npcId;
    // Chi si è appena parlato non ha bisogno di risalutarsi.
    greeted(memoryOf(target.npcId).manners, clock);
  });
  game.events.on('experience:closed', ({ target }) => {
    if (target.kind === 'talk') talkingTo = null;
  });
  game.events.on('dialogue:line', ({ npcId, dialogueId, nodeId }) => {
    const node = game.content.dialogues.get(dialogueId)?.nodes.find((n) => n.id === nodeId);
    talkingTo = npcId;
    lineAnimation = !node || node.speaker === 'player' ? 'idle' : (node.animation ?? 'talk');
  });
  game.events.on('dialogue:ended', () => (talkingTo = null));
  game.events.on('activity:completed', () => {
    for (const id of game.content.npcs.keys()) {
      const memory = memoryOf(id);
      memory.cheer = true;
      memory.manners = newManners();
    }
  });

  function play(c: Character, name: CharacterAnimation): void {
    const action = c.actions.get(name) ?? c.actions.get('idle');
    if (!action || action === c.playing) return;
    action.reset().fadeIn(FADE).play();
    c.playing?.fadeOut(FADE);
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
    const cheer = `npc.${c.definition.id}.cheer`;
    if (memory.cheer && has(cheer)) bark(c, cheer);
    else bark(c, lineFor(has, `npc.${c.definition.id}.hello`, memory.greetings++));
    memory.cheer = false;
    greeted(memory.manners, clock);
    c.waveLeft = WAVE_SECONDS;
  }

  /** Chi sta parlando lì accanto, se c'è. */
  function company(c: Character): Character | null {
    for (const other of characters.values()) {
      if (other === c || other.walker.animation !== 'talk' || talkingTo === other.definition.id) continue;
      if (Math.hypot(c.walker.x - other.walker.x, c.walker.z - other.walker.z) <= COMPANY) return other;
    }
    return null;
  }

  function step(c: Character, delta: number): void {
    const distance = distanceTo(c);
    const talking = talkingTo === c.definition.id;
    // Con un fumetto appena apparso si aspetta un momento, poi si saluta.
    if (game.mode === 'world' && !talking && canGreet(c.memory.manners, distance, clock) && canBark())
      greet(c);

    c.pending += delta;
    if (!talking && c.pending < updateInterval(distance)) return;
    const elapsed = c.pending;
    c.pending = 0;

    const sitting = c.walker.animation === 'sit';
    const inTheWay = c.walker.animation === 'walk' && distance < PERSONAL_SPACE;
    let animation: CharacterAnimation;
    let heading = c.walker.heading;

    if (talking || c.waveLeft > 0 || inTheWay) {
      // La routine aspetta. Chi è seduto resta seduto e non si gira.
      animation = sitting ? 'sit' : talking ? lineAnimation : c.waveLeft > 0 ? 'wave' : 'idle';
      if (!sitting && player) heading = headingTo(player[0] - c.walker.x, player[2] - c.walker.z);
      c.waveLeft = Math.max(0, c.waveLeft - elapsed);
    } else {
      advance(c.walker, c.definition.routine, elapsed);
      animation = c.walker.animation;
      heading = c.walker.heading;
      const friend = animation === 'walk' || animation === 'sit' ? null : company(c);
      if (friend) {
        animation = 'talk';
        heading = headingTo(friend.walker.x - c.walker.x, friend.walker.z - c.walker.z);
      }
    }

    const turn = Math.atan2(Math.sin(heading - c.root.rotation.y), Math.cos(heading - c.root.rotation.y));
    c.root.rotation.y += turn * Math.min(1, elapsed * TURN_SPEED);
    c.root.position.set(c.walker.x, 0, c.walker.z);
    play(c, animation);
    c.mixer.update(elapsed);
  }

  /** Due che stanno insieme, a turno, si fanno sentire da chi passa. */
  function chatter(): void {
    if (clock < nextChat || game.mode !== 'world' || !canBark()) return;
    for (const a of characters.values()) {
      if (a.walker.animation !== 'talk' || talkingTo === a.definition.id || distanceTo(a) > CHAT_HEARING)
        continue;
      for (const b of characters.values()) {
        if (a === b || b.walker.animation === 'walk' || talkingTo === b.definition.id) continue;
        if (Math.hypot(a.walker.x - b.walker.x, a.walker.z - b.walker.z) > COMPANY) continue;
        const speaker = a.memory.chats <= b.memory.chats ? a : b;
        const line = lineFor(has, `npc.${speaker.definition.id}.chat`, speaker.memory.chats++);
        if (line) {
          bark(speaker, line);
          nextChat = clock + CHAT_EVERY;
        }
        return;
      }
    }
  }

  return {
    async areaEntered(area, definition, _arrival, models) {
      const current = ++generation;
      characters.clear();
      talkingTo = null;
      touchCampus();

      const present = definition.npcIds
        .map((id) => game.content.npcs.get(id))
        .filter((npc) => npc !== undefined)
        .slice(0, game.quality.maxNpcs);

      await Promise.all(
        present.map(async (npc) => {
          const model = await models.load(npc.modelId);
          // Nel frattempo si è già usciti dall'area.
          if (current !== generation) return;
          const walker = createWalker(npc);
          const root = model.root;
          const height = new Box3().setFromObject(root).max.y;
          root.name = `npc-${npc.id}`;
          root.position.set(walker.x, 0, walker.z);
          root.rotation.y = walker.heading;
          area.scene.add(root);
          const mixer = new AnimationMixer(root);
          const character: Character = {
            definition: npc,
            walker,
            root,
            mixer,
            actions: new Map(model.animations.map((clip) => [clip.name, mixer.clipAction(clip)])),
            playing: null,
            height: (Number.isFinite(height) && height > 0 ? height : 1.7) + 0.25,
            memory: memoryOf(npc.id),
            waveLeft: 0,
            pending: 0,
          };
          play(character, walker.animation);
          characters.set(npc.id, character);
        }),
      );
    },

    areaLeaving() {
      generation++;
      talkingTo = null;
      for (const c of characters.values()) {
        c.mixer.stopAllAction();
        c.root.removeFromParent();
      }
      characters.clear();
    },

    update(delta) {
      // Dietro il menu il campus sta fermo.
      if (game.mode === 'menu' || characters.size === 0) return;
      clock += delta;
      heartbeat += delta;
      if (heartbeat >= HEARTBEAT) {
        heartbeat = 0;
        touchCampus();
      }
      player = game.locate(PLAYER);
      for (const c of characters.values()) step(c, delta);
      chatter();
    },
  };
}) satisfies SystemFactory;
