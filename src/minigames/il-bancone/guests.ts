// Chi viene al bancone: le persone vere del Garage, che arrivano camminando, aspettano e se ne vanno.

import * as THREE from 'three';
import { allowForPoses } from '../../animation/pose-bounds';
import npcs, { STYLES } from '../../content/npcs/garage';
import { figureRanges } from '../../rendering/coarse';
import { seeded } from '../shell/random';
import type { ShellContext } from '../shell/types';

const CAST = ['teo', 'ada', 'rocco', 'amal', 'lina', 'miro', 'nives', 'tullio'];
const PACE = 1.15;
/** Da dove si arriva e dove si va, ai lati dell'inquadratura. */
const AWAY = 2.9;

interface Person {
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  clips: Record<'idle' | 'walk' | 'wave', THREE.AnimationAction | undefined>;
  x: number;
  /** Dove va; `leaving`: dopo il saluto esce di scena. */
  goal: number;
  turn: number;
  leaving: boolean;
  /** Secondi di saluto che restano. */
  wave: number;
  walking: number;
}

export function createGuests(
  context: Pick<ShellContext, 'models' | 'seed' | 'reducedMotion'>,
  parent: THREE.Object3D,
  seats: readonly number[],
  depth: number,
  many: number,
) {
  const random = seeded(context.seed + 17);
  const order = CAST.map((id) => [random(), id] as const)
    .sort((a, b) => a[0] - b[0])
    .map(([, id]) => id);
  const paints: THREE.Material[] = [];
  const people: (Person | null)[] = order.map(() => null);
  /** Chi è già stato chiamato al bancone, e a quale posto: il suo corpo può arrivare dopo. */
  const called = new Map<number, number>();
  let gone = false;

  function dress(root: THREE.Object3D, id: string): void {
    const cast = npcs.find((npc) => npc.id === id);
    const colors: Record<string, string | undefined> = cast && 'colors' in cast ? { ...cast.colors } : {};
    root.traverse((node) => {
      if (STYLES[id] && node.name.startsWith('hair-')) node.visible = node.name === `hair-${STYLES[id]}`;
      if (node.name === 'backpack') node.visible = false;
      if (!(node instanceof THREE.Mesh)) return;
      // I corpi hanno anche una copia più rada, per quando sono lontani: qui si disegna solo quella intera.
      const ranges = figureRanges(node.geometry);
      if (ranges) node.geometry.setDrawRange(...ranges.near);
      // Le ombre dei corpi raddoppierebbero i triangoli.
      node.castShadow = node.receiveShadow = false;
      const tint = (material: THREE.Material) => {
        const color = colors[material.name];
        if (!color) return material;
        const copy = (material as THREE.MeshStandardMaterial).clone();
        copy.color.set(color);
        paints.push(copy);
        return copy;
      };
      node.material = Array.isArray(node.material) ? node.material.map(tint) : tint(node.material);
    });
  }
  order.slice(0, many).forEach((id, i) => {
    void context.models.load(`npc-${id}`).then(({ root, animations }) => {
      if (gone) return;
      dress(root, id);
      allowForPoses(root);
      const mixer = new THREE.AnimationMixer(root);
      const action = (name: string) => {
        const clip = animations.find((one) => one.name === name);
        const made = clip && mixer.clipAction(clip).play();
        made?.setEffectiveWeight(name === 'idle' ? 1 : 0);
        return made;
      };
      people[i] = {
        root,
        mixer,
        clips: { idle: action('idle'), walk: action('walk'), wave: action('wave') },
        x: 0,
        goal: 0,
        turn: 0,
        leaving: false,
        wave: 0,
        walking: 0,
      };
      mixer.setTime(i * 0.7);
      root.visible = false;
      root.position.z = depth;
      parent.add(root);
      const seat = called.get(i);
      if (seat !== undefined) arrive(i, seat);
    });
  });
  const person = (who: number) => people[who % order.length];

  function arrive(who: number, seat: number): void {
    called.set(who % order.length, seat);
    const one = person(who);
    if (!one) return;
    const goal = seats[seat]!;
    const side = goal > 0 || (goal === 0 && who % 2) ? 1 : -1;
    Object.assign(one, { goal, x: context.reducedMotion ? goal : side * AWAY, leaving: false, wave: 0 });
    one.turn = context.reducedMotion ? 0 : (-side * Math.PI) / 2;
    one.root.visible = true;
  }

  return {
    arrive,
    leave(who: number, happy: boolean): void {
      called.delete(who % order.length);
      const one = person(who);
      if (!one) return;
      one.leaving = true;
      one.wave = happy && one.clips.wave ? 1.5 : 0;
      one.goal = one.x >= 0 ? AWAY : -AWAY;
    },
    /** È già davanti al bancone? */
    here: (who: number) => {
      const one = person(who);
      return !one || Math.abs(one.x - one.goal) < 0.25;
    },
    pose(delta: number): void {
      for (const one of people) {
        if (!one?.root.visible) continue;
        one.wave = Math.max(0, one.wave - delta);
        const far = one.goal - one.x;
        const moving = !one.wave && Math.abs(far) > 0.01;
        if (moving) one.x += Math.sign(far) * Math.min(Math.abs(far), delta * PACE);
        if (one.leaving && !moving && !one.wave) one.root.visible = false;
        const heading = moving ? (Math.sign(far) * Math.PI) / 2 : 0;
        one.turn += (heading - one.turn) * Math.min(1, delta * 7);
        one.walking += ((moving ? 1 : 0) - one.walking) * Math.min(1, delta * 8);
        const { idle, walk, wave } = one.clips;
        const waving = Math.min(1, one.wave * 3) * (1 - one.walking);
        walk?.setEffectiveWeight(one.walking);
        wave?.setEffectiveWeight(waving);
        idle?.setEffectiveWeight(Math.max(0, 1 - one.walking - waving));
        one.mixer.update(delta);
        one.root.position.x = one.x;
        one.root.rotation.y = one.turn;
      }
    },
    dispose(): void {
      gone = true;
      for (const paint of paints) paint.dispose();
      for (const one of people) one?.mixer.stopAllAction();
    },
  };
}
