// Il segno sopra ogni cosa con cui il giocatore può giocare: postazioni, giochi nascosti, scoperte e persone con cui si
// parla. Il disegno dice che cosa si fa (badge.ts); tutti i segni di un'area costano una chiamata sola.
// Il muro copre il segno (profondità vera): niente sagome che attraversano le pareti.

import { Box3, Mesh, Object3D, Raycaster, Vector3, type Camera, type Scene } from 'three';
import type { AreaDefinition, AreaInstance, SystemFactory } from '../contracts';
import { createBadges, type Badges } from './badge';
import {
  askingNpc,
  planSigns,
  shows,
  sizeAt,
  stateOf,
  type PlannedSign,
  type SignState,
  type SignVisibility,
} from './logic';

/** Ogni quanti secondi si ricalcola lo stato (fatto, chiuso): non serve farlo a ogni fotogramma. */
const REFRESH = 0.25;
const DOWN = new Vector3(0, -1, 0);

interface Solid {
  mesh: Mesh;
  /** Scatola nel mondo, calcolata una volta sola dalla geometria (non rilegge i vertici). */
  box: Box3;
}

function solidsOf(scene: Scene): Solid[] {
  scene.updateMatrixWorld(true);
  const solids: Solid[] = [];
  scene.traverse((node) => {
    if (!(node instanceof Mesh) || !node.visible || node.name.startsWith('segni')) return;
    const { geometry } = node;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    if (!geometry.boundingBox || geometry.boundingBox.isEmpty()) return;
    solids.push({ mesh: node, box: new Box3().copy(geometry.boundingBox).applyMatrix4(node.matrixWorld) });
  });
  return solids;
}

/**
 * Quota della superficie più alta sotto (x, z) e non sopra `top` (pali, scaffali, pergole). Le mesh si leggono
 * una volta sola, all'ingresso; ogni raggio parte da `top` e prova solo le mesh che hanno qualcosa sotto quel punto.
 */
function surfacesOf(scene: Scene): (x: number, z: number, top: number) => number {
  const solids = solidsOf(scene);
  const ray = new Raycaster();
  const origin = new Vector3();
  return (x, z, top) => {
    let highest = 0;
    origin.set(x, top + 0.05, z);
    ray.set(origin, DOWN);
    for (const { mesh, box } of solids) {
      if (box.min.y > top || x < box.min.x || x > box.max.x || z < box.min.z || z > box.max.z) continue;
      for (const hit of ray.intersectObject(mesh, false))
        if (hit.point.y > highest && hit.point.y <= top) highest = hit.point.y;
    }
    return highest;
  };
}

/** Quanto è alta la spilla rispetto alla misura delle regole: il disegno dentro si deve leggere. */
const BADGE = 1.5;

/** Dove sta una persona: la si legge ogni volta, con lo stesso oggetto (niente allocazioni a ogni fotogramma). */
const targetOf = (npcId: PlannedSign['npcId']) => (npcId ? ({ kind: 'npc', id: npcId } as const) : null);

interface Sign extends PlannedSign {
  state: SignState;
  painted: SignState | null;
  target: ReturnType<typeof targetOf>;
}

/** Quota dello schermo (da -1 a 1) oltre cui un segno scende: sopra stanno i pulsanti e il bordo. */
const TOP = 0.84;
/** Di quanto può scendere al massimo, in metri: resta sempre sopra la sua cosa. */
const DROP = 1.1;

const dummy = new Object3D();
const probe = new Vector3();
const playerTarget = { kind: 'player' } as const;
const visibility: SignVisibility = { state: 'open', secret: false, distance: 0, on: false, seen: true };

/** Vicino a una postazione alta il segno uscirebbe dall'inquadratura: scende finché si vede. */
function intoView(at: Vector3, tall: number, camera: Camera): void {
  const high = probe.set(at.x, at.y + tall, at.z).project(camera).y;
  if (probe.z > 1 || high <= TOP) return;
  const low = probe.set(at.x, at.y + tall - DROP, at.z).project(camera).y;
  const share = Math.min(1, (high - TOP) / Math.max(high - low, 1e-3));
  at.y -= DROP * share;
  // Scendendo passa davanti alla sua cosa, non dentro.
  at.addScaledVector(probe.subVectors(camera.position, at).normalize(), 0.6 * share);
}

const createSigns: SystemFactory = (game) => {
  let scene: Scene | null = null;
  /** L'area in cui si è: dice che cosa si vede dalla camera (`sees`). */
  let instance: AreaInstance | null = null;
  let signs: Sign[] = [];
  let badges: Badges | null = null;
  let focused: string | null = null;
  let time = 0;
  let timer = 0;

  game.events.on('interaction:focus', ({ interactableId, npcId }) => {
    focused = interactableId ? `i:${interactableId}` : npcId ? `n:${npcId}` : null;
  });

  const remove = () => {
    badges?.dispose();
    badges = null;
    signs = [];
  };

  const build = (area: AreaInstance, definition: AreaDefinition) => {
    remove();
    scene = area.scene;
    instance = area;
    const planned = planSigns(
      definition,
      (id) => Boolean(game.content.npcs.get(id)?.dialogueId),
      surfacesOf(area.scene),
    );
    const list: Sign[] = planned.map((plan) => ({
      ...plan,
      state: 'open',
      painted: null,
      target: targetOf(plan.npcId),
    }));
    if (list.length) scene.add((badges = createBadges(list.length)).mesh);
    signs = list;
    timer = 0;
  };

  const refreshStates = () => {
    const save = game.save.state;
    for (const sign of signs) {
      if (sign.station) sign.state = stateOf(sign.station, save, game.content);
      else if (sign.npcId) sign.state = askingNpc(sign.npcId, save, game.content) ? 'open' : 'idle';
    }
  };

  return {
    areaEntered(area, definition) {
      build(area, definition);
    },
    areaLeaving() {
      remove();
      scene = null;
      instance = null;
    },
    update(delta) {
      if (!badges) return;
      time += delta;
      timer -= delta;
      if (timer <= 0) {
        timer = REFRESH;
        refreshStates();
      }
      // Con un gioco o un dialogo aperto il mondo si vede ma non si gioca: i segni stanno zitti.
      const on = game.save.state.settings.signs !== false && game.mode === 'world' && !game.walking;
      const still = game.reducedMotion;
      const player = game.locate(playerTarget);
      const px = player?.[0] ?? 0;
      const pz = player?.[2] ?? 0;
      const eye = game.camera.position;
      const { mesh } = badges;
      dummy.quaternion.copy(game.camera.quaternion);

      for (let slot = 0; slot < signs.length; slot++) {
        const sign = signs[slot]!;
        // Una persona si muove: il segno la segue. Senza posizione, nasconde.
        const at = sign.target ? game.locate(sign.target) : null;
        if (sign.target && !at) {
          dummy.scale.setScalar(0);
          dummy.updateMatrix();
          mesh.setMatrixAt(slot, dummy.matrix);
          continue;
        }
        const x = at ? at[0] : sign.base[0];
        const z = at ? at[2] : sign.base[1];
        const y = at ? at[1] + sign.height : sign.height;
        const distance = Math.hypot(x - px, z - pz);
        // Ciò che sta fra la camera e il giocatore è alle sue spalle: coprirebbe la scena.
        const behind = Math.hypot(x - eye.x, z - eye.z) < Math.hypot(px - eye.x, pz - eye.z) - 0.4;
        // Un muro o un'altra stanza in mezzo: il segno non conta (la porta alle spalle resta esclusa sopra).
        const seen = instance?.sees?.(x, z) ?? true;
        visibility.state = sign.state;
        visibility.secret = sign.secret;
        visibility.distance = distance;
        visibility.on = on;
        visibility.seen = seen;
        const visible = !behind && shows(visibility);
        const isFocus = visible && focused === sign.key;
        if (sign.state !== sign.painted) {
          sign.painted = sign.state;
          badges.show(slot, sign.kind, sign.state);
        }
        dummy.position.set(x, y, z);
        if (visible) {
          // Ciò che è aperto o si guarda ondeggia; ciò che è fatto o chiuso sta fermo.
          const live = sign.state === 'open' || isFocus;
          dummy.position.y += live && !still ? Math.sin(time * 2.2 + sign.phase) * 0.05 : 0;
          // La grandezza segue la distanza dalla camera, non dall'avatar: è ciò che si vede sullo schermo.
          const span = eye.distanceTo(dummy.position);
          const tall = sizeAt(span) * BADGE * (isFocus ? 1.3 : sign.state === 'done' ? 0.8 : 1);
          dummy.scale.setScalar(tall);
          // Un passo verso la camera: un palo o uno scaffale proprio sotto il punto non lo taglia a metà.
          dummy.position.addScaledVector(probe.subVectors(eye, dummy.position).normalize(), 0.35);
          intoView(dummy.position, tall, game.camera);
        } else {
          dummy.scale.setScalar(0);
        }
        dummy.updateMatrix();
        mesh.setMatrixAt(slot, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
};

export default createSigns;
