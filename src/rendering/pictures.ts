// Le stesse foto tornano in più modelli: si decodificano e si tengono nella memoria grafica una volta sola.

import { Texture } from 'three';
import type { GLTFLoaderPlugin, GLTFParser } from 'three/addons/loaders/GLTFLoader.js';

type Picture = Texture<unknown>['source'];

const ready = new Map<string, WeakRef<Picture>>();
const opening = new Map<string, Promise<Picture>>();

/** Due file uguali danno la stessa chiave: lunghezza e impronta FNV-1a del contenuto. */
export function keyOf(file: ArrayBuffer): string {
  const whole = file.byteLength >>> 2;
  let hash = 0x811c9dc5;
  for (const word of new Uint32Array(file, 0, whole)) hash = Math.imul(hash ^ word, 0x01000193);
  for (const byte of new Uint8Array(file, whole * 4)) hash = Math.imul(hash ^ byte, 0x01000193);
  return `${file.byteLength}:${hash}`;
}

/** L'immagine già aperta con quel contenuto, finché qualcuno la usa; altrimenti la apre. */
export function once(key: string, open: () => Promise<Picture>): Promise<Picture> {
  const known = ready.get(key)?.deref();
  if (known) return Promise.resolve(known);
  let source = opening.get(key);
  if (!source) {
    source = open()
      .then((fresh) => {
        ready.set(key, new WeakRef(fresh));
        return fresh;
      })
      .finally(() => opening.delete(key));
    opening.set(key, source);
  }
  return source;
}

export function sharePictures(parser: GLTFParser): GLTFLoaderPlugin {
  const load = parser.loadImageSource.bind(parser);
  parser.loadImageSource = async (index, loader) => {
    const { bufferView } = parser.json.images[index] as { bufferView?: number };
    if (bufferView === undefined) return load(index, loader);
    const file = (await parser.getDependency('bufferView', bufferView)) as ArrayBuffer;
    const source = await once(keyOf(file), async () => (await load(index, loader)).source);
    const texture = new Texture<unknown>();
    // Prima di dare l'immagine: dopo, la ricaricherebbe anche a chi la sta già usando.
    texture.needsUpdate = true;
    texture.source = source;
    return texture;
  };
  return { name: 'sharePictures' };
}
