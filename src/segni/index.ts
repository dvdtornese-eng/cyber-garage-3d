// Il segno sopra ogni cosa con cui il giocatore può giocare: postazioni, giochi nascosti, scoperte e persone con cui si
// parla. Il disegno dice che cosa si fa (badge.ts); tutti i segni di un'area costano una chiamata sola.
// Il muro copre il segno (profondità vera): niente sagome che attraversano le pareti.

import {
  Box3,
  Color,
  Matrix4,
  Mesh,
  Object3D,
  Raycaster,
  Vector3,
  type Camera,
  type PerspectiveCamera,
  type Scene,
} from 'three';
import type { AreaDefinition, AreaInstance, SystemFactory, TextKey, Vec3 } from '../contracts';
import { createBadges, type Badges } from './badge';
import {
  askingNpc,
  heightOf,
  planSigns,
  shows,
  sizeAt,
  stateOf,
  surfaceTop,
  tipBeside,
  verbOf,
  type PlannedSign,
  type SignState,
  type SignVisibility,
} from './logic';
import './segni.css';
import { createTouch, hitSign, type HitBox } from './touch';
import { createWelcome } from './welcome';

/** Ogni quanti secondi si ricalcola lo stato (fatto, chiuso): non serve farlo a ogni fotogramma. */
const REFRESH = 0.25;
const DOWN = new Vector3(0, -1, 0);
/** Un ingombro più largo di così (in metri, su x e su z) è una stanza o un pezzo lungo: non si legge a raggi. */
const NEAR_SIZE = 3;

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
    const box = new Box3().copy(geometry.boundingBox).applyMatrix4(node.matrixWorld);
    // Solo gli ingombri vicini a una postazione: un pezzo lungo o una stanza intera costerebbe troppo a ogni raggio.
    if (box.max.x - box.min.x <= NEAR_SIZE && box.max.z - box.min.z <= NEAR_SIZE)
      solids.push({ mesh: node, box });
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

/** Lato minimo di ciò che si può premere, in pixel. */
const FINGER = 44;
/** Mezza larghezza, in pixel, della cosa sotto il segno: anche premendo lì il segno risponde. */
const THING = 32;
/** Il colore di un segno premuto con il movimento ridotto: vira al lime. */
const PRESSED = new Color(0.6, 1.5, 0.6);
const PLAIN = new Color(1, 1, 1);

/** Quanto è alta la spilla rispetto alla misura delle regole: il disegno dentro si deve leggere. */
const BADGE = 1.5;

/** Dove sta una persona: la si legge ogni volta, con lo stesso oggetto (niente allocazioni a ogni fotogramma). */
const targetOf = (npcId: PlannedSign['npcId']) => (npcId ? ({ kind: 'npc', id: npcId } as const) : null);

interface Sign extends PlannedSign {
  state: SignState;
  painted: SignState | null;
  target: ReturnType<typeof targetOf>;
  /** La superficie sotto la postazione è stata cercata (le persone non ne hanno bisogno). */
  scanned: boolean;
}

type SurfaceAt = (x: number, z: number, top: number) => number;

/** Quota dello schermo (da -1 a 1) oltre cui un segno scende: sopra stanno i pulsanti e il bordo. */
const TOP = 0.84;
/** Di quanto può scendere al massimo, in metri: resta sempre sopra la sua cosa. */
const DROP = 1.1;

const dummy = new Object3D();
const probe = new Vector3();
const playerTarget = { kind: 'player' } as const;
const visibility: SignVisibility = { state: 'open', secret: false, distance: 0, on: false, seen: true };

/** Larghezza della spilla rispetto all'altezza, come le caselle dell'atlante. */
const SHAPE = 0.8;
/** Altezza massima sullo schermo, in pixel, della spilla che si guarda. */
const TALLEST = 64;
const tip = { x: 0, y: 0 };

/**
 * La spilla che si guarda sta accanto all'etichetta della postazione (src/ui), che altrimenti la coprirebbe, e
 * accanto a lei la parola dell'azione. L'etichetta si legge dal DOM: si sposta da sola per non coprire il resto.
 * Da vicino la spilla non supera `TALLEST` sullo schermo. Restituisce la sua grandezza, in metri.
 */
function besidePrompt(
  overlay: HTMLElement,
  prompt: HTMLElement,
  word: HTMLElement,
  camera: PerspectiveCamera,
  at: Vector3,
  tall: number,
): number {
  const view = overlay.getBoundingClientRect();
  const depth = probe.copy(at).applyMatrix4(camera.matrixWorldInverse).z;
  if (depth >= 0 || !view.width || !view.height) return tall;
  const full = (tall / (-depth * 2 * Math.tan((camera.fov * Math.PI) / 360))) * camera.zoom * view.height;
  const height = Math.min(full, TALLEST);
  const width = height * SHAPE;
  if (!prompt.hidden) {
    const box = prompt.getBoundingClientRect();
    probe.copy(at).project(camera);
    const z = probe.z;
    tipBeside(
      {
        left: box.left - view.left,
        top: box.top - view.top,
        right: box.right - view.left,
        bottom: box.bottom - view.top,
      },
      width,
      height,
      tip,
    );
    at.set((tip.x / view.width) * 2 - 1, 1 - (tip.y / view.height) * 2, z).unproject(camera);
  } else {
    probe.copy(at).project(camera);
    tip.x = ((probe.x + 1) / 2) * view.width;
    tip.y = ((1 - probe.y) / 2) * view.height;
  }
  // La parola a destra della testa della spilla; se esce dallo schermo o finisce sulla mini-mappa, a sinistra.
  const y = tip.y - height * 0.62 - word.offsetHeight / 2;
  let x = tip.x + width / 2 + 2;
  const end = x + word.offsetWidth;
  const map = overlay.querySelector('.cg-minimap')?.getBoundingClientRect();
  const onMap =
    map &&
    end > map.left - view.left &&
    x < map.right - view.left &&
    y < map.bottom - view.top &&
    y + word.offsetHeight > map.top - view.top;
  if (end > view.width - 8 || onMap) x = tip.x - width / 2 - 2 - word.offsetWidth;
  word.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  return (tall * height) / full;
}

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
  /** Ricerca della superficie sotto le postazioni: una per fotogramma, partendo da quella più vicina al giocatore. */
  let surfaceAt: SurfaceAt | null = null;
  let badges: Badges | null = null;
  let focused: string | null = null;
  let time = 0;
  let timer = 0;

  // La parola dell'azione, solo sul segno che si guarda. Chi legge lo schermo ha già l'etichetta della postazione.
  const word = document.createElement('p');
  word.className = 'cg-sign-verb';
  word.setAttribute('aria-hidden', 'true');
  word.hidden = true;
  game.overlay.append(word);
  let wording: TextKey | null = null;
  let prompt: HTMLElement | null = null;

  const welcome = createWelcome(game);

  const touch = createTouch((type, feedback) => game.events.emit(type, feedback));
  /** Il posto colorato al fotogramma prima, da rimettere com'era. */
  let tintedSlot = -1;

  game.events.on('interaction:focus', ({ interactableId, npcId }) => {
    const next = interactableId ? `i:${interactableId}` : npcId ? `n:${npcId}` : null;
    if (next && next !== focused) touch.poke(next);
    focused = next;
  });

  /** I riquadri sullo schermo dei segni visibili e delle loro cose: si calcolano solo quando si preme. */
  const hitBoxes = (width: number, height: number): HitBox[] => {
    const boxes: HitBox[] = [];
    if (!badges) return boxes;
    const matrix = new Matrix4();
    const size = new Vector3();
    const tip = new Vector3();
    const up = new Vector3();
    /** Porta un punto del mondo in pixel, sul posto; falso se sta dietro la camera. */
    const onScreen = (point: Vector3): boolean => {
      point.project(game.camera);
      const ahead = point.z <= 1;
      point.set(((point.x + 1) / 2) * width, ((1 - point.y) / 2) * height, 0);
      return ahead;
    };
    for (let slot = 0; slot <= signs.length; slot++) {
      badges.mesh.getMatrixAt(slot, matrix);
      const tall = size.setFromMatrixScale(matrix).y;
      // L'ultimo posto è di chi si guarda: il suo segno sta lì.
      const sign = slot < signs.length ? signs[slot] : signs.find((item) => item.key === focused);
      if (!sign || tall === 0) continue;
      tip.setFromMatrixPosition(matrix);
      const at: Vec3 = [tip.x, tip.y, tip.z];
      up.setFromMatrixColumn(game.camera.matrixWorld, 1).multiplyScalar(tall).add(tip);
      if (!onScreen(tip) || !onScreen(up)) continue;
      const half = Math.max(FINGER, (tip.y - up.y) * SHAPE) / 2;
      const middle = (tip.y + up.y) / 2;
      boxes.push({
        key: sign.key,
        left: tip.x - half,
        right: tip.x + half,
        top: Math.min(up.y, middle - FINGER / 2),
        bottom: Math.max(tip.y, middle + FINGER / 2),
        at,
      });
      const where = sign.target ? game.locate(sign.target) : null;
      const x = where ? where[0] : sign.base[0];
      const z = where ? where[2] : sign.base[1];
      // Di una persona si conosce la testa, di una postazione l'altezza del segno: la cosa va da lì a terra.
      tip.set(x, 0, z);
      up.set(x, where ? where[1] : Math.max(sign.height, 1), z);
      if (!onScreen(tip) || !onScreen(up)) continue;
      boxes.push({
        key: sign.key,
        left: tip.x - THING,
        right: tip.x + THING,
        top: up.y,
        bottom: tip.y,
        at,
      });
    }
    return boxes;
  };

  // Premendo, non rilasciando: la risposta arriva subito, anche se poi si apre un gioco o si gira la visuale.
  game.canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || game.mode !== 'world') return;
    const view = game.canvas.getBoundingClientRect();
    const boxes = hitBoxes(view.width, view.height);
    touch.press(event.pointerType, hitSign(event.clientX - view.left, event.clientY - view.top, boxes));
  });
  // Nella vista dall'alto (M) i segni sono piccoli e si confondono con le etichette: stanno spenti.
  let overviewOpen = false;
  game.events.on('overview:changed', ({ open }) => {
    overviewOpen = open;
  });

  const remove = () => {
    badges?.dispose();
    badges = null;
    signs = [];
    surfaceAt = null;
    tintedSlot = -1;
    word.hidden = true;
  };

  const build = (area: AreaInstance, definition: AreaDefinition) => {
    remove();
    scene = area.scene;
    instance = area;
    const planned = planSigns(definition, (id) => Boolean(game.content.npcs.get(id)?.dialogueId));
    const list: Sign[] = planned.map((plan) => ({
      ...plan,
      state: 'open',
      painted: null,
      target: targetOf(plan.npcId),
      scanned: !plan.station,
    }));
    if (list.length) {
      // Un posto in più, l'ultimo: ci va il segno che si guarda, così si disegna sopra gli altri.
      // Le posizioni cambiano mentre si gira: una sfera calcolata una volta sola potrebbe tagliare tutti i segni.
      badges = createBadges(list.length + 1);
      badges.mesh.frustumCulled = false;
      // Il colore per segno esiste da subito: aggiungerlo dopo farebbe ricompilare il materiale.
      for (let slot = 0; slot <= list.length; slot++) badges.mesh.setColorAt(slot, PLAIN);
      scene.add(badges.mesh);
    }
    signs = list;
    surfaceAt = list.some((sign) => !sign.scanned) ? surfacesOf(area.scene) : null;
    timer = 0;
  };

  const refreshStates = () => {
    const save = game.save.state;
    for (const sign of signs) {
      if (sign.station) sign.state = stateOf(sign.station, save, game.content);
      else if (sign.npcId) sign.state = askingNpc(sign.npcId, save, game.content) ? 'open' : 'idle';
    }
  };

  /** Cerca la superficie sotto la postazione più vicina che non l'ha ancora avuta: un solo raggio per fotogramma. */
  const scanNearest = () => {
    if (!surfaceAt) return;
    const player = game.locate(playerTarget);
    const px = player?.[0] ?? 0;
    const pz = player?.[2] ?? 0;
    let pick: Sign | null = null;
    let best = Infinity;
    for (const sign of signs) {
      if (sign.scanned) continue;
      const d = Math.hypot(sign.base[0] - px, sign.base[1] - pz);
      if (d < best) {
        best = d;
        pick = sign;
      }
    }
    if (!pick) {
      surfaceAt = null;
      return;
    }
    pick.scanned = true;
    const surface = surfaceAt(pick.base[0], pick.base[1], surfaceTop(pick.label));
    pick.height = heightOf(pick.label, surface, pick.offset);
  };

  return {
    areaEntered(area, definition) {
      build(area, definition);
      welcome.entered(definition);
    },
    areaLeaving() {
      remove();
      scene = null;
      instance = null;
    },
    update(delta) {
      welcome.update(overviewOpen);
      if (!badges) return;
      time += delta;
      timer -= delta;
      if (timer <= 0) {
        timer = REFRESH;
        refreshStates();
      }
      scanNearest();
      // Con un gioco o un dialogo aperto il mondo si vede ma non si gioca: i segni stanno zitti.
      const on =
        game.save.state.settings.signs !== false && game.mode === 'world' && !game.walking && !overviewOpen;
      const still = game.reducedMotion;
      const player = game.locate(playerTarget);
      const px = player?.[0] ?? 0;
      const pz = player?.[2] ?? 0;
      const eye = game.camera.position;
      const { mesh } = badges;
      dummy.quaternion.copy(game.camera.quaternion);
      let worded = false;
      const front = signs.length;
      let tint = -1;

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
          const live = sign.state === 'open' || sign.state === 'busy' || isFocus;
          dummy.position.y += live && !still ? Math.sin(time * 2.2 + sign.phase) * 0.05 : 0;
          // La grandezza segue la distanza dalla camera, non dall'avatar: è ciò che si vede sullo schermo.
          const span = eye.distanceTo(dummy.position);
          const pulse = isFocus && !still ? 1 + Math.sin(time * 4) * 0.05 : 1;
          const tall = sizeAt(span) * BADGE * (isFocus ? 1.3 * pulse : sign.state === 'done' ? 0.8 : 1);
          dummy.scale.setScalar(tall);
          // Un passo verso la camera: un palo o uno scaffale proprio sotto il punto non lo taglia a metà.
          dummy.position.addScaledVector(probe.subVectors(eye, dummy.position).normalize(), 0.35);
          intoView(dummy.position, tall, game.camera);
          if (isFocus) {
            const key = verbOf(sign.kind, sign.state);
            if (key !== wording || word.hidden) {
              wording = key;
              word.textContent = game.text(key);
              word.hidden = false;
            }
            if (!prompt?.isConnected) prompt = game.overlay.querySelector<HTMLElement>('.cg-prompt');
            if (prompt)
              dummy.scale.setScalar(
                besidePrompt(game.overlay, prompt, word, game.camera, dummy.position, tall),
              );
            worded = true;
          }
        } else {
          dummy.scale.setScalar(0);
        }
        dummy.scale.multiplyScalar(touch.scale(sign.key, still));
        if (visible && touch.tinted(sign.key, still)) tint = isFocus ? front : slot;
        dummy.updateMatrix();
        if (isFocus) {
          badges.show(front, sign.kind, sign.state);
          mesh.setMatrixAt(front, dummy.matrix);
          dummy.scale.setScalar(0);
          dummy.updateMatrix();
        }
        mesh.setMatrixAt(slot, dummy.matrix);
      }
      if (!worded) {
        word.hidden = true;
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        mesh.setMatrixAt(front, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (tint !== tintedSlot) {
        if (tintedSlot >= 0) mesh.setColorAt(tintedSlot, PLAIN);
        if (tint >= 0) mesh.setColorAt(tint, PRESSED);
        tintedSlot = tint;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
      touch.step(delta);
    },
  };
};

export default createSigns;
