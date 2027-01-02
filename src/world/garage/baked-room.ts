// Stanza arrivata intera da Blender con la sua luce (scripts/stanze/): materiali, riflessi, fuori delle finestre, bordo.

import {
  Box3,
  Color,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  TextureSource,
  Vector3,
  type Material,
  type Object3D,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CUT_HEIGHT, type PlacedRoom } from '../../contracts';
import { wallSpans } from '../../content/join-rooms';
import { withBakedLight } from '../../rendering/baked';
import { isPhone } from '../../rendering/device';
import { capTexture, PHONE_LIGHTMAP_SIDE } from '../../rendering/phone-textures';
import { withSurfaces } from '../../rendering/surfaces';
import { windowGlass } from '../../rendering/glass';
import { lowFirst, type LowFirst } from './low-first';
import { detach, splitMesh } from './pieces';
import { Batch, type Materials, type Piece, type RoomTools, type Trim, type Triple, type View } from './kit';
import { wallsOf } from './shell';

/** Bordo dei muri tagliati nella vista dall'alto. */
function rimOf(room: PlacedRoom, materials: Materials): Mesh {
  const walls = wallsOf(room);
  const edge = new Batch();
  for (const side of ['north', 'south', 'east', 'west'] as const) {
    const wall = walls[side];
    const turned = side === 'east' || side === 'west';
    const middle = (room.min[turned ? 1 : 0] + room.max[turned ? 1 : 0]) / 2;
    for (const [from, to] of wallSpans(room, side)) {
      const start = Math.max(from - middle, -wall.length / 2);
      const end = Math.min(to - middle, wall.length / 2);
      const at = wall.at(((start + end) / 2) * wall.sign, CUT_HEIGHT - 0.01, -0.1);
      const length = end - start + 0.2;
      edge.plane(turned ? 0.2 : length, turned ? length : 0.2, '#e9e3d6', at, [-Math.PI / 2, 0, 0]);
    }
  }
  const rim = edge.mesh(materials.matte);
  rim.visible = false;
  return rim;
}

/** Safari non ha `requestIdleCallback`. */
const whenIdle = (run: () => void) =>
  'requestIdleCallback' in globalThis ? requestIdleCallback(run, { timeout: 200 }) : setTimeout(run, 50);

/** Quanto le lampade dei riflessi sono più forti di come si disegnano. */
const LAMPS = 6;

export interface BakedRoomFiles {
  /** Id del modello della stanza. */
  model: string;
  /** Foglio della luce e il suo valore pieno, da luce.json. */
  light: string;
  scale: number;
  /**
   * Le finestre: quanto è chiaro il vetro nei riflessi e, se nel modello non ci sono vetri (mesh `vetro` e
   * `vetro-satinato`), dove stanno.
   */
  view?: { screened?: boolean; brightness: number; panes?: readonly WindowPane[] };
  /** Da dove si prendono i riflessi. */
  eye: Triple;
  /** Quanto specchia il pavimento: vedi `RoomLook`. */
  gloss: number;
  /** Carattere della luce: vedi `RoomLook`. */
  contrast: number;
  tint: string;
  /** Vero per i punti, nelle misure della stanza, di un arredo che a un certo punto qualcuno porta via. */
  loose?: (x: number, y: number, z: number) => boolean;
}

export interface WindowPane {
  width: number;
  height: number;
  at: Triple;
  /** Rotazione attorno a Y: 0 guarda verso +Z. */
  turn: number;
}

export async function bakedRoom(
  { game, room, materials, models }: RoomTools,
  { model, light, scale, view, eye, gloss, contrast, tint, loose }: BakedRoomFiles,
  /** Altri oggetti da vedere nei riflessi. */
  extra: readonly Object3D[] = [],
): Promise<{
  objects: Object3D[];
  rim: Mesh;
  trim: Trim;
  glass: readonly Mesh[];
  /** Le mesh divise, che arrivano poco dopo l'ingresso: di ogni stanza si disegnano solo i pezzi che la porta scopre. */
  pieces: readonly Piece[];
  /** L'arredo scelto con `loose`, che si mostra e si nasconde da solo. */
  apart: readonly Mesh[];
  moving: ReadonlyMap<string, Mesh>;
}> {
  const loader = new TextureLoader();
  const [{ root }, sheet] = await Promise.all([models.load(model), loader.loadAsync(light)]);
  if (game.quality.level === 'low') {
    // Un quarto della memoria. shortcut: chi cambia qualità dentro il Garage la trova rientrando.
    const { width, height } = sheet.image;
    const half = { resizeWidth: width / 2, resizeHeight: height / 2, resizeQuality: 'high' } as const;
    (sheet as Texture<unknown>).source = new TextureSource<unknown>(
      await createImageBitmap(sheet.image, half),
    );
  }
  if (isPhone()) await capTexture(sheet, PHONE_LIGHTMAP_SIDE);
  sheet.flipY = false;
  sheet.channel = 1;
  sheet.anisotropy = 4;
  sheet.colorSpace = SRGBColorSpace;

  const middle = [(room.min[0] + room.max[0]) / 2, (room.min[1] + room.max[1]) / 2] as const;
  const look = {
    min: new Vector3(room.min[0], 0, room.min[1]),
    max: new Vector3(room.max[0], new Box3().setFromObject(root).max.y, room.max[1]),
    eye: new Vector3(middle[0] + eye[0], eye[1], middle[1] + eye[2]),
    gloss,
    contrast,
    tint: new Color(tint),
  };
  const baked: MeshStandardMaterial[] = [];
  /** Pezzi che la stanza muove da sé, con il nome dato in Blender. */
  const moving = new Map<string, Mesh>();
  const glass: Mesh[] = [];
  /** `from`: una mesh divisa si disegna intera dall'alto e a pezzi da dentro; senza, sempre. */
  const lows: ({ mesh: Mesh; from?: 'above' | 'inside' } & LowFirst)[] = [];
  const still: Mesh[] = [];
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    if (node.name.startsWith('vetro')) {
      glass.push(node);
      return;
    }
    // Ciò che si muove non ha facce nascoste per sempre: si disegna sempre intero.
    const part = /^vertici-mobile-(.+)-colori$/.exec(node.name)?.[1];
    if (part) moving.set(part, node);
    else still.push(node);
    if (node.name === 'luci') {
      node.material = materials.glow;
      return;
    }
    const painted = node.name.endsWith('colori');
    const material = painted
      ? withSurfaces(new MeshStandardMaterial({ vertexColors: true }))
      : ((node.material as Material).clone() as MeshStandardMaterial);
    if (painted) node.geometry.setAttribute('surface', node.geometry.getAttribute('_surface'));
    node.material = withBakedLight(material, scale, node.name.startsWith('foglio') ? sheet : undefined, look);
    node.receiveShadow = true;
    baked.push(material);
  });
  const pieces: Piece[] = [];
  const apart: Mesh[] = [];
  for (const mesh of still) {
    const [rest, away] = (loose && detach(mesh, loose)) ?? [mesh];
    if (away) apart.push(away);
    lows.push({ mesh: rest, ...lowFirst(rest, CUT_HEIGHT) });
  }

  const objects: Object3D[] = [root];
  if (view) {
    const material = new MeshBasicMaterial({ color: '#9aa4c4' });
    material.color.multiplyScalar(view.brightness);
    for (const pane of glass) pane.material = material;
    if (view.panes) {
      // Le finestre di una stanza in una mesh sola.
      const panes = view.panes.map(({ width, height, at, turn }) =>
        new PlaneGeometry(width, height).rotateY(turn).translate(...at),
      );
      const window = new Mesh(mergeGeometries(panes), material);
      objects.push(window);
      glass.push(window);
      for (const pane of panes) pane.dispose();
    }
  }

  const finished = new Map<Mesh, MeshStandardMaterial>();
  const reflections = game.photograph(model, eye, () => {
    // Nei riflessi bastano colore e luce: con i materiali veri ogni stanza farebbe compilare una seconda serie di shader.
    root.traverse((node) => {
      if (!(node instanceof Mesh) || glass.includes(node)) return;
      if (node.name === 'luci') {
        // Nello schermo una lampada è poco più che bianca; riflessa deve restare molto più chiara del resto.
        finished.set(node, node.material as MeshStandardMaterial);
        const lamp = (node.material as MeshBasicMaterial).clone();
        lamp.color.multiplyScalar(LAMPS);
        node.material = lamp;
        return;
      }
      const material = node.material as MeshStandardMaterial;
      finished.set(node, material);
      const plain = new MeshBasicMaterial({
        map: material.map,
        vertexColors: material.vertexColors,
        lightMap: material.lightMap,
        lightMapIntensity: scale,
        side: material.side,
        alphaTest: material.alphaTest,
      });
      plain.color.copy(material.color);
      // Senza foglio, la luce media delle stanze.
      if (!material.lightMap) plain.color.multiplyScalar(0.6);
      node.material = plain;
    });
    return [...objects, ...extra];
  });
  for (const [mesh, material] of finished) {
    (mesh.material as Material).dispose();
    mesh.material = material;
  }
  for (const material of baked) material.envMap = reflections;
  // Nella foto dei riflessi basta un vetro chiaro; adesso diventa trasparente.
  for (const pane of glass) {
    (pane.material as Material).dispose();
    pane.material = windowGlass(reflections, view?.screened || pane.name === 'vetro-satinato');
  }
  const rim = rimOf(room, materials);
  let shown: View = 'inside';
  const trim: Trim = (view) => {
    shown = view;
    const above = view === 'near' || view === 'far';
    for (const { mesh, shares, from } of lows) {
      const [start, length] = shares[view];
      const count = from && (from === 'above') !== above ? 0 : length;
      mesh.visible = count > 0;
      mesh.geometry.setDrawRange(start, count);
    }
  };
  // Un pezzo per volta nei momenti liberi: durante il caricamento allungherebbe l'attesa.
  const waiting = [...lows];
  const refine = () => {
    const next = waiting.pop();
    if (!next || !root.parent) return;
    const parts = next.from ? [] : splitMesh(next.mesh);
    if (parts.length > 1) {
      // Dall'alto si vede tutta la stanza: a pezzi costerebbe solo più chiamate di disegno.
      root.add(next.mesh);
      next.from = 'above';
      waiting.push(next);
      for (const mesh of parts) {
        const low = { mesh, from: 'inside' as const, ...lowFirst(mesh, CUT_HEIGHT) };
        lows.push(low);
        waiting.push(low);
        pieces.push({ mesh, box: new Box3().setFromObject(mesh) });
      }
    } else next.refine();
    trim(shown);
    whenIdle(refine);
  };
  setTimeout(() => whenIdle(refine), 1500);
  // Le geometrie restano in memoria anche per la visita dopo: una stanza lasciata a metà non deve più deciderne i tratti.
  baked[0]?.addEventListener('dispose', () => (waiting.length = 0));
  return {
    objects: [...objects, rim],
    rim,
    moving,
    glass,
    pieces,
    apart,
    trim,
  };
}
