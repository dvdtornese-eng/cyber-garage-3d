import {
  BoxGeometry,
  Mesh,
  MeshBasicMaterial,
  SkinnedMesh,
  type AnimationClip,
  type Group,
  type Skeleton,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import type { GameContent, ModelInstance, ModelScope } from '../contracts';
import picturesUrl from '../assets/models/foto-comuni.bin?url';
import { disposeTree, resourcesOf, shared } from './dispose';
import { isPhone } from './device';
import { capTextures } from './phone-textures';
import { sharePictures } from './pictures';
import { unpack } from './unpack';

interface Loaded {
  scene: Group;
  animations: AnimationClip[];
}
interface Entry {
  loaded: Promise<Loaded>;
  users: number;
}

export type LoadGlb = (url: string) => Promise<Loaded>;

const loader = new GLTFLoader().register(sharePictures);
const download = async (url: string) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response.arrayBuffer();
};
/** Le foto che tornano in più stanze: si scaricano una volta, con la prima stanza. */
let pictures: Promise<Uint8Array> | undefined;
const sharedPictures = () => {
  pictures ??= download(picturesUrl).then((data) => new Uint8Array(data));
  // Un download fallito si può ritentare entrando di nuovo.
  pictures.catch(() => (pictures = undefined));
  return pictures;
};
/** File scaricati in anticipo, finché qualcuno non li apre. */
const ahead = new Map<string, Promise<ArrayBuffer>>();
const loadGlb: LoadGlb = async (url) => {
  const early = ahead.get(url);
  ahead.delete(url);
  const gltf = await loader.parseAsync(await unpack(await (early ?? download(url)), sharedPictures), '');
  // Sul telefono le texture grandi si riducono prima di andare in memoria grafica (`phone-textures.ts`).
  if (isPhone()) await capTextures(gltf.scene);
  return gltf;
};

/**
 * Copia un modello con lo scheletro in comune fra le sue parti: `clone` ne farebbe uno per parte,
 * ognuno con la propria texture delle ossa.
 */
function instantiate(scene: Group, skeletons: Set<Skeleton>) {
  const root = clone(scene);
  const copies = new Map<string, Skeleton>();
  root.traverse((node) => {
    if (!(node instanceof SkinnedMesh)) return;
    const { bones, boneInverses } = node.skeleton;
    const key = [bones.map((bone) => bone.id), boneInverses.map((inverse) => inverse.elements)].join();
    const copy = copies.get(key);
    if (copy) node.bind(copy, node.bindMatrix);
    else copies.set(key, node.skeleton);
  });
  copies.forEach((skeleton) => skeletons.add(skeleton));
  return root;
}

/** Ogni modello si scarica una volta e resta in memoria finché almeno un'area o un'esperienza lo usa. */
export function createModelCache(models: GameContent['models'], load: LoadGlb = loadGlb) {
  const entries = new Map<string, Entry>();

  const acquire = (id: string): Entry => {
    let entry = entries.get(id);
    if (!entry) {
      const model = models.get(id);
      const loaded = model ? load(model.url) : Promise.reject(new Error(`Modello «${id}» sconosciuto`));
      entry = {
        users: 0,
        loaded: loaded.then((gltf) => (resourcesOf(gltf.scene).forEach((r) => shared.add(r)), gltf)),
      };
      entries.set(id, entry);
      // Un download fallito si può ritentare entrando di nuovo.
      entry.loaded.catch(() => entries.delete(id));
    }
    entry.users++;
    return entry;
  };

  const release = (id: string, entry: Entry) => {
    if (--entry.users > 0) return;
    if (entries.get(id) === entry) entries.delete(id);
    entry.loaded.then(
      ({ scene }) => {
        resourcesOf(scene).forEach((resource) => shared.delete(resource));
        disposeTree(scene);
      },
      () => {},
    );
  };

  return {
    get size() {
      return entries.size;
    },
    /** Scarica il file senza aprirlo, così chi arriva dopo non aspetta la rete. */
    prefetch(id: string): void {
      const url = models.get(id)?.url;
      if (!url || entries.has(id) || ahead.has(url)) return;
      const file = download(url);
      ahead.set(url, file);
      // Se non arriva, lo si richiede quando serve.
      file.catch(() => ahead.delete(url));
    },
    scope(): ModelScope {
      const used = new Map<string, Entry>();
      const skeletons = new Set<Skeleton>();
      return {
        async load(id): Promise<ModelInstance> {
          const entry = used.get(id) ?? acquire(id);
          used.set(id, entry);
          try {
            const { scene, animations } = await entry.loaded;
            return { root: instantiate(scene, skeletons), animations, placeholder: false };
          } catch (error) {
            console.error(`Modello «${id}» non caricato`, error);
            const box = new Mesh(
              new BoxGeometry(0.6, 1, 0.6),
              new MeshBasicMaterial({ color: '#ff8a3d', wireframe: true }),
            );
            box.geometry.translate(0, 0.5, 0);
            return { root: box, animations: [], placeholder: true };
          }
        },
        dispose() {
          for (const [id, entry] of used) release(id, entry);
          used.clear();
          // Anche di chi ha già tolto il modello dalla scena.
          skeletons.forEach((skeleton) => skeleton.dispose());
          skeletons.clear();
        },
      };
    },
  };
}
export type ModelCache = ReturnType<typeof createModelCache>;
