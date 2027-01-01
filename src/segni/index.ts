// Il segno sopra ogni cosa con cui il giocatore può giocare: postazioni, giochi nascosti, scoperte e persone con cui si
// parla. Una forma per tipo, una mesh istanziata per tipo: con la luce e la geometria già al limite costa poco.
// Il muro copre il segno (profondità vera): niente sagome che attraversano le pareti.

import {
  Box3,
  BoxGeometry,
  Color,
  ConeGeometry,
  IcosahedronGeometry,
  InstancedMesh,
  Material,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Raycaster,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
  type Scene,
} from 'three';
import type { AreaDefinition, AreaInstance, SystemFactory } from '../contracts';
import {
  askingNpc,
  planSigns,
  planar,
  shows,
  sizeAt,
  stateOf,
  type PlannedSign,
  type SignKind,
  type SignState,
} from './logic';

/** Ogni quanti secondi si ricalcola lo stato (fatto, chiuso): non serve farlo a ogni fotogramma. */
const REFRESH = 0.25;
/** Da qui si cerca in basso ciò che sta sotto un punto: sotto il soffitto del Garage (5,05 m), così non lo prende. */
const SCAN_TOP = 4.9;
const DOWN = new Vector3(0, -1, 0);

/** Quota della superficie più alta sotto ogni punto dell'area (pali, scaffali, pergole). Una volta sola, all'ingresso. */
function surfacesOf(scene: Scene): (x: number, z: number) => number {
  scene.updateMatrixWorld(true);
  const meshes: { mesh: Mesh; box: Box3 }[] = [];
  scene.traverse((node) => {
    if (!(node instanceof Mesh) || !node.visible || node.name.startsWith('segni')) return;
    const box = new Box3().setFromObject(node);
    if (!box.isEmpty() && box.min.y <= SCAN_TOP) meshes.push({ mesh: node, box });
  });
  const ray = new Raycaster();
  const origin = new Vector3();
  return (x, z) => {
    let top = 0;
    origin.set(x, SCAN_TOP, z);
    ray.set(origin, DOWN);
    for (const { mesh, box } of meshes) {
      if (x < box.min.x || x > box.max.x || z < box.min.z || z > box.max.z) continue;
      for (const hit of ray.intersectObject(mesh, false))
        if (hit.point.y > top && hit.point.y <= SCAN_TOP) top = hit.point.y;
    }
    return top;
  };
}

/** Arancione per ciò che si può fare, lime per ciò che è fatto: la stessa palette del gioco (`ui/tema.css`). */
const PAINT: Record<SignState | 'focus', Color> = {
  open: new Color('#fa9f0b'),
  focus: new Color('#ffd36b'),
  done: new Color('#8fdc14'),
  soon: new Color('#8a8270'),
  locked: new Color('#6b6456'),
  idle: new Color('#fff6e2'),
};

const SHAPE: Record<SignKind, () => BufferGeometry> = {
  activity: () => new BoxGeometry(0.7, 0.7, 0.7).rotateX(Math.PI / 4).rotateZ(Math.PI / 4),
  play: () => new ConeGeometry(0.62, 1.1, 3).rotateZ(Math.PI),
  discover: () => new IcosahedronGeometry(0.5, 0),
  talk: () => new SphereGeometry(0.42, 10, 8),
  go: () => new ConeGeometry(0.5, 0.9, 4).rotateZ(Math.PI),
};

interface Sign extends PlannedSign {
  /** Posizione nella mesh del suo tipo. */
  slot: number;
  state: SignState;
  painted: SignState | 'focus' | null;
}

const dummy = new Object3D();

const createSigns: SystemFactory = (game) => {
  let scene: Scene | null = null;
  let signs: Sign[] = [];
  let meshes: Partial<Record<SignKind, InstancedMesh>> = {};
  let geometries: BufferGeometry[] = [];
  let materials: Material[] = [];
  let focused: string | null = null;
  let time = 0;
  let timer = 0;

  game.events.on('interaction:focus', ({ interactableId, npcId }) => {
    focused = interactableId ? `i:${interactableId}` : npcId ? `n:${npcId}` : null;
  });

  const remove = () => {
    for (const mesh of Object.values(meshes)) {
      mesh?.removeFromParent();
      mesh?.dispose();
    }
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    meshes = {};
    geometries = [];
    materials = [];
    signs = [];
  };

  const build = (area: AreaInstance, definition: AreaDefinition) => {
    remove();
    scene = area.scene;
    const planned = planSigns(
      definition,
      (id) => Boolean(game.content.npcs.get(id)?.dialogueId),
      surfacesOf(area.scene),
    );
    const list: Sign[] = planned.map((plan) => ({
      ...plan,
      slot: 0,
      state: 'open',
      painted: null,
    }));
    const counts: Partial<Record<SignKind, number>> = {};
    for (const sign of list) {
      sign.slot = counts[sign.kind] ?? 0;
      counts[sign.kind] = sign.slot + 1;
    }
    for (const kind of Object.keys(counts) as SignKind[]) {
      const geometry = SHAPE[kind]();
      geometries.push(geometry);
      const material = new MeshBasicMaterial({ toneMapped: false });
      materials.push(material);
      const mesh = new InstancedMesh(geometry, material, counts[kind]!);
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.name = `segni-${kind}`;
      meshes[kind] = mesh;
      scene.add(mesh);
    }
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
    },
    update(delta) {
      if (!scene || signs.length === 0) return;
      time += delta;
      timer -= delta;
      if (timer <= 0) {
        timer = REFRESH;
        refreshStates();
      }
      // Con un gioco o un dialogo aperto il mondo si vede ma non si gioca: i segni stanno zitti.
      const on = game.save.state.settings.signs !== false && game.mode === 'world' && !game.walking;
      const still = game.reducedMotion;
      const player = game.locate({ kind: 'player' });
      const px = player?.[0] ?? 0;
      const pz = player?.[2] ?? 0;
      const eye = game.camera.position;
      const touched = new Set<SignKind>();

      for (const sign of signs) {
        const mesh = meshes[sign.kind]!;
        touched.add(sign.kind);
        // Una persona si muove: il segno la segue. Senza posizione, nasconde.
        const at = sign.npcId ? game.locate({ kind: 'npc', id: sign.npcId }) : null;
        if (sign.npcId && !at) {
          dummy.scale.setScalar(0);
          dummy.updateMatrix();
          mesh.setMatrixAt(sign.slot, dummy.matrix);
          continue;
        }
        const x = at ? at[0] : sign.base[0];
        const z = at ? at[2] : sign.base[1];
        const y = at ? at[1] + sign.height : sign.height;
        const distance = planar(px, pz, [x, 0, z]);
        const visible = shows({ state: sign.state, secret: sign.secret, distance, on });
        const isFocus = visible && focused === sign.key;
        const paint: SignState | 'focus' = isFocus ? 'focus' : sign.state;
        if (paint !== sign.painted) {
          sign.painted = paint;
          mesh.setColorAt(sign.slot, PAINT[paint]);
        }
        dummy.position.set(x, y, z);
        if (visible) {
          // Ciò che è aperto o si guarda gira e ondeggia; ciò che è fatto o chiuso sta fermo.
          const live = sign.state === 'open' || isFocus;
          const moving = live && !still;
          dummy.position.y += moving ? Math.sin(time * 2.2 + sign.phase) * 0.05 : 0;
          dummy.rotation.set(0, moving ? time * 1.2 + sign.phase : 0, 0);
          // La grandezza segue la distanza dalla camera, non dall'avatar: è ciò che si vede sullo schermo.
          const span = eye.distanceTo(dummy.position);
          dummy.scale.setScalar(sizeAt(span) * (isFocus ? 1.3 : sign.state === 'done' ? 0.8 : 1));
        } else {
          dummy.scale.setScalar(0);
        }
        dummy.updateMatrix();
        mesh.setMatrixAt(sign.slot, dummy.matrix);
      }

      for (const kind of touched) {
        const mesh = meshes[kind]!;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    },
  };
};

export default createSigns;
